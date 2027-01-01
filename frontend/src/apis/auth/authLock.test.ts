import { changePassword, login, logout } from '@/apis/auth';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import {
  AdminSessionChanged,
  AuthCheckUnavailable,
  sessionRevision,
  startSession,
  subscribeSession,
  verifiedOwner,
} from './adminSession';
import { secureFetch } from './secureFetch';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://qa.invalid',
}));

const clubId = 'a'.repeat(24);
const jwt = (sub: string | undefined, n: number) =>
  'mock.' + btoa(JSON.stringify({ sub, n })) + '.mock';
const reply = (status = 200, data = {}) =>
  new Response(JSON.stringify({ data }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const request = jest.fn();
const password = () =>
  changePassword({ password: 'sample' }, sessionRevision());
const signIn = () => login('sample', 'sample');
const signOut = () => logout(sessionRevision());
const paths = () =>
  request.mock.calls.map(
    ([url]) => new URL(url, 'https://qa.invalid').pathname,
  );

beforeEach(() => {
  localStorage.clear();
  startSession('A', clubId);
  global.fetch = request.mockReset().mockImplementation(async () => reply());
});

it('동시 로그인은 먼저 완료된 로그인만 반영하고 대기 중인 요청은 보내지 않는다', async () => {
  startSession(null);
  request.mockImplementation(async () =>
    reply(200, { accessToken: 'B', clubId, allowedPersonalInformation: true }),
  );
  const results = await Promise.allSettled([signIn(), signIn()]);
  expect(paths()).toEqual(['/auth/user/login']);
  expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('B');
  expect(localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO)).toBe(
    'true',
  );
  expect(useAdminClubStore.getState().clubId).toBe(clubId);
});

it.each(['current', 'legacy'])(
  '로그인 대기 중 같은 사용자의 갱신은 전송 없이 재시도를 안내한다 (%s)',
  async (mode) => {
    startSession(jwt('A', 1));
    if (mode === 'legacy')
      localStorage.removeItem(STORAGE_KEYS.ADMIN_SESSION_EPOCH);
    const pending = signIn();
    localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'rotation');
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, jwt('A', 2));

    await expect(pending).rejects.toThrow(
      '로그인 상태가 변경됐어요. 다시 로그인해 주세요.',
    );
    expect(request).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe(jwt('A', 2));
  },
);

it.each([
  ['구버전 계정 전환 후 갱신', jwt('A', 1), jwt('B', 2), 'rotation', true],
  [
    '이전 세션 식별자가 남은 계정 전환',
    jwt('A', 1),
    jwt('B', 2),
    'rotation',
    false,
  ],
  [
    '사용자 식별자 누락',
    jwt(undefined, 1),
    jwt(undefined, 2),
    'rotation',
    true,
  ],
  ['사용자 식별자 공백', jwt(' ', 1), jwt(' ', 2), 'rotation', true],
  ['해석할 수 없는 토큰', 'before', 'after', 'rotation', false],
  ['갱신 마커 공백', jwt('A', 1), jwt('A', 2), '  ', false],
] as const)(
  '갱신으로 단정할 수 없으면 로그인과 재시도 안내를 모두 막는다 (%s)',
  async (_, before, after, marker, legacy) => {
    startSession(before);
    if (legacy) localStorage.removeItem(STORAGE_KEYS.ADMIN_SESSION_EPOCH);
    const pending = signIn();
    localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, marker);
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, after);
    await expect(pending).rejects.toBeInstanceOf(AdminSessionChanged);
    expect(request).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe(after);
  },
);

it('같은 사용자의 토큰만 바뀌고 갱신 마커가 그대로면 로그인 전송과 재시도 안내를 생략한다', async () => {
  startSession(jwt('A', 1));
  localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'previous');
  const pending = signIn();
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, jwt('A', 2));

  await expect(pending).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(request).not.toHaveBeenCalled();
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe(jwt('A', 2));
  expect(localStorage.getItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION)).toBe(
    'previous',
  );
});

it.each(['logout', 'login'])(
  '대기 중 세션이 바뀌어도 갱신으로 확인되지 않으면 재시도 안내를 생략한다 (%s)',
  async (mode) => {
    localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'previous');
    const pending = signIn();
    if (mode === 'logout') startSession(null);
    if (mode === 'login') {
      startSession('other', 'other-club');
      localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'new');
    }

    await expect(pending).rejects.toBeInstanceOf(AdminSessionChanged);
    expect(request).not.toHaveBeenCalled();
  },
);

it('로그인 요청을 이미 전송했다면 토큰이 갱신돼도 전송 전 취소로 처리하지 않는다', async () => {
  request.mockImplementationOnce(async () => {
    localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'new');
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'after');
    return reply(200, { accessToken: 'late', clubId });
  });
  await expect(signIn()).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(paths()).toEqual(['/auth/user/login']);
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('after');
});

it('동시 비밀번호 변경은 한 번만 보내고 편집 세션을 유지한다', async () => {
  const revision = sessionRevision();
  const results = await Promise.allSettled([password(), password()]);
  expect(paths()).toEqual(['/auth/user/']);
  expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
  expect(sessionRevision()).toBe(revision);
  expect(verifiedOwner()).toBe(clubId);
  await password();
  expect(request).toHaveBeenCalledTimes(2);
});

it('로그아웃 뒤에 대기하던 비밀번호 변경은 보내지 않는다', async () => {
  const results = await Promise.allSettled([signOut(), password()]);
  expect(paths()).toEqual(['/auth/user/logout']);
  expect(results[1].status).toBe('rejected');
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
});

it.each([signIn, signOut, password])(
  '잠금 대기 중 같은 토큰으로 재로그인해도 이전 요청을 취소한다 (%#)',
  async (run) => {
    const result = run();
    startSession('A', clubId);
    await expect(result).rejects.toBeInstanceOf(AdminSessionChanged);
    expect(request).not.toHaveBeenCalled();
  },
);

it('401이면 PUT 잠금을 풀고 갱신과 소유자 확인 후 새 잠금에서 한 번만 재시도한다', async () => {
  const leases: (string | null)[] = [];
  request.mockImplementation(async (url, init) => {
    leases.push(localStorage.getItem(STORAGE_KEYS.ADMIN_REFRESH_LEASE));
    if (url.endsWith('/refresh')) return reply(200, { accessToken: 'A2' });
    if (url.endsWith('/find/club')) return reply(200, { clubId });
    return reply(
      new Headers(init.headers).get('Authorization') === 'Bearer A2'
        ? 200
        : 401,
    );
  });
  await password();
  expect(paths()).toEqual([
    '/auth/user/',
    '/auth/user/refresh',
    '/auth/user/find/club',
    '/auth/user/',
  ]);
  expect(leases.every(Boolean)).toBe(true);
  expect(new Set(leases).size).toBe(3);
  expect(localStorage.getItem(STORAGE_KEYS.ADMIN_REFRESH_LEASE)).toBeNull();
});

it('로그아웃이 대기 중이면 비밀번호 401 이후 갱신과 재전송을 막는다', async () => {
  let out!: Promise<unknown>;
  request.mockImplementationOnce(async () => {
    out = signOut();
    return reply(401);
  });
  await expect(password()).rejects.toBeInstanceOf(AdminSessionChanged);
  await out;
  expect(paths()).toEqual(['/auth/user/', '/auth/user/logout']);
});

it.each([400, 401, 403, 409, 422])(
  '비밀번호 PUT %i 거절은 완료로 기록하지 않고 다음 변경을 허용한다',
  async (status) => {
    const key = STORAGE_KEYS.ADMIN_PASSWORD_CHANGE;
    localStorage.setItem(key, 'prior');
    request.mockResolvedValueOnce(reply(status));
    if (status === 401) request.mockResolvedValueOnce(reply(503));
    await expect(password()).rejects.toThrow();
    expect(localStorage.getItem(key)).toBe('prior');
    await expect(password()).resolves.toBeUndefined();
    expect(paths().filter((path) => path === '/auth/user/')).toHaveLength(2);
  },
);

it.each([400, 401])(
  '첫 PUT %i 후 대기 중인 요청에 변경 성공을 잘못 안내하지 않는다',
  async (status) => {
    let waiting!: Promise<unknown>;
    request.mockImplementationOnce(async () => {
      waiting = password().catch((error) => error);
      return reply(status);
    });
    if (status === 401) request.mockResolvedValueOnce(reply(503));
    await expect(password()).rejects.toThrow();
    const result = await waiting;
    expect(result).toBeInstanceOf(Error);
    expect((result as Error).message).toMatch(/다른 요청/);
    expect(localStorage.getItem(STORAGE_KEYS.ADMIN_PASSWORD_CHANGE)).toBeNull();
    expect(paths().filter((path) => path === '/auth/user/')).toHaveLength(1);
  },
);

it('401 뒤 대기 중이던 다른 변경이 먼저 성공하면 최초 요청을 재전송하지 않는다', async () => {
  request
    .mockResolvedValueOnce(reply(401))
    .mockResolvedValueOnce(reply(200))
    .mockResolvedValueOnce(reply(200, { accessToken: 'A2' }))
    .mockResolvedValueOnce(reply(200, { clubId }));
  const results = await Promise.allSettled([password(), password()]);
  expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled']);
  expect(paths().slice(0, 2)).toEqual(['/auth/user/', '/auth/user/']);
  expect(paths().filter((path) => path === '/auth/user/')).toHaveLength(2);
});

it.each([null, 'prior'])(
  '401 뒤 예약 복원 실패 시 갱신하거나 PUT을 반복하지 않는다 (기존 기록 %s)',
  async (prior) => {
    const key = STORAGE_KEYS.ADMIN_PASSWORD_CHANGE;
    if (prior) localStorage.setItem(key, prior);
    request.mockResolvedValueOnce(reply(401));
    const { setItem, removeItem } = Storage.prototype;
    const write = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (this: Storage, k, value) {
        if (k === key && value === prior) throw new Error('quota');
        setItem.call(this, k, value);
      });
    const remove = jest
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(function (this: Storage, k) {
        if (k === key) throw new Error('denied');
        removeItem.call(this, k);
      });
    try {
      await expect(password()).rejects.toBeInstanceOf(AuthCheckUnavailable);
      await expect(password()).rejects.toThrow(/다시 로그인/);
      expect(paths()).toEqual(['/auth/user/']);
    } finally {
      write.mockRestore();
      remove.mockRestore();
    }
  },
);

it.each(['offline', '503'])(
  '비밀번호 변경 결과가 불확실하면(%s) 같은 로그인에서 재전송하지 않는다',
  async (failure) => {
    if (failure === 'offline')
      request.mockRejectedValueOnce(new TypeError('offline'));
    else request.mockResolvedValueOnce(reply(503));
    await expect(password()).rejects.toThrow();
    await expect(password()).rejects.toThrow(/다시 로그인/);
    expect(paths()).toEqual(['/auth/user/']);
  },
);

it.each([401, 409, 503])(
  '로그아웃 %i는 갱신하거나 세션을 임의로 지우지 않는다',
  async (status) => {
    request.mockResolvedValueOnce(reply(status));
    await expect(signOut()).rejects.toThrow();
    expect(paths()).toEqual(['/auth/user/logout']);
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('A');
  },
);

it.each([409, 503])('비밀번호 변경 %i는 재전송하지 않는다', async (status) => {
  request.mockResolvedValueOnce(reply(status));
  await expect(password()).rejects.toThrow();
  expect(paths()).toEqual(['/auth/user/']);
});

it('로그인 성공 후 임대권을 잃으면 재로그인 전까지 이전 계정 요청을 보내지 않는다', async () => {
  useAdminClubStore.getState().setClubId(clubId);
  localStorage.setItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO, 'true');
  const previous = sessionRevision();
  const response = reply(200, {
    accessToken: 'B',
    clubId: 'b'.repeat(24),
    allowedPersonalInformation: true,
  });
  const read = response.text.bind(response);
  response.text = async () => {
    localStorage.setItem(STORAGE_KEYS.ADMIN_REFRESH_LEASE, 'other');
    return read();
  };
  request.mockResolvedValueOnce(response);
  await expect(signIn()).rejects.toBeInstanceOf(AuthCheckUnavailable);
  await expect(secureFetch('/protected')).rejects.toBeInstanceOf(
    AuthCheckUnavailable,
  );
  await expect(
    secureFetch('/draft', {
      method: 'PATCH',
      expectedRevision: previous,
      expectedClubId: clubId,
    }),
  ).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(paths()).toEqual(['/auth/user/login']);
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
  expect(
    localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO),
  ).toBeNull();
  expect(useAdminClubStore.getState().clubId).toBeNull();
  expect(verifiedOwner()).toBeUndefined();
  expect(localStorage.getItem(STORAGE_KEYS.ADMIN_REFRESH_LEASE)).toBe('other');
  await signInAfterFailure();
  await expect(secureFetch('/protected')).resolves.toBeDefined();
});

it('임대권 상실과 다른 탭의 로그인 완료가 겹쳐도 새 세션은 유지한다', async () => {
  const response = reply(200, { accessToken: 'B', clubId });
  const read = response.text.bind(response);
  response.text = async () => {
    localStorage.setItem(STORAGE_KEYS.ADMIN_REFRESH_LEASE, 'other');
    startSession('C', 'c'.repeat(24));
    return read();
  };
  request.mockResolvedValueOnce(response);
  await expect(signIn()).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(verifiedOwner()).toBe('c'.repeat(24));
  await expect(secureFetch('/protected')).resolves.toBeDefined();
  expect(
    new Headers(request.mock.calls[1][1].headers).get('Authorization'),
  ).toBe('Bearer C');
});

it('동의 정보가 null인 기존 계정은 로그인 후 동의를 다시 받는다', async () => {
  localStorage.setItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO, 'true');
  request.mockResolvedValueOnce(
    reply(200, { accessToken: 'B', clubId, allowedPersonalInformation: null }),
  );
  const completed = await signIn();
  expect(completed).toBe(sessionRevision());
  expect(localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO)).toBe(
    'false',
  );
});

it('변경 완료를 공유할 저장소가 막혀 있으면 비밀번호 PUT 전에 중단한다', async () => {
  const write = Storage.prototype.setItem;
  const spy = jest
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(function (this: Storage, key, value) {
      if (key === STORAGE_KEYS.ADMIN_PASSWORD_CHANGE)
        throw new DOMException('quota', 'QuotaExceededError');
      write.call(this, key, value);
    });
  try {
    await expect(password()).rejects.toBeInstanceOf(AuthCheckUnavailable);
    expect(request).not.toHaveBeenCalled();
  } finally {
    spy.mockRestore();
  }
});

it('지연된 로그인 본문을 읽는 중 계정이 교체되면 기존 세션과 동의 정보를 덮어쓰지 않는다', async () => {
  const response = reply(200, {
    accessToken: 'old',
    clubId,
    allowedPersonalInformation: true,
  });
  const read = response.text.bind(response);
  response.text = async () => {
    startSession('new', 'new-club');
    localStorage.setItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO, 'false');
    return read();
  };
  request.mockResolvedValueOnce(response);
  await expect(signIn()).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('new');
  expect(localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO)).toBe(
    'false',
  );
});

it('두 번째 401 뒤에 세 번째 비밀번호 요청을 보내지 않는다', async () => {
  request
    .mockResolvedValueOnce(reply(401))
    .mockResolvedValueOnce(reply(200, { accessToken: 'A2' }))
    .mockResolvedValueOnce(reply(200, { clubId }))
    .mockResolvedValueOnce(reply(401));
  await expect(password()).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(paths()).toEqual([
    '/auth/user/',
    '/auth/user/refresh',
    '/auth/user/find/club',
    '/auth/user/',
  ]);
});

it('비밀번호 변경 응답이 끊기면 자동 재시도하지 않고 잠금을 해제한다', async () => {
  request.mockRejectedValueOnce(new TypeError('offline'));
  await expect(password()).rejects.toThrow();
  expect(paths()).toEqual(['/auth/user/']);
  expect(localStorage.getItem(STORAGE_KEYS.ADMIN_REFRESH_LEASE)).toBeNull();
});

it('같은 토큰 재로그인을 먼저 읽어도 뒤늦은 이벤트까지 세션 구독자에게 한 번 알린다', async () => {
  const notify = jest.fn();
  const off = subscribeSession(notify);
  try {
    const before = sessionRevision();
    const key = STORAGE_KEYS.ADMIN_SESSION_EPOCH;
    localStorage.setItem(key, 'another-login');
    expect(sessionRevision()).not.toBe(before);
    window.dispatchEvent(
      new StorageEvent('storage', { key, newValue: 'another-login' }),
    );
    await Promise.resolve();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(verifiedOwner()).toBeUndefined();
  } finally {
    off();
  }
});

it.each([false, true])(
  '비밀번호 변경 성공 후 완료 기록과 삭제가 모두 실패해도 대기 요청을 차단한다 (기존 기록 %s)',
  async (existing) => {
    const key = STORAGE_KEYS.ADMIN_PASSWORD_CHANGE;
    if (existing) localStorage.setItem(key, 'prior');
    const write = Storage.prototype.setItem;
    const remove = Storage.prototype.removeItem;
    let writes = 0;
    const saveSpy = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (this: Storage, k, v) {
        if (k === key && ++writes === 2)
          throw new DOMException('quota', 'QuotaExceededError');
        write.call(this, k, v);
      });
    const removeSpy = jest
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(function (this: Storage, k) {
        if (k === key && existing)
          throw new DOMException('denied', 'SecurityError');
        remove.call(this, k);
      });
    try {
      const results = await Promise.allSettled([password(), password()]);
      expect(paths()).toEqual(['/auth/user/']);
      expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
      expect(writes).toBe(2);
      await expect(password()).rejects.toThrow();
      expect(request).toHaveBeenCalledTimes(1);
    } finally {
      saveSpy.mockRestore();
      removeSpy.mockRestore();
    }
    await expect(signInAfterFailure()).resolves.toBeDefined();
    await password();
    expect(paths()).toEqual(['/auth/user/', '/auth/user/login', '/auth/user/']);
  },
);

function signInAfterFailure() {
  request.mockResolvedValueOnce(
    reply(200, {
      accessToken: 'new',
      clubId,
      allowedPersonalInformation: false,
    }),
  );
  return signIn();
}

it.each([
  STORAGE_KEYS.ACCESS_TOKEN,
  STORAGE_KEYS.ADMIN_SESSION_EPOCH,
  STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO,
  STORAGE_KEYS.ADMIN_CLUB_ID,
])(
  '로그인 중 %s 기록 실패 시 이전 계정 상태와 대기 중인 로그아웃을 폐기하고 재로그인을 허용한다',
  async (failedKey) => {
    useAdminClubStore.getState().setClubId(clubId);
    localStorage.setItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO, 'true');
    const write = Storage.prototype.setItem;
    const spy = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (this: Storage, k, v) {
        if (k === failedKey)
          throw new DOMException('quota', 'QuotaExceededError');
        write.call(this, k, v);
      });
    try {
      request.mockResolvedValueOnce(
        reply(200, {
          accessToken: 'B',
          clubId: 'b'.repeat(24),
          allowedPersonalInformation: false,
        }),
      );
      const results = await Promise.allSettled([signIn(), signOut()]);
      expect(paths()).toEqual(['/auth/user/login']);
      expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
      expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
      expect(
        localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO),
      ).not.toBe('true');
      expect(useAdminClubStore.getState().clubId).toBeNull();
      expect(verifiedOwner()).toBeUndefined();
      await expect(secureFetch('/protected')).rejects.toThrow();
      expect(request).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
    await signInAfterFailure();
    expect(verifiedOwner()).toBe(clubId);
    expect(localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO)).toBe(
      'false',
    );
    await expect(secureFetch('/protected')).resolves.toBeDefined();
  },
);

it('부분 로그인 실패 뒤 다른 탭의 정상 재로그인은 기존 화면에서 다시 확인할 수 있다', async () => {
  request.mockResolvedValueOnce(reply(200, {}));
  await expect(signIn()).rejects.toBeInstanceOf(AuthCheckUnavailable);
  await expect(secureFetch('/protected')).rejects.toBeInstanceOf(
    AuthCheckUnavailable,
  );
  expect(paths()).toEqual(['/auth/user/login']);
  localStorage.setItem(
    STORAGE_KEYS.ADMIN_SESSION_EPOCH,
    'another-explicit-login',
  );
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'new');
  localStorage.removeItem(STORAGE_KEYS.ADMIN_LOGIN_INCOMPLETE);
  await expect(secureFetch('/protected')).resolves.toBeDefined();
  expect(paths()).toEqual(['/auth/user/login', '/protected']);
});

it('로그인 자격 확인 실패는 진행 중이던 편집 세션을 지우지 않는다', async () => {
  const revision = sessionRevision();
  request.mockResolvedValueOnce(reply(401));
  await expect(signIn()).rejects.toThrow();
  expect(verifiedOwner()).toBe(clubId);
  expect(sessionRevision()).toBe(revision);
  expect(paths()).toEqual(['/auth/user/login']);
});

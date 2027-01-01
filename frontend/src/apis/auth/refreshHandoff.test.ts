import { STORAGE_KEYS } from '@/constants/storageKeys';
import {
  AdminSessionChanged,
  AuthCheckUnavailable,
  sessionRevision,
  startSession,
  subscribeSession,
} from './adminSession';
import { secureFetch } from './secureFetch';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://qa.invalid',
}));

const owner = 'a'.repeat(24);
const token = (n: number) =>
  'mock.' + btoa(JSON.stringify({ sub: 'A', n })) + '.mock';
const access = STORAGE_KEYS.ACCESS_TOKEN;
const marker = STORAGE_KEYS.ADMIN_TOKEN_ROTATION;
const body = JSON.stringify({
  expectedClubId: owner,
  changes: { introduction: '초안' },
});
const save = () =>
  secureFetch('/info', { method: 'PATCH', body, expectedClubId: owner });
const response = (status: number, data = {}) =>
  new Response(JSON.stringify(data), { status });
let unsubscribe: () => void;
let attempts: string[];
let refreshes: number;
let refresh: () => Response;
let club: string;

function publish() {
  localStorage.setItem(marker, 'peer');
  localStorage.setItem(access, token(2));
  window.dispatchEvent(
    new StorageEvent('storage', { key: access, newValue: token(2) }),
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  startSession(token(1), owner);
  unsubscribe = subscribeSession(() => {});
  club = owner;
  attempts = [];
  refreshes = 0;
  refresh = () => response(503);
  global.fetch = jest.fn(async (url, init) => {
    if (String(url).endsWith('/refresh')) {
      refreshes++;
      return refresh();
    }
    if (String(url).endsWith('/find/club'))
      return response(200, { data: { clubId: club } });
    attempts.push(String(init?.body));
    return response(
      new Headers(init?.headers).get('Authorization') === 'Bearer ' + token(2)
        ? 200
        : 401,
    );
  });
});
afterEach(() => {
  unsubscribe();
  jest.useRealTimers();
  Reflect.deleteProperty(navigator, 'locks');
});

it.each([
  [401, 'statuscode'],
  [409, 'statuscode'],
  [409, 'statusCode'],
] as const)(
  '갱신 %i (%s) 직후 늦게 도착한 같은 계정의 완료 결과를 검증하고 초안을 한 번만 재전송한다',
  async (status, key) => {
    const revision = sessionRevision();
    refresh = () => {
      setTimeout(publish, 160);
      return response(status, { [key]: status === 409 ? '701-3' : '701-1' });
    };
    const result = save().catch((error) => error);
    await jest.advanceTimersByTimeAsync(2000);
    expect((await result).status).toBe(200);
    expect(sessionRevision()).toBe(revision);
    expect(attempts).toEqual([body, body]);
    expect(refreshes).toBe(1);
  },
);

it.each(['logout', 'switch', 'wrongOwner'] as const)(
  '409 대기 중 %s이면 초안을 전송하지 않는다',
  async (mode) => {
    refresh = () => {
      setTimeout(() => {
        if (mode === 'wrongOwner') {
          club = 'b'.repeat(24);
          publish();
        } else startSession(mode === 'logout' ? null : 'other');
      }, 120);
      return response(409, { statuscode: '701-3' });
    };
    const result = save().catch((error) => error);
    await jest.advanceTimersByTimeAsync(2000);
    expect(await result).toBeInstanceOf(AdminSessionChanged);
    expect(attempts).toEqual([body]);
  },
);

it.each([401, 409, 503])(
  '다른 갱신 근거 없는 %i의 만료와 재확인 처리를 구분한다',
  async (status) => {
    refresh = () =>
      response(status, { statuscode: status === 409 ? '701-3' : '701-1' });
    const result = save().catch((error) => error);
    await jest.advanceTimersByTimeAsync(2000);
    if (status === 401)
      expect((await result).message).toMatch(/^REFRESH_FAILED/);
    else expect(await result).toBeInstanceOf(AuthCheckUnavailable);
    expect(localStorage.getItem(access)).toBe(status === 401 ? null : token(1));
    expect(attempts).toEqual([body]);
    expect(refreshes).toBe(1);
  },
);

it('IndexedDB를 사용할 수 없어도 잠금 인계 뒤 여러 작업 늦게 도착한 갱신을 재사용한다', async () => {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_: string, ...args: unknown[]) => {
        setTimeout(() => setTimeout(() => setTimeout(publish, 15), 10), 5);
        return (args.at(-1) as () => Promise<number>)();
      },
    },
  });
  const result = save().catch((error) => error);
  await jest.advanceTimersByTimeAsync(2000);
  expect(refreshes).toBe(0);
  expect((await result).status).toBe(200);
  expect(attempts).toEqual([body, body]);
});

it('잠금 대기가 만료되면 뒤늦은 갱신 요청 없이 초안을 유지한다', async () => {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_: string, options: LockOptions) =>
        new Promise((_, reject) => {
          options.signal?.addEventListener('abort', () =>
            reject(new DOMException('timeout', 'AbortError')),
          );
        }),
    },
  });
  let failure: unknown;
  void save().catch((e) => {
    failure = e;
  });
  await jest.advanceTimersByTimeAsync(30000);
  expect(failure).toBeInstanceOf(AuthCheckUnavailable);
  expect(refreshes).toBe(0);
  expect(attempts).toEqual([body]);
});

it.each([403, 409, 503])(
  '경합 대기 대상이 아닌 갱신 응답 %i 뒤에는 지연된 변경으로 재전송하지 않는다',
  async (status) => {
    refresh = () => {
      setTimeout(publish, 160);
      return response(status, { statusCode: 'other' });
    };
    const result = save().catch((error) => error);
    await jest.advanceTimersByTimeAsync(2000);
    expect(await result).toBeInstanceOf(Error);
    expect(attempts).toEqual([body]);
  },
);

it('완료 알림을 보내지 못해도 검증된 갱신을 실패로 바꾸지 않는다', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    global,
    'BroadcastChannel',
  );
  Object.defineProperty(global, 'BroadcastChannel', {
    configurable: true,
    value: class {
      postMessage() {
        throw new DOMException('closed', 'InvalidStateError');
      }
      close() {}
    },
  });
  try {
    refresh = () => response(200, { data: { accessToken: token(2) } });
    const result = save().catch((error) => error);
    await jest.advanceTimersByTimeAsync(2000);
    expect((await result).status).toBe(200);
    expect(attempts).toEqual([body, body]);
  } finally {
    if (descriptor)
      Object.defineProperty(global, 'BroadcastChannel', descriptor);
    else Reflect.deleteProperty(global, 'BroadcastChannel');
  }
});

const epochKey = STORAGE_KEYS.ADMIN_SESSION_EPOCH;
function mockChannel() {
  const original = Object.getOwnPropertyDescriptor(global, 'BroadcastChannel');
  let receive: (event: { data: unknown }) => void;
  Object.defineProperty(global, 'BroadcastChannel', {
    configurable: true,
    value: class {
      set onmessage(fn: typeof receive) {
        receive = fn;
      }
      postMessage() {}
      close() {}
    },
  });
  return {
    send: (data: unknown) => receive({ data }),
    restore: () => {
      if (original) Object.defineProperty(global, 'BroadcastChannel', original);
      else Reflect.deleteProperty(global, 'BroadcastChannel');
    },
  };
}

it.each([401, 409])(
  '%i 이후 800ms 직전 갱신 중인 탭을 확인하면 1100ms에 도착한 결과를 검증한다',
  async (status) => {
    const channel = mockChannel();
    try {
      refresh = () => {
        setTimeout(
          () =>
            channel.send({
              from: null,
              epoch: localStorage.getItem(epochKey),
              pending: Date.now(),
            }),
          740,
        );
        setTimeout(publish, 1100);
        return response(status, {
          statuscode: status === 401 ? '701-1' : '701-3',
        });
      };
      const result = save().catch((e) => e);
      await jest.advanceTimersByTimeAsync(3000);
      expect((await result).status).toBe(200);
      expect(refreshes).toBe(1);
      expect(attempts).toEqual([body, body]);
    } finally {
      channel.restore();
    }
  },
);

it('갱신 중인 탭이 응답 없이 닫혀도 401로 세션을 삭제하거나 초안을 재전송하지 않는다', async () => {
  const channel = mockChannel();
  try {
    refresh = () => {
      channel.send({
        from: null,
        epoch: localStorage.getItem(epochKey),
        pending: Date.now(),
      });
      return response(401);
    };
    const result = save().catch((e) => e);
    await jest.advanceTimersByTimeAsync(3500);
    expect(await result).toBeInstanceOf(AuthCheckUnavailable);
    expect(localStorage.getItem(access)).toBe(token(1));
    expect(attempts).toEqual([body]);
  } finally {
    channel.restore();
  }
});

it('기존 세션에서 401 뒤 900ms에 도착한 토큰을 지우지 않는다', async () => {
  localStorage.removeItem(epochKey);
  refresh = () => {
    setTimeout(publish, 900);
    return response(401);
  };
  const result = save().catch((e) => e);
  await jest.advanceTimersByTimeAsync(2500);
  expect((await result).status).toBe(200);
  expect(attempts).toEqual([body, body]);
});

it.each([
  ['완료 직후', 100, 0, true],
  ['전파 기한 경계', 1000, 0, true],
  ['늦은 401', 1100, 10, true],
  ['요청 시작 전에 만료된 기록', 1100, -2000, false],
  ['미래 기록', 1100, 5000, false],
  ['다른 로그인', 1100, 10, false],
  ['다른 완료 마커', 1100, 10, false],
] as const)(
  '동일 토큰 갱신 후 최초 401 지연 시 완료 기록을 검증한다 (%s)',
  async (mode, delay, offset, reuse) => {
    const channel = mockChannel();
    try {
      const started = Date.now();
      const fetchMock = jest.mocked(global.fetch);
      const respond = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (url, init) => {
        if (url !== '/info') return respond(url, init);
        attempts.push(String(init?.body));
        if (attempts.length === 1) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          return response(401);
        }
        return response(200);
      });
      const result = save().catch((e) => e);
      await jest.advanceTimersByTimeAsync(delay + 1);
      localStorage.setItem(marker, 'current');
      channel.send({
        epoch:
          mode === '다른 로그인' ? 'other' : localStorage.getItem(epochKey),
        from: null,
        to: mode === '다른 완료 마커' ? 'old' : 'current',
        completed: started + offset,
        sameToken: true,
      });
      await jest.advanceTimersByTimeAsync(2500);
      if (reuse) {
        expect((await result).status).toBe(200);
        expect(
          fetchMock.mock.calls.some(([url]) =>
            String(url).endsWith('/find/club'),
          ),
        ).toBe(true);
        expect(attempts).toEqual([body, body]);
      } else {
        expect(await result).toBeInstanceOf(AuthCheckUnavailable);
        expect(attempts).toEqual([body]);
      }
      expect(refreshes).toBe(0);
    } finally {
      channel.restore();
    }
  },
);

it.each(['future', 'expired', 'badTime', 'emptyMarker', 'otherLogin'] as const)(
  '유효하지 않은 완료 기록(%s)은 갱신을 막지 않는다',
  async (mode) => {
    const channel = mockChannel();
    const prior = localStorage.getItem(epochKey);
    startSession(token(1), owner);
    try {
      refresh = () => response(200, { data: { accessToken: token(2) } });
      const result = save().catch((e) => e);
      await jest.advanceTimersByTimeAsync(5);
      const now = Date.now();
      channel.send({
        epoch: mode === 'otherLogin' ? prior : localStorage.getItem(epochKey),
        from: null,
        to:
          mode === 'emptyMarker' ? '' : '8206ae55-e53a-4060-9c08-0c1b3cb5fd1f',
        sameToken: false,
        completed:
          mode === 'future'
            ? now + 10000
            : mode === 'expired'
              ? now - 10000
              : mode === 'badTime'
                ? String(now)
                : now,
      });
      await jest.advanceTimersByTimeAsync(2500);
      expect((await result).status).toBe(200);
      expect(refreshes).toBe(1);
    } finally {
      channel.restore();
    }
  },
);

it('같은 토큰으로 다시 로그인한 탭의 세션을 이전 갱신 401이 삭제하지 않는다', async () => {
  refresh = () => {
    setTimeout(
      () =>
        localStorage.setItem(epochKey, '8206ae55-e53a-4060-9c08-0c1b3cb5fd1f'),
      300,
    );
    return response(401);
  };
  const result = save().catch((e) => e);
  await jest.advanceTimersByTimeAsync(2500);
  expect(await result).toBeInstanceOf(AdminSessionChanged);
  expect(localStorage.getItem(access)).toBe(token(1));
  expect(attempts).toEqual([body]);
});

it.each([marker, access])(
  '갱신 도중 %s 쓰기가 실패하면 이전 토큰과 마커를 유지하고 제출을 중단한다',
  async (key) => {
    localStorage.setItem(marker, 'before');
    const write = Storage.prototype.setItem;
    const spy = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (this: Storage, k, v) {
        if (k === key) throw new DOMException('quota', 'QuotaExceededError');
        write.call(this, k, v);
      });
    try {
      refresh = () => response(200, { data: { accessToken: token(2) } });
      const result = save().catch((e) => e);
      await jest.advanceTimersByTimeAsync(2500);
      expect(localStorage.getItem(marker)).toBe('before');
      expect(localStorage.getItem(access)).toBe(token(1));
      expect(await result).toBeInstanceOf(AuthCheckUnavailable);
      expect(attempts).toEqual([body]);
    } finally {
      spy.mockRestore();
    }
  },
);

it('같은 토큰으로 다시 로그인해도 세션 식별자 이벤트가 이전 소유자와 대기 중인 검증을 정리한다', () => {
  const revision = sessionRevision();
  const notify = jest.fn();
  const off = subscribeSession(notify);
  try {
    localStorage.setItem(epochKey, 'different-session');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: epochKey,
        newValue: 'different-session',
      }),
    );
    expect(notify).toHaveBeenCalledTimes(1);
    expect(sessionRevision()).not.toBe(revision);
  } finally {
    off();
  }
});

it('저장소 마커 복원까지 실패하면 확인 불가 상태로 전송을 차단한다', async () => {
  localStorage.setItem(marker, 'before');
  const write = Storage.prototype.setItem;
  const spy = jest
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(function (this: Storage, k, v) {
      if (k === access || (k === marker && v === 'before'))
        throw new DOMException('quota', 'QuotaExceededError');
      write.call(this, k, v);
    });
  try {
    refresh = () => response(200, { data: { accessToken: token(2) } });
    const result = save().catch((e) => e);
    await jest.advanceTimersByTimeAsync(2500);
    expect(await result).toBeInstanceOf(AuthCheckUnavailable);
    await expect(save()).rejects.toBeInstanceOf(AuthCheckUnavailable);
    expect(attempts).toEqual([body]);
  } finally {
    spy.mockRestore();
  }
});

it('임대 키를 기록할 수 없는 웹뷰는 잠금을 건너뛰지 않고 재확인 오류를 반환한다', async () => {
  const write = Storage.prototype.setItem;
  const spy = jest
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(function (this: Storage, k, v) {
      if (k === STORAGE_KEYS.ADMIN_REFRESH_LEASE)
        throw new DOMException('quota', 'QuotaExceededError');
      write.call(this, k, v);
    });
  try {
    await expect(save()).rejects.toBeInstanceOf(AuthCheckUnavailable);
    expect(refreshes).toBe(0);
    expect(attempts).toEqual([body]);
  } finally {
    spy.mockRestore();
  }
});

import { waitFor } from '@testing-library/react';
import { allowPersonalInformation } from '@/apis/auth';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import {
  AdminSessionChanged,
  assertSession,
  AuthCheckUnavailable,
  retryRotation,
  rotationStatus,
  sessionRevision,
  startSession,
  subscribeSession,
  verifiedOwner,
} from './adminSession';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://qa.invalid',
}));
const id = 'a'.repeat(24);
const jwt = (sub: string, n: number) =>
  'mock.' + btoa(JSON.stringify({ sub, n })) + '.mock';
const a = jwt('A', 1);
const next = jwt('A', 2);
const request = jest.fn();
let unsubscribe: () => void;
beforeEach(() => {
  global.fetch = request.mockReset();
  startSession(a, id);
  unsubscribe = subscribeSession(() => {});
});
afterEach(() => unsubscribe());
function change(value: string | null, rotation = true, marker = 'round2') {
  const key = STORAGE_KEYS.ACCESS_TOKEN;
  const oldValue = localStorage.getItem(key);
  if (rotation) localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, marker);
  else localStorage.removeItem('adminTokenRotation');
  if (value) localStorage.setItem(key, value);
  else localStorage.removeItem(key);
  window.dispatchEvent(
    new StorageEvent('storage', { key, oldValue, newValue: value }),
  );
}
const response = (clubId: string) =>
  new Response(JSON.stringify({ data: { clubId } }));
it.each(['이벤트 전', '검증 중'])(
  '다른 탭 갱신 %s 제출은 검증을 기다린 뒤 새 토큰으로 한 번만 전송한다',
  async (phase) => {
    const rev = sessionRevision();
    let resolve!: (r: Response) => void;
    request.mockReturnValueOnce(
      new Promise<Response>((r) => {
        resolve = r;
      }),
    );
    request.mockResolvedValueOnce(response(id));
    if (phase === '이벤트 전') {
      localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'round2');
      localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, next);
    } else change(next);
    const pending = allowPersonalInformation(rev).then(
      () => true,
      () => false,
    );
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(request.mock.calls[0][1].method).toBe('POST');
    resolve(response(id));
    expect(await pending).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1].method).toBe('PUT');
    expect(
      new Headers(request.mock.calls[1][1].headers).get('Authorization'),
    ).toBe('Bearer ' + next);
    assertSession(rev);
    expect(verifiedOwner()).toBe(id);
  },
);
it.each([null, jwt('B', 1)])(
  '검증 응답보다 새 로그인 또는 로그아웃이 빠르면 복구하지 않는다 (%#)',
  async (value) => {
    const rev = sessionRevision();
    let resolve!: (r: Response) => void;
    request.mockReturnValueOnce(
      new Promise<Response>((r) => {
        resolve = r;
      }),
    );
    change(next);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    const pending = allowPersonalInformation(rev).catch((error) => error);
    change(value, false);
    resolve(response(id));
    await new Promise((r) => setTimeout(r, 0));
    expect(await pending).toBeInstanceOf(AdminSessionChanged);
    expect(request).toHaveBeenCalledTimes(1);
    expect(() => assertSession(rev)).toThrow();
    expect(verifiedOwner()).toBeUndefined();
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe(value);
  },
);
it.each([
  response('other'),
  new Response(null, { status: 401 }),
  new Response(null, { status: 403 }),
])('소유자 불일치 또는 검증 실패 시 잠근다 (%#)', async (result) => {
  const rev = sessionRevision();
  request.mockResolvedValueOnce(result);
  change(next);
  await waitFor(() => expect(sessionRevision()).not.toBe(rev));
  expect(verifiedOwner()).toBeUndefined();
});
it('동아리가 같아도 다른 사용자 토큰이면 갱신으로 인정하지 않는다', () => {
  const rev = sessionRevision();
  change(jwt('B', 1));
  expect(() => assertSession(rev)).toThrow();
});
it('같은 탭의 갱신도 사용자 식별자가 달라지면 동의 요청을 다시 보내지 않는다', async () => {
  request
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { accessToken: jwt('B', 1) } })),
    )
    .mockResolvedValueOnce(response(id))
    .mockResolvedValueOnce(response(id));
  await expect(
    allowPersonalInformation(sessionRevision()),
  ).rejects.toBeInstanceOf(Error);
  expect(
    request.mock.calls.filter(([, init]) => init.method === 'PUT'),
  ).toHaveLength(1);
});

it.each([200, 401, 403])(
  '다른 탭의 갱신이 끝나면 늦은 %i 응답이 새 토큰을 교체하거나 삭제하지 않는다',
  async (status) => {
    const rev = sessionRevision();
    let finish!: (r: Response) => void;
    request
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockReturnValueOnce(
        new Promise((r) => {
          finish = r;
        }),
      )
      .mockResolvedValueOnce(response(id))
      .mockResolvedValueOnce(response(id))
      .mockResolvedValueOnce(response(id));
    const result = allowPersonalInformation(rev).then(
      () => true,
      () => false,
    );
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    change(next);
    await waitFor(() => expect(() => assertSession(rev)).not.toThrow());
    finish(
      new Response(JSON.stringify({ data: { accessToken: jwt('A', 3) } }), {
        status,
      }),
    );
    expect(await result).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe(next);
    expect(
      new Headers(request.mock.calls.at(-1)[1].headers).get('Authorization'),
    ).toBe('Bearer ' + next);
  },
);
it('연속 갱신은 마지막 후보만 검증 결과에 반영한다', async () => {
  const rev = sessionRevision();
  let finish!: (r: Response) => void;
  request
    .mockReturnValueOnce(
      new Promise((r) => {
        finish = r;
      }),
    )
    .mockResolvedValueOnce(response(id));
  change(next);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  change(jwt('A', 3), true, 'round3');
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  finish(response('other'));
  await new Promise((r) => setTimeout(r, 0));
  expect(() => assertSession(rev)).not.toThrow();
  expect(verifiedOwner()).toBe(id);
});
it.each(['503', 'offline', 'malformed', 'timeout'])(
  '다른 탭 소유자 조회 %s 실패 시 전송을 막고 수동 재확인을 지원한다',
  async (failure) => {
    const rev = sessionRevision();
    if (failure === 'offline')
      request.mockRejectedValueOnce(new TypeError('offline'));
    else if (failure === 'timeout')
      request.mockRejectedValueOnce(new DOMException('timeout', 'AbortError'));
    else
      request.mockResolvedValueOnce(
        new Response('{', { status: failure === '503' ? 503 : 200 }),
      );
    change(next);
    await new Promise((r) => setTimeout(r, 0));
    expect(sessionRevision()).toBe(rev);
    expect(rotationStatus()).toBe('unavailable');
    await expect(allowPersonalInformation(rev)).rejects.toBeInstanceOf(
      AuthCheckUnavailable,
    );
    expect(request).toHaveBeenCalledTimes(1);
    request.mockResolvedValueOnce(response(id));
    await retryRotation();
    expect(rotationStatus()).toBe('ready');
    expect(() => assertSession(rev)).not.toThrow();
  },
);
it('갱신 대기 중 검증된 다른 탭의 토큰을 재사용한다', async () => {
  const rev = sessionRevision();
  let enter!: () => void;
  const lock = jest.fn(
    (_name: string, _options: LockOptions, run: () => Promise<unknown>) =>
      new Promise((resolve) => {
        enter = () => resolve(run());
      }),
  );
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: { request: lock },
  });
  try {
    request
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(response(id))
      .mockResolvedValueOnce(response(id));
    const pending = allowPersonalInformation(rev).catch(() => false);
    await waitFor(() => expect(lock).toHaveBeenCalledTimes(1));
    change(next);
    enter();
    expect(await pending).toBeUndefined();
    expect(request.mock.calls.some(([url]) => url.endsWith('/refresh'))).toBe(
      false,
    );
  } finally {
    Reflect.deleteProperty(navigator, 'locks');
  }
});

it('Web Locks가 없을 때 다른 탭이 갱신 중이라면 중복 갱신 없이 검증된 결과를 사용한다', async () => {
  const rev = sessionRevision();
  const key = 'adminRefreshLease';
  localStorage.setItem(key, Date.now() + 10000 + ':peer');
  request.mockImplementation(async (url: string, init: RequestInit) => {
    if (url.endsWith('/refresh')) return new Response(null, { status: 401 });
    if (url.endsWith('/find/club')) return response(id);
    return new Response(null, {
      status:
        new Headers(init.headers).get('Authorization') === 'Bearer ' + next
          ? 200
          : 401,
    });
  });
  try {
    const pending = allowPersonalInformation(rev).then(
      () => true,
      () => false,
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    change(next);
    localStorage.removeItem(key);
    expect(await pending).toBe(true);
    expect(request.mock.calls.some(([url]) => url.endsWith('/refresh'))).toBe(
      false,
    );
  } finally {
    localStorage.removeItem(key);
  }
});

it('이전 갱신의 소유자 확인이 늦게 거절돼도 다른 탭의 최신 검증을 무효화하지 않는다', async () => {
  const rev = sessionRevision();
  let finish!: (r: Response) => void;
  request
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { accessToken: jwt('A', 4) } })),
    )
    .mockReturnValueOnce(
      new Promise((r) => {
        finish = r;
      }),
    )
    .mockResolvedValueOnce(response(id))
    .mockResolvedValueOnce(response(id));
  const result = allowPersonalInformation(rev).then(
    () => true,
    () => false,
  );
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  change(next);
  await waitFor(() => expect(() => assertSession(rev)).not.toThrow());
  finish(new Response(null, { status: 403 }));
  expect(await result).toBe(true);
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe(next);
});

it('대기 중 새 갱신이 시작되면 마지막 검증까지 기다린 뒤 한 번만 전송한다', async () => {
  const last = jwt('A', 3);
  let first!: (r: Response) => void;
  let second!: (r: Response) => void;
  request
    .mockReturnValueOnce(
      new Promise<Response>((r) => {
        first = r;
      }),
    )
    .mockReturnValueOnce(
      new Promise<Response>((r) => {
        second = r;
      }),
    )
    .mockResolvedValueOnce(response(id));
  change(next);
  const pending = allowPersonalInformation(sessionRevision()).then(
    () => true,
    () => false,
  );
  change(last, true, 'round3');
  first(response(id));
  await new Promise((r) => setTimeout(r, 0));
  expect(request).toHaveBeenCalledTimes(2);
  second(response(id));
  expect(await pending).toBe(true);
  expect(request).toHaveBeenCalledTimes(3);
  expect(
    new Headers(request.mock.calls[2][1].headers).get('Authorization'),
  ).toBe('Bearer ' + last);
});

it('검증 실패로 중단한 제출은 수동 재확인 성공 후에도 재전송하지 않는다', async () => {
  request
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(response(id));
  change(next);
  await expect(
    allowPersonalInformation(sessionRevision()),
  ).rejects.toBeInstanceOf(AuthCheckUnavailable);
  await retryRotation();
  expect(rotationStatus()).toBe('ready');
  expect(request.mock.calls.map(([, init]) => init.method)).toEqual([
    'POST',
    'POST',
  ]);
});

it.each(['rotation', 'switch', 'logout'] as const)(
  'Web Lock 획득 다음 작업에서 다른 탭의 %s 변경이 보이면 이전 세션으로 갱신하지 않는다',
  async (mode) => {
    const rev = sessionRevision();
    let propagated!: Promise<void>;
    const lock = jest.fn(
      (_name: string, _options: LockOptions, run: () => Promise<unknown>) => {
        // 잠금을 얻었지만 아직 이 탭의 저장소에는 이전 토큰이 보인다.
        propagated = new Promise<void>((resolve) => {
          setTimeout(() => {
            if (mode === 'rotation') change(next);
            else change(mode === 'switch' ? jwt('B', 1) : null, false);
            resolve();
          }, 0);
        });
        return run();
      },
    );
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: lock },
    });
    try {
      request.mockImplementation(async (url: string, init: RequestInit) => {
        if (url.endsWith('/refresh'))
          return new Response(null, { status: 503 });
        if (url.endsWith('/find/club')) return response(id);
        return new Response(null, {
          status:
            new Headers(init.headers).get('Authorization') === 'Bearer ' + next
              ? 200
              : 401,
        });
      });
      const sent = await allowPersonalInformation(rev).then(
        () => true,
        () => false,
      );
      await propagated;
      expect(lock).toHaveBeenCalledTimes(1);
      expect(request.mock.calls.some(([url]) => url.endsWith('/refresh'))).toBe(
        false,
      );
      expect(sent).toBe(mode === 'rotation');
      expect(
        request.mock.calls.filter(([, init]) => init.method === 'PUT'),
      ).toHaveLength(mode === 'rotation' ? 2 : 1);
    } finally {
      Reflect.deleteProperty(navigator, 'locks');
    }
  },
);

it.each(['initial', 'retry', 'body', 'unavailable'])(
  '완료된 동의의 %s 응답 처리 중 같은 계정 갱신이 겹쳐도 다시 제출하지 않는다',
  async (phase) => {
    const rev = sessionRevision();
    if (phase === 'retry')
      request
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ data: { accessToken: jwt('A', 3) } })),
        )
        .mockResolvedValueOnce(response(id));
    let finish!: (r: Response) => void;
    const rotate = () => {
      request.mockReturnValueOnce(
        new Promise<Response>((r) => {
          finish = r;
        }),
      );
      change(next, true, 'other');
    };
    request.mockImplementationOnce(async () => {
      const result = response(id);
      if (phase === 'body') {
        result.headers.set('content-type', 'application/json');
        result.text = async () => {
          rotate();
          return '{}';
        };
      } else rotate();
      return result;
    });
    const pending = allowPersonalInformation(rev).then(
      () => true,
      () => false,
    );
    await waitFor(() => expect(finish).toBeDefined());
    finish(
      phase === 'unavailable'
        ? new Response(null, { status: 503 })
        : response(id),
    );
    expect(await pending).toBe(true);
    expect(
      request.mock.calls.filter(([, init]) => init.method === 'PUT'),
    ).toHaveLength(phase === 'retry' ? 2 : 1);
  },
);

it.each([true, false])(
  '갱신 확인 중 같은 토큰으로 다시 로그인하면 이전 요청을 막고 확인 상태를 종료한다 (선조회 %s)',
  async (readFirst) => {
    const revision = sessionRevision();
    let finish!: (value: Response) => void;
    request.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    change(next);
    const pending = retryRotation();
    expect(rotationStatus()).toBe('checking');
    // 같은 값을 다시 기록하면 accessToken storage 이벤트는 발생하지 않는다.
    localStorage.removeItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.ADMIN_TOKEN_ROTATION,
        oldValue: 'round2',
      }),
    );
    if (readFirst) sessionRevision();
    finish(response(id));
    await pending;
    expect(rotationStatus()).toBe('ready');
    expect(() => assertSession(revision)).toThrow(AdminSessionChanged);
    expect(verifiedOwner()).toBeUndefined();
    assertSession(sessionRevision());
    expect(request).toHaveBeenCalledTimes(1);
  },
);

it('검증 중 마커만 다시 바뀌면 최신 확인 결과를 기다린다', async () => {
  const revision = sessionRevision();
  request
    .mockResolvedValueOnce(response('other'))
    .mockResolvedValueOnce(response(id));
  change(next);
  localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'round3');
  await waitFor(() => expect(rotationStatus()).toBe('ready'));
  expect(request).toHaveBeenCalledTimes(2);
  assertSession(revision);
  expect(verifiedOwner()).toBe(id);
});

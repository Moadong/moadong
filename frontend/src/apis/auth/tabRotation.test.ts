import { waitFor } from '@testing-library/react';
import { allowPersonalInformation } from '@/apis/auth';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import {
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
it('다른 탭의 갱신을 확인하는 동안 제출을 막고 검증 후 원래 세션을 유지한다', async () => {
  const rev = sessionRevision();
  let resolve!: (r: Response) => void;
  request.mockReturnValueOnce(
    new Promise<Response>((r) => {
      resolve = r;
    }),
  );
  change(next);
  await expect(allowPersonalInformation(rev)).rejects.toThrow();
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  expect(request.mock.calls[0][1].method).toBe('POST');
  resolve(response(id));
  await waitFor(() => expect(() => assertSession(rev)).not.toThrow());
  expect(verifiedOwner()).toBe(id);
});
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
    change(value, false);
    resolve(response(id));
    await new Promise((r) => setTimeout(r, 0));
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
    (_name: string, run: () => Promise<unknown>) =>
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

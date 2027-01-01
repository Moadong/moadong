import { allowPersonalInformation, changePassword } from '@/apis/auth';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import * as session from './adminSession';
import {
  AdminSessionChanged,
  sessionRevision,
  startSession,
} from './adminSession';
import { secureFetch } from './secureFetch';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));

const owner = 'a'.repeat(24);
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ data }), { status });
const request = jest.fn();
beforeEach(() => {
  startSession('A', owner);
  global.fetch = request.mockReset();
});

it.each([
  [
    '비밀번호',
    (revision: number) => changePassword({ password: 'sample' }, revision),
  ],
  ['동의', (revision: number) => allowPersonalInformation(revision)],
] as const)(
  '%s 제출 직전 storage 이벤트보다 먼저 계정이 바뀌어도 전송하지 않는다',
  async (_, submit) => {
    const revision = sessionRevision();
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'B');
    request.mockResolvedValue(reply('ok'));
    await expect(submit(revision)).rejects.toBeInstanceOf(AdminSessionChanged);
    expect(request).not.toHaveBeenCalled();
  },
);

it('동시 401과 늦은 401은 같은 계정 갱신과 소유자 확인을 한 번만 한다', async () => {
  let release!: () => void;
  const delay = new Promise<void>((resolve) => {
    release = resolve;
  });
  request.mockImplementation(async (url: string, options: RequestInit) => {
    if (url.endsWith('/refresh')) return reply({ accessToken: 'A2' });
    if (url.endsWith('/find/club')) return reply({ clubId: owner });
    if (url.endsWith('/late')) await delay;
    return reply(
      {},
      new Headers(options.headers).get('Authorization') === 'Bearer A2'
        ? 200
        : 401,
    );
  });
  const revision = sessionRevision();
  const late = secureFetch('/late');
  const results = await Promise.all([
    secureFetch('/first'),
    secureFetch('/second'),
  ]);
  release();
  expect([...results, await late].map((r) => r.status)).toEqual([
    200, 200, 200,
  ]);
  expect(
    request.mock.calls.filter(([url]) => url.endsWith('/refresh')),
  ).toHaveLength(1);
  expect(
    request.mock.calls.filter(([url]) => url.endsWith('/find/club')),
  ).toHaveLength(1);
  expect(sessionRevision()).toBe(revision);
});

it('동의 응답 본문을 읽는 중 세션이 바뀌면 성공 처리하지 않는다', async () => {
  const response = reply('ok');
  response.headers.set('content-type', 'application/json');
  response.text = async () => {
    startSession('B');
    return '{}';
  };
  request.mockResolvedValue(response);
  await expect(
    allowPersonalInformation(sessionRevision()),
  ).rejects.toBeInstanceOf(AdminSessionChanged);
});

it('소유자를 모르는 세션이 새 세션으로 갱신되면 계정 변경 요청은 재전송하지 않는다', async () => {
  startSession('unknown');
  request
    .mockResolvedValueOnce(reply({}, 401))
    .mockResolvedValueOnce(reply({ accessToken: 'other' }))
    .mockResolvedValueOnce(reply({}));
  await expect(
    allowPersonalInformation(sessionRevision()),
  ).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(
    request.mock.calls.filter(([, init]) => init.method === 'PUT'),
  ).toHaveLength(1);
});
it('같은 소유자 확인을 거친 갱신은 비밀번호 변경을 한 번 재시도한다', async () => {
  request
    .mockResolvedValueOnce(reply({}, 401))
    .mockResolvedValueOnce(reply({ accessToken: 'A2' }))
    .mockResolvedValueOnce(reply({ clubId: owner }))
    .mockResolvedValueOnce(reply({}));
  await changePassword({ password: 'sample' }, sessionRevision());
  expect(
    request.mock.calls.filter(([, init]) => init.method === 'PUT'),
  ).toHaveLength(2);
});

it.each([401, 403])(
  '이전 갱신의 %i 처리 직전 완료된 새 로그인을 삭제하지 않는다',
  async (status) => {
    const read = session.currentSessionToken;
    let rejected = false;
    const spy = jest
      .spyOn(session, 'currentSessionToken')
      .mockImplementation(async (revision) => {
        const value = await read(revision);
        if (rejected) {
          rejected = false;
          // 이전 토큰을 읽은 뒤 비동기 검사 결과가 호출부에 돌아가기 전에 로그인 완료
          startSession('new-login', owner);
        }
        return value;
      });
    try {
      request
        .mockResolvedValueOnce(reply({}, 401))
        .mockImplementationOnce(async () => {
          rejected = true;
          return reply({}, status);
        });
      await expect(secureFetch('/expired')).rejects.toThrow();
      expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('new-login');
    } finally {
      spy.mockRestore();
    }
  },
);

it.each(['refresh', 'find/club'])(
  '%s 응답 본문이 멈추면 제한 시간에 취소하고 세션과 다음 요청을 보호한다',
  async (path) => {
    jest.useFakeTimers();
    let signal: AbortSignal | undefined;
    const lock = jest.fn(
      (_name: string, _options: LockOptions, run: () => Promise<unknown>) =>
        run(),
    );
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: lock },
    });
    try {
      request.mockImplementation(async (url: string, init: RequestInit) => {
        if (url.endsWith(path)) {
          signal = init.signal!;
          const result = reply({});
          result.json = () =>
            new Promise((_, reject) =>
              signal!.addEventListener('abort', () =>
                reject(new DOMException('timeout', 'AbortError')),
              ),
            );
          return result;
        }
        if (url.endsWith('/refresh')) return reply({ accessToken: 'fresh' });
        return reply({}, 401);
      });
      const result = secureFetch('/expired').catch((error) => error);
      await jest.advanceTimersByTimeAsync(300);
      expect(signal?.aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(10000);
      expect(signal?.aborted).toBe(true);
      expect(await result).toBeInstanceOf(Error);
      expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('A');
      request
        .mockResolvedValueOnce(reply({}, 401))
        .mockResolvedValueOnce(reply({ accessToken: 'fresh' }))
        .mockResolvedValueOnce(reply({ clubId: owner }))
        .mockResolvedValueOnce(reply({}));
      const retry = secureFetch('/retry');
      await jest.advanceTimersByTimeAsync(300);
      expect((await retry).status).toBe(200);
      expect(lock).toHaveBeenCalledTimes(2);
    } finally {
      Reflect.deleteProperty(navigator, 'locks');
      jest.useRealTimers();
    }
  },
);

import { allowPersonalInformation, changePassword } from '@/apis/auth';
import { STORAGE_KEYS } from '@/constants/storageKeys';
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

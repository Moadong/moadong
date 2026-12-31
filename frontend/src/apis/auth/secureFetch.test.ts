import { STORAGE_KEYS } from '@/constants/storageKeys';
import { NetworkError } from '@/errors';
import { secureFetch } from './secureFetch';

// constants/api가 import.meta를 쓰는데 jest에서 파싱되지 않는다
jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost:3000',
}));

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

let fetchMock: jest.Mock;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'expired');
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('secureFetch', () => {
  it('#2715 첫 소유자 조회의 네트워크 오류를 그대로 전파하고 PATCH를 보내지 않는다', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(
      secureFetch('http://localhost:3000/api/club/info', {
        method: 'PATCH',
        expectedClubId: 'a'.repeat(24),
      }),
    ).rejects.toBeInstanceOf(NetworkError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });

  it('401이면 토큰을 갱신하고 새 토큰으로 다시 보낸다', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, 401))
      .mockResolvedValueOnce(jsonResponse({ data: { accessToken: 'fresh' } }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const response = await secureFetch('http://localhost:3000/api/x');

    expect(response.status).toBe(200);
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('fresh');
    expect(
      new Headers(fetchMock.mock.calls[2][1]?.headers).get('Authorization'),
    ).toBe('Bearer fresh');
  });

  it('갱신은 됐는데 재요청이 네트워크 오류로 실패하면 새 토큰을 지우지 않는다', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, 401))
      .mockResolvedValueOnce(jsonResponse({ data: { accessToken: 'fresh' } }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const error = await secureFetch('http://localhost:3000/api/x').catch(
      (e: Error) => e,
    );

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toMatch(/^REFRESH_FAILED/);
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('fresh');
  });

  it('갱신 자체가 실패하면 토큰을 지우고 REFRESH_FAILED로 던진다', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, 401))
      .mockResolvedValueOnce(jsonResponse({}, 401));

    await expect(secureFetch('http://localhost:3000/api/x')).rejects.toThrow(
      /^REFRESH_FAILED/,
    );
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
  });

  it.each([200, 401])(
    '#2715 이전 세션의 갱신 응답(%i)이 새 계정의 토큰을 덮어쓰거나 지우지 않는다',
    async (status) => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 401))
        .mockImplementationOnce(async () => {
          // 갱신을 기다리는 동안 다른 탭에서 로그인한다.
          localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'new-session');
          return jsonResponse({ data: { accessToken: 'old-session' } }, status);
        })
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      const result = await secureFetch('http://localhost:3000/api/x').catch(
        (error: Error) => error,
      );

      expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe(
        'new-session',
      );
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result).toBeInstanceOf(Error);
    },
  );
});

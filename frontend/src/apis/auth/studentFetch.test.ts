import { STORAGE_KEYS } from '@/constants/storageKeys';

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

const issued = (accessToken: string) =>
  jsonResponse({ statuscode: '200', message: 'ok', data: { accessToken } });

const headersOf = (call: [RequestInfo, RequestInit?]) =>
  new Headers(call[1]?.headers);

const authHeaderOf = (call: [RequestInfo, RequestInit?]) =>
  headersOf(call).get('Authorization');

const bodyOf = (call: [RequestInfo, RequestInit?]) =>
  JSON.parse((call[1]?.body as string) ?? '{}');

/** 서명은 검증하지 않으므로 payload만 맞으면 된다 */
const tokenWithSubject = (sub: string) =>
  `header.${btoa(JSON.stringify({ sub }))}.signature`;

const STUDENT_SUB = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

let fetchMock: jest.Mock;
let studentFetch: (typeof import('./studentFetch'))['studentFetch'];

beforeEach(async () => {
  localStorage.clear();
  delete window.__MOADONG_STUDENT_TOKEN__;

  // 거부된 주입 토큰을 모듈 변수로 들고 있어 테스트마다 새로 불러와야 한다
  jest.resetModules();
  ({ studentFetch } = await import('./studentFetch'));

  fetchMock = jest.fn().mockResolvedValue(jsonResponse({ ok: true }));
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('studentFetch', () => {
  describe('토큰 선택 순서', () => {
    it('OAuth 토큰을 가장 먼저 쓴다', async () => {
      localStorage.setItem(
        STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN,
        'oauth-token',
      );
      window.__MOADONG_STUDENT_TOKEN__ = 'app-token';
      localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'web-token');

      await studentFetch('/api/student/feedback/sent');

      expect(authHeaderOf(fetchMock.mock.calls[0])).toBe('Bearer oauth-token');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('OAuth 토큰이 없으면 앱 주입 토큰을 쓴다', async () => {
      window.__MOADONG_STUDENT_TOKEN__ = 'app-token';
      localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'web-token');

      await studentFetch('/api/student/feedback/sent');

      expect(authHeaderOf(fetchMock.mock.calls[0])).toBe('Bearer app-token');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('주입이 없으면 저장된 토큰을 쓴다', async () => {
      localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'web-token');

      await studentFetch('/api/student/feedback/sent');

      expect(authHeaderOf(fetchMock.mock.calls[0])).toBe('Bearer web-token');
    });

    it('둘 다 없으면 새로 발급받는다', async () => {
      fetchMock
        .mockResolvedValueOnce(issued('new-token'))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      await studentFetch('/api/student/feedback/sent');

      expect(fetchMock.mock.calls[0][0]).toContain('/auth/student');
      // 이어 붙일 신원이 없으므로 sub 없이 요청한다
      expect(bodyOf(fetchMock.mock.calls[0])).toEqual({});
      expect(authHeaderOf(fetchMock.mock.calls[1])).toBe('Bearer new-token');
      expect(localStorage.getItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN)).toBe(
        'new-token',
      );
    });
  });

  describe('401 재시도', () => {
    const key = STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN;
    const url = '/api/student/profile';
    const old = tokenWithSubject('student-a');
    const fresh = old + '-renewed';
    const other = tokenWithSubject('student-b');
    const unauthorized = () => jsonResponse({}, 401);

    it('OAuth 401은 쿠키로 갱신하고 원래 요청을 새 토큰으로 한 번만 보낸다', async () => {
      localStorage.setItem(key, old);
      const init = {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: '닉네임' }),
      };
      fetchMock
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(issued(fresh));

      expect((await studentFetch(url, init)).ok).toBe(true);
      expect(fetchMock.mock.calls[1][0]).toBe(
        'http://localhost:3000/auth/student/oauth/refresh',
      );
      expect(fetchMock.mock.calls[1][1]).toMatchObject({
        method: 'POST',
        credentials: 'include',
      });
      expect(authHeaderOf(fetchMock.mock.calls[1])).toBeNull();
      expect(fetchMock.mock.calls[2][0]).toBe(url);
      expect(fetchMock.mock.calls[2][1]).toMatchObject({
        method: 'PATCH',
        body: init.body,
      });
      expect(headersOf(fetchMock.mock.calls[2]).get('Content-Type')).toBe(
        'application/json',
      );
      expect(authHeaderOf(fetchMock.mock.calls[2])).toBe('Bearer ' + fresh);
      expect(localStorage.getItem(key)).toBe(fresh);

      expect(fetchMock).toHaveBeenCalledTimes(3);
      jest.resetModules();
      fetchMock.mockClear();
      await (await import('./studentFetch')).studentFetch(url);
      expect(authHeaderOf(fetchMock.mock.calls[0])).toBe('Bearer ' + fresh);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('동시 401과 늦게 도착한 401 모두 한 번 갱신한 토큰을 쓴다', async () => {
      localStorage.setItem(key, old);
      let release!: (r: Response) => void;
      const delayed = new Promise<Response>((resolve) => {
        release = resolve;
      });
      fetchMock
        .mockReturnValueOnce(delayed)
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(issued(fresh));
      const late = studentFetch(url);
      await Promise.all([
        studentFetch(url),
        studentFetch('/api/student/feedback/sent'),
      ]);
      release(unauthorized());
      await late;
      expect(fetchMock.mock.calls.slice(4).map(authHeaderOf)).toEqual(
        Array(3).fill('Bearer ' + fresh),
      );
      expect(fetchMock).toHaveBeenCalledTimes(7);
    });

    it.each([401, 403])(
      '갱신이 %i로 거부되면 재로그인 전까지 앱 및 익명 토큰을 쓰지 않는다',
      async (status) => {
        localStorage.setItem(key, old);
        window.__MOADONG_STUDENT_TOKEN__ = 'app-token';
        localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'web-token');
        fetchMock
          .mockResolvedValueOnce(unauthorized())
          .mockResolvedValueOnce(jsonResponse({}, status));

        await expect(studentFetch(url)).rejects.toThrow(
          'STUDENT_OAUTH_EXPIRED',
        );
        expect(localStorage.getItem(key)).toBeNull();
        await expect(studentFetch(url)).rejects.toThrow(
          'STUDENT_OAUTH_EXPIRED',
        );
        expect(fetchMock).toHaveBeenCalledTimes(2);
        localStorage.setItem(key, other);
        await studentFetch(url);
        expect(authHeaderOf(fetchMock.mock.calls[2])).toBe('Bearer ' + other);
      },
    );

    it('갱신 이후에도 401이면 재귀 호출 없이 만료 처리한다', async () => {
      localStorage.setItem(key, old);
      fetchMock
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(issued(fresh))
        .mockResolvedValueOnce(unauthorized());
      await expect(studentFetch(url)).rejects.toThrow('STUDENT_OAUTH_EXPIRED');
      expect(localStorage.getItem(key)).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it.each(['offline', '503', 'empty'])(
      '갱신 실패(%s) 시 세션을 보존해 다음 요청에서 복구한다',
      async (cause) => {
        localStorage.setItem(key, old);
        fetchMock.mockResolvedValueOnce(unauthorized());
        if (cause === 'offline')
          fetchMock.mockRejectedValueOnce(new TypeError('offline'));
        else
          fetchMock.mockResolvedValueOnce(
            jsonResponse({}, cause === '503' ? 503 : 200),
          );
        await expect(studentFetch(url)).rejects.toThrow();
        expect(localStorage.getItem(key)).toBe(old);
        fetchMock
          .mockResolvedValueOnce(unauthorized())
          .mockResolvedValueOnce(issued(fresh));
        await studentFetch(url);
        expect(localStorage.getItem(key)).toBe(fresh);
      },
    );

    it('쿠키의 계정이 다르면 새 토큰을 저장하거나 변경 요청을 재전송하지 않는다', async () => {
      localStorage.setItem(key, old);
      fetchMock
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(issued(other));
      await expect(studentFetch(url, { method: 'PATCH' })).rejects.toThrow(
        'STUDENT_OAUTH_EXPIRED',
      );
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(localStorage.getItem(key)).toBeNull();
    });

    it.each([null, other])(
      '갱신 중 로그아웃 또는 계정 전환이 일어나면 늦은 성공을 버린다 (%#)',
      async (next) => {
        localStorage.setItem(key, old);
        fetchMock
          .mockResolvedValueOnce(unauthorized())
          .mockImplementationOnce(async () => {
            if (next) localStorage.setItem(key, next);
            else localStorage.removeItem(key);
            return issued(fresh);
          });
        await expect(studentFetch(url)).rejects.toThrow();
        expect(localStorage.getItem(key)).toBe(next);
        expect(fetchMock).toHaveBeenCalledTimes(2);
      },
    );

    it('로그아웃 후 도착한 OAuth 401을 익명 재발급으로 보내지 않는다', async () => {
      localStorage.setItem(key, old);
      fetchMock.mockImplementationOnce(async () => {
        localStorage.removeItem(key);
        return unauthorized();
      });
      await expect(studentFetch(url)).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('저장된 익명 토큰이 거부되면 재발급해 다시 보낸다', async () => {
      localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'stale');
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 401))
        .mockResolvedValueOnce(issued('fresh'))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      await studentFetch('/api/student/feedback/sent');

      expect(authHeaderOf(fetchMock.mock.calls[2])).toBe('Bearer fresh');
    });

    // 저장분은 앱과 무관한 옛 토큰이라 재시도해도 같이 실패한다
    it('주입 토큰이 거부되면 저장분을 재사용하지 않고 새로 발급한다', async () => {
      window.__MOADONG_STUDENT_TOKEN__ = 'app-token';
      localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'old-web-token');
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 401))
        .mockResolvedValueOnce(issued('fresh'))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      await studentFetch('/api/student/feedback/sent');

      expect(fetchMock.mock.calls[1][0]).toContain('/auth/student');
      expect(authHeaderOf(fetchMock.mock.calls[2])).toBe('Bearer fresh');
    });

    // 매번 재발급하면 발급마다 신원이 갈려 방금 보낸 편지가 다음 조회에서 안 보인다
    it('거부된 주입 토큰은 다음 요청에서 다시 쓰지 않는다', async () => {
      window.__MOADONG_STUDENT_TOKEN__ = 'app-token';
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 401))
        .mockResolvedValueOnce(issued('fresh'))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      await studentFetch('/api/student/feedback/sent');
      fetchMock.mockClear();

      await studentFetch('/api/student/feedback/received');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(authHeaderOf(fetchMock.mock.calls[0])).toBe('Bearer fresh');
    });

    // 서명 키를 교체하면 전 사용자의 토큰이 한 번에 무효가 된다.
    // sub를 다시 보내지 않으면 그 자리에서 새 신원이 되고 편지함이 비어 보인다.
    it('거부된 익명 토큰의 sub로 재발급해 신원을 잇는다', async () => {
      localStorage.setItem(
        STORAGE_KEYS.STUDENT_ACCESS_TOKEN,
        tokenWithSubject(STUDENT_SUB),
      );
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 401))
        .mockResolvedValueOnce(issued('fresh'))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      await studentFetch('/api/student/feedback/sent');

      expect(fetchMock.mock.calls[1][0]).toContain('/auth/student');
      expect(bodyOf(fetchMock.mock.calls[1])).toEqual({ sub: STUDENT_SUB });
    });

    it('주입 토큰이 거부돼도 그 sub로 발급해 앱과 신원을 맞춘다', async () => {
      window.__MOADONG_STUDENT_TOKEN__ = tokenWithSubject(STUDENT_SUB);
      localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'old-web-token');
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 401))
        .mockResolvedValueOnce(issued('fresh'))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      await studentFetch('/api/student/feedback/sent');

      expect(bodyOf(fetchMock.mock.calls[1])).toEqual({ sub: STUDENT_SUB });
    });

    // UUIDv4가 아니면 서버가 400을 준다. 새 신원으로 가는 편이 낫다
    it('sub를 읽을 수 없는 토큰이면 sub 없이 발급한다', async () => {
      localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'not-a-jwt');
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 401))
        .mockResolvedValueOnce(issued('fresh'))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      await studentFetch('/api/student/feedback/sent');

      expect(bodyOf(fetchMock.mock.calls[1])).toEqual({});
    });

    it('앱이 새 토큰을 주입하면 다시 그것을 우선 쓴다', async () => {
      window.__MOADONG_STUDENT_TOKEN__ = 'app-token';
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 401))
        .mockResolvedValueOnce(issued('fresh'))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));
      await studentFetch('/api/student/feedback/sent');

      window.__MOADONG_STUDENT_TOKEN__ = 'app-token-2';
      fetchMock.mockClear();
      await studentFetch('/api/student/feedback/received');

      expect(authHeaderOf(fetchMock.mock.calls[0])).toBe('Bearer app-token-2');
    });
  });

  // 객체 전개로 헤더를 합치면 Headers 인스턴스와 튜플 배열이 통째로 사라진다
  describe('헤더 보존', () => {
    it.each<[string, HeadersInit]>([
      ['객체', { 'Content-Type': 'application/json' }],
      ['Headers', new Headers({ 'Content-Type': 'application/json' })],
      ['튜플 배열', [['Content-Type', 'application/json']]],
    ])(
      '%s 형식으로 준 헤더를 유지한 채 Authorization을 얹는다',
      async (_, headers) => {
        localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'web-token');

        await studentFetch('/api/student/feedback', {
          method: 'POST',
          headers,
        });

        const sent = headersOf(fetchMock.mock.calls[0]);
        expect(sent.get('Content-Type')).toBe('application/json');
        expect(sent.get('Authorization')).toBe('Bearer web-token');
      },
    );
  });
});

it('로그인된 앱에서 401이면 웹 쿠키와 익명 발급을 건너뛰고 같은 앱 계정으로 재시도한다', async () => {
  const old = tokenWithSubject('account');
  const next = old + '2';
  const bridge = window as Window & { __MOADONG_APP_SESSION__?: boolean };
  bridge.__MOADONG_APP_SESSION__ = true;
  window.__MOADONG_STUDENT_TOKEN__ = old;
  localStorage.setItem(STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN, 'stale');
  window.ReactNativeWebView = {
    postMessage: jest.fn((raw) => {
      const { requestId } = JSON.parse(raw);
      window.dispatchEvent(
        new CustomEvent('moadong:session', {
          detail: { requestId, token: next },
        }),
      );
    }),
  };
  fetchMock
    .mockResolvedValueOnce(jsonResponse({}, 401))
    .mockResolvedValueOnce(jsonResponse({}));
  try {
    await studentFetch('/api/student/profile');
    expect(fetchMock.mock.calls.map(authHeaderOf)).toEqual([
      'Bearer ' + old,
      'Bearer ' + next,
    ]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/student/profile',
      '/api/student/profile',
    ]);
  } finally {
    delete bridge.__MOADONG_APP_SESSION__;
    delete window.ReactNativeWebView;
  }
});

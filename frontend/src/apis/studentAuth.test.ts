import { STORAGE_KEYS } from '@/constants/storageKeys';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost:3000',
}));

jest.mock('@/constants/oauthClient', () => ({
  KAKAO_CLIENT_ID: 'test-kakao-client-id',
  GOOGLE_CLIENT_ID: 'test-google-client-id',
  APPLE_CLIENT_ID: 'test-apple-client-id',
}));

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

let fetchMock: jest.Mock;
let getStudentOAuthUrl: (typeof import('./studentAuth'))['getStudentOAuthUrl'];
let exchangeStudentOAuthCode: (typeof import('./studentAuth'))['exchangeStudentOAuthCode'];

beforeEach(async () => {
  sessionStorage.clear();

  Object.defineProperty(globalThis.crypto, 'randomUUID', {
    value: jest.fn().mockReturnValue('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'),
    configurable: true,
    writable: true,
  });

  jest.resetModules();
  ({ getStudentOAuthUrl, exchangeStudentOAuthCode } =
    await import('./studentAuth'));

  fetchMock = jest.fn().mockResolvedValue(jsonResponse({ ok: true }));
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('getStudentOAuthUrl', () => {
  it('kakao URL에 client_id, redirect_uri, response_type, state가 포함된다', () => {
    const url = new URL(getStudentOAuthUrl('kakao'));

    expect(url.origin + url.pathname).toBe(
      'https://kauth.kakao.com/oauth/authorize',
    );
    expect(url.searchParams.get('client_id')).toBe('test-kakao-client-id');
    expect(url.searchParams.get('redirect_uri')).toContain('/login/callback');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('state')).toBeTruthy();
  });

  it('google URL에 client_id, redirect_uri, response_type, scope, state가 포함된다', () => {
    const url = new URL(getStudentOAuthUrl('google'));

    expect(url.origin + url.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    );
    expect(url.searchParams.get('client_id')).toBe('test-google-client-id');
    expect(url.searchParams.get('redirect_uri')).toContain('/login/callback');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('scope')).toBe('openid');
    expect(url.searchParams.get('state')).toBeTruthy();
  });

  it('Apple은 추가 권한 없이 콜백 쿼리로 인가 코드를 요청한다', () => {
    const url = new URL(getStudentOAuthUrl('apple'));

    expect(url.origin + url.pathname).toBe(
      'https://appleid.apple.com/auth/authorize',
    );
    expect(url.searchParams.get('client_id')).toBe('test-apple-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe(
      `${window.location.origin}/login/callback`,
    );
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('response_mode')).toBe('query');
    expect(url.searchParams.has('scope')).toBe(false);
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.searchParams.get('state')).toBe(
      sessionStorage.getItem(STORAGE_KEYS.STUDENT_OAUTH_STATE),
    );
  });

  it('state를 sessionStorage에 저장한다', () => {
    const url = new URL(getStudentOAuthUrl('kakao'));
    const state = url.searchParams.get('state');

    expect(sessionStorage.getItem(STORAGE_KEYS.STUDENT_OAUTH_STATE)).toBe(
      state,
    );
  });

  it('crypto.randomUUID가 없는 구형 웹뷰에서도 state를 만든다', () => {
    Object.defineProperty(globalThis.crypto, 'randomUUID', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    const url = new URL(getStudentOAuthUrl('kakao'));
    const state = url.searchParams.get('state');

    expect(state).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(sessionStorage.getItem(STORAGE_KEYS.STUDENT_OAUTH_STATE)).toBe(
      state,
    );
  });
});

describe('exchangeStudentOAuthCode', () => {
  it('Apple 인가 코드와 동일한 콜백 주소를 학생 세션 발급 API로 보낸다', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        statuscode: '200',
        data: { accessToken: 'test-token', isNewUser: true },
      }),
    );

    const result = await exchangeStudentOAuthCode('apple', 'test-code');

    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3000/auth/student/oauth/apple/callback');
    expect(request.method).toBe('POST');
    expect(request.credentials).toBe('include');
    expect(JSON.parse(request.body)).toEqual({
      code: 'test-code',
      redirectUri: `${window.location.origin}/login/callback`,
    });
    expect(result.isNewUser).toBe(true);
  });

  it('accessToken이 없으면 에러를 던진다', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ statuscode: '200', message: 'ok', data: {} }),
    );

    await expect(
      exchangeStudentOAuthCode('kakao', 'some-code'),
    ).rejects.toThrow('accessToken이 없습니다.');
  });

  it('accessToken이 있으면 반환한다', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        statuscode: '200',
        message: 'ok',
        data: { accessToken: 'token-123', isNewUser: false },
      }),
    );

    const result = await exchangeStudentOAuthCode('kakao', 'some-code');

    expect(result.accessToken).toBe('token-123');
    expect(result.isNewUser).toBe(false);
  });
});

describe('logoutStudentOAuth', () => {
  const key = STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN;

  beforeEach(() => {
    localStorage.setItem(key, 'student');
    localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'anonymous');
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'admin');
  });

  it('로그아웃은 쿠키를 보내고 학생 로그인 정보만 지운다', async () => {
    const { logoutStudentOAuth } = await import('./studentAuth');
    await logoutStudentOAuth();
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3000/auth/student/oauth/logout');
    expect(request.credentials).toBe('include');
    expect(request.method).toBe('POST');
    expect(request.cache).toBe('no-store');
    expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN)).toBe(
      'anonymous',
    );
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('admin');
    await logoutStudentOAuth();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('서버 로그아웃이 실패해도 로컬 세션을 지우고 오류를 전달한다', async () => {
    const { logoutStudentOAuth } = await import('./studentAuth');
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(logoutStudentOAuth()).rejects.toThrow();
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('진행 중인 갱신 쿠키가 도착한 뒤 로그아웃하고 기존 요청은 재시도하지 않는다', async () => {
    const { logoutStudentOAuth } = await import('./studentAuth');
    const { studentFetch } = await import('./auth/studentFetch');
    let release!: (value: Response) => void;
    const response = new Promise<Response>((resolve) => {
      release = resolve;
    });
    let started!: () => void;
    const refreshing = new Promise<void>((resolve) => {
      started = resolve;
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, 401))
      .mockImplementationOnce(() => {
        started();
        return response;
      });
    const request = studentFetch('/api/student/profile');
    const rejected = expect(request).rejects.toThrow();
    await refreshing;
    const logout = logoutStudentOAuth();
    expect(localStorage.getItem(key)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    release(jsonResponse({ data: { accessToken: 'renewed' } }));
    await Promise.all([logout, rejected]);
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      '/api/student/profile',
      'http://localhost:3000/auth/student/oauth/refresh',
      'http://localhost:3000/auth/student/oauth/logout',
    ]);
    expect(localStorage.getItem(key)).toBeNull();
  });
});

it('탈퇴는 일반 로그인과 다른 state로 기존 콜백을 사용하고 가입을 시작하지 않는다', async () => {
  const { getStudentWithdrawalUrl } = await import('./studentAuth');
  const loginUrl = new URL(getStudentOAuthUrl('google'));
  const url = new URL(getStudentWithdrawalUrl('google'));
  expect(url.searchParams.get('redirect_uri')).toBe(
    loginUrl.searchParams.get('redirect_uri'),
  );
  expect(url.searchParams.get('state')).not.toBe(
    loginUrl.searchParams.get('state'),
  );
  expect(url.searchParams.get('state')).toBe(
    sessionStorage.getItem('studentWithdrawalState'),
  );
  expect(sessionStorage.getItem(STORAGE_KEYS.STUDENT_OAUTH_STATE)).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});

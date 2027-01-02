import '@testing-library/jest-dom';
import { StrictMode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { getStudentWithdrawalUrl } from '@/apis/studentAuth';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import StudentOAuthCallbackPage from '@/pages/CallbackPage/StudentOAuthCallbackPage';
import StudentWithdrawalPage from '@/pages/StudentWithdrawalPage/StudentWithdrawalPage';
import { theme } from '@/styles/theme';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://api.test',
}));
jest.mock('@/constants/oauthClient', () => ({
  KAKAO_CLIENT_ID: 'kakao',
  GOOGLE_CLIENT_ID: 'google',
  APPLE_CLIENT_ID: undefined,
}));
jest.mock('@/assets/images/icons/sns/apple_icon.svg', () => 'apple.svg');
jest.mock('@/assets/images/icons/sns/google_icon.svg', () => 'google.svg');
jest.mock('@/assets/images/icons/sns/kakao_icon.svg', () => 'kakao.svg');

const key = STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN;
const token = (sub: string) =>
  'header.' + btoa(JSON.stringify({ sub })) + '.signature';
const verified = {
  nickname: '모아',
  accountId: 'account-A',
  proof: 'one-use-secret',
};
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ data }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const fetchMock = jest.fn();
const originalFetch = global.fetch;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  global.fetch = fetchMock.mockReset();
});

afterEach(() => {
  global.fetch = originalFetch;
  delete window.ReactNativeWebView;
  delete window.__MOADONG_APP_SESSION__;
  delete window.__MOADONG_CAN_WITHDRAW__;
  jest.restoreAllMocks();
});

function open(path = '/account/delete') {
  history.replaceState(null, '', path);
  render(
    <StrictMode>
      <ThemeProvider theme={theme}>
        <BrowserRouter>
          <Routes>
            <Route path='/account/delete' element={<StudentWithdrawalPage />} />
            <Route
              path='/login/callback'
              element={<StudentOAuthCallbackPage />}
            />
            <Route path='/' element={<p>홈</p>} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </StrictMode>,
  );
}

function callback(override?: string) {
  const state = new URL(getStudentWithdrawalUrl('google')).searchParams.get(
    'state',
  )!;
  open(
    '/login/callback?' +
      (override ?? new URLSearchParams({ state, code: 'sample' })),
  );
}

it('웹에서 앱 없이 삭제 범위와 세 가지 계정 확인 방법을 안내한다', () => {
  open();
  expect(screen.getByText(/지원서/)).toBeInTheDocument();
  for (const provider of ['구글', '카카오', 'Apple']) {
    expect(
      screen.getByRole('button', {
        name: new RegExp(provider + '.*계정 확인'),
      }),
    ).toBeEnabled();
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it('웹 콜백에서 가입 없이 계정을 확인하고, 최종 확인해야 한 번만 탈퇴한다', async () => {
  localStorage.setItem(key, token('account-A'));
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'admin');
  fetchMock
    .mockResolvedValueOnce(response(verified))
    .mockResolvedValueOnce(response('ok'));
  callback();
  expect(screen.getByRole('status')).toHaveTextContent(/계정을 확인/);
  const confirm = await screen.findByRole('button', { name: '회원 탈퇴 확정' });
  expect(screen.getByText(/모아님/)).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith(
    'https://api.test/auth/student/oauth/withdrawal/verify',
    expect.objectContaining({
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({
        provider: 'google',
        code: 'sample',
        redirectUri: location.origin + '/login/callback',
      }),
    }),
  );
  expect(location.search).toBe('');
  expect(sessionStorage.getItem('studentWithdrawalState')).toBeNull();
  for (const value of [
    location.href,
    history.state,
    sessionStorage,
    localStorage,
  ]) {
    expect(JSON.stringify(value)).not.toContain(verified.proof);
  }
  fireEvent.click(confirm);
  expect(confirm).toBeDisabled();
  expect(screen.getByRole('button', { name: '취소' })).toBeDisabled();
  fireEvent.click(confirm);
  expect(await screen.findByText(/탈퇴가 완료/)).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://api.test/auth/student/oauth/withdrawal',
    expect.objectContaining({
      method: 'DELETE',
      credentials: 'include',
      body: JSON.stringify({ proof: verified.proof }),
    }),
  );
  expect(localStorage.getItem(key)).toBeNull();
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('admin');
});

it('비로그인 상태에서 확인한 계정도 최종 확인 전에 취소할 수 있다', async () => {
  fetchMock.mockResolvedValueOnce(response(verified));
  callback();
  fireEvent.click(await screen.findByRole('button', { name: '취소' }));
  expect(screen.queryByText(/모아님/)).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem(key)).toBeNull();
});

it.each(['state=wrong&code=sample', 'error=access_denied'])(
  '인증을 취소했거나 state가 다르면 요청하지 않는다 %s',
  async (query) => {
    callback(query);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  },
);

it.each([401, 502])(
  '인증 실패 시 가입과 삭제를 진행하지 않는다 (%s)',
  async (status) => {
    fetchMock.mockResolvedValueOnce(response({}, status));
    callback();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '회원 탈퇴 확정' }),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);

it.each([401, 502, 200])(
  '삭제 오류나 잘못된 응답을 성공으로 표시하지 않고 세션을 유지한다 (%s)',
  async (status) => {
    localStorage.setItem(key, token('account-A'));
    fetchMock
      .mockResolvedValueOnce(response(verified))
      .mockResolvedValueOnce(response({}, status));
    callback();
    fireEvent.click(
      await screen.findByRole('button', { name: '회원 탈퇴 확정' }),
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/탈퇴가 완료/)).not.toBeInTheDocument();
    expect(localStorage.getItem(key)).toBe(token('account-A'));
  },
);

it('로그인한 계정과 다른 계정을 인증하면 삭제하지 않는다', async () => {
  localStorage.setItem(key, token('account-B'));
  fetchMock.mockResolvedValueOnce(response(verified));
  callback();
  expect(await screen.findByRole('alert')).toHaveTextContent(/다른 계정/);
  expect(screen.queryByText('회원 탈퇴 확정')).not.toBeInTheDocument();
});

it('확인 후 다른 계정으로 전환하면 삭제 요청을 보내지 않는다', async () => {
  fetchMock.mockResolvedValueOnce(response(verified));
  callback();
  const confirm = await screen.findByRole('button', { name: '회원 탈퇴 확정' });
  localStorage.setItem(key, token('account-B'));
  fireEvent.click(confirm);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('삭제 응답이 도착했을 때 다른 계정이 로그인되어 있으면 보존한다', async () => {
  fetchMock
    .mockResolvedValueOnce(response(verified))
    .mockImplementationOnce(async () => {
      localStorage.setItem(key, token('account-B'));
      return response('ok');
    });
  callback();
  fireEvent.click(
    await screen.findByRole('button', { name: '회원 탈퇴 확정' }),
  );
  expect(await screen.findByText(/탈퇴가 완료/)).toBeInTheDocument();
  expect(localStorage.getItem(key)).toBe(token('account-B'));
});

it.each(['flag', 'ua'])('지원 앱은 네이티브 확인창만 요청한다 (%s)', (mode) => {
  const postMessage = jest.fn();
  window.ReactNativeWebView = { postMessage };
  window.__MOADONG_APP_SESSION__ = true;
  if (mode === 'flag') window.__MOADONG_CAN_WITHDRAW__ = true;
  else
    jest
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('MoadongApp MoadongWithdrawal/1');
  open();
  fireEvent.click(screen.getByRole('button', { name: '회원 탈퇴' }));
  expect(postMessage).toHaveBeenCalledWith('{"type":"STUDENT_WITHDRAW"}');
  expect(screen.queryByText(/탈퇴가 완료/)).not.toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('지원하지 않는 앱에서는 업데이트와 웹 개인정보 처리방침을 통한 탈퇴를 안내한다', () => {
  window.ReactNativeWebView = { postMessage: jest.fn() };
  window.__MOADONG_APP_SESSION__ = true;
  open();
  expect(screen.getByText(/업데이트/)).toBeInTheDocument();
  expect(screen.getByText(/개인정보 처리방침.*회원 탈퇴/)).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /계정 확인|회원 탈퇴/ }),
  ).not.toBeInTheDocument();
});

it('3분이 지나면 다시 인증해야 하며 기존 확인 버튼을 없앤다', async () => {
  jest.useFakeTimers();
  try {
    fetchMock.mockResolvedValueOnce(response(verified));
    callback();
    expect(await screen.findByText(/3분 안에/)).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(179_000));
    expect(
      screen.getByRole('button', { name: '회원 탈퇴 확정' }),
    ).toBeEnabled();
    act(() => jest.advanceTimersByTime(1_000));
    expect(screen.queryByText('회원 탈퇴 확정')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/인증 시간/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it('제공사 설정이 없으면 잘못된 주소로 보내지 않고 탈퇴 안내를 유지한다', () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: /Apple로 계정 확인/ }));
  expect(screen.getByRole('alert')).toHaveTextContent(/계정 확인/);
  expect(sessionStorage.getItem('studentWithdrawalState')).toBeNull();
});

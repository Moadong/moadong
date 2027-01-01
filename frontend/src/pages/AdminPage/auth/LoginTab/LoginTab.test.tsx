import { MemoryRouter } from 'react-router-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { login } from '@/apis/auth';
import { sessionRevision, startSession } from '@/apis/auth/adminSession';
import { LoginRetryRequired } from '@/apis/auth/authErrors';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import { theme } from '@/styles/theme';
import LoginTab from './LoginTab';

jest.mock('@/apis/auth', () => ({ login: jest.fn() }));
jest.mock('@/assets/images/logos/moadong_name_logo.svg', () => 'logo.svg');
jest.mock('@/hooks/useAuth', () => () => ({
  isLoading: false,
  isAuthenticated: false,
}));
jest.mock('@/components/common/Header/Header', () => () => null);
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => () => jest.fn());

afterEach(() => {
  jest.restoreAllMocks();
  jest.mocked(login).mockReset();
  startSession(null);
  useAdminClubStore.setState({ clubId: null });
  localStorage.clear();
});

function renderLogin() {
  return render(
    <MemoryRouter>
      <ThemeProvider theme={theme}>
        <LoginTab />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

const jwt = (n: number) =>
  'mock.' + btoa(JSON.stringify({ sub: 'A', n })) + '.mock';

it('갱신 중 취소된 첫 클릭은 한 번 안내하고 입력값을 유지한 채 직접 재시도할 수 있다', async () => {
  const notice = jest.spyOn(window, 'alert').mockImplementation(() => {});
  const request = jest.spyOn(global, 'fetch').mockRejectedValue(new Error());
  const actual =
    jest.requireActual<typeof import('@/apis/auth')>('@/apis/auth');
  jest.mocked(login).mockImplementationOnce(actual.login);
  startSession(jwt(1));
  renderLogin();
  const id = screen.getByPlaceholderText<HTMLInputElement>('아이디');
  const password = screen.getByPlaceholderText<HTMLInputElement>('비밀번호');
  fireEvent.change(id, { target: { value: 'sample' } });
  fireEvent.change(password, { target: { value: 'sample-password' } });
  fireEvent.click(screen.getByRole('button', { name: '로그인' }));
  localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'rotation');
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, jwt(2));
  await screen.findByRole('button', { name: '로그인' });
  expect(request).not.toHaveBeenCalled();
  expect(notice).toHaveBeenCalledTimes(1);
  expect(notice).toHaveBeenCalledWith(
    '로그인 상태가 변경됐어요. 다시 로그인해 주세요.',
  );
  expect(id.value).toBe('sample');
  expect(password.value).toBe('sample-password');

  jest.mocked(login).mockResolvedValueOnce(sessionRevision());
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));
  });
  expect(login).toHaveBeenCalledTimes(2);
  expect(notice).toHaveBeenLastCalledWith(
    '로그인 성공! 관리자 페이지로 이동합니다.',
  );
});

it.each(['화면 이탈', '같은 토큰으로 구버전 재로그인', '후속 갱신'])(
  '안내 직전에 상태가 바뀌면 이전 안내를 생략한다 (%s)',
  async (mode) => {
    const notice = jest.spyOn(window, 'alert').mockImplementation(() => {});
    startSession(jwt(2));
    localStorage.removeItem(STORAGE_KEYS.ADMIN_SESSION_EPOCH);
    localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'rotation');
    const { unmount } = renderLogin();
    jest
      .mocked(login)
      .mockRejectedValueOnce(
        new LoginRetryRequired(sessionRevision(), 'rotation'),
      );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '로그인' }));
      if (mode === '화면 이탈') unmount();
      else if (mode === '후속 갱신')
        localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'new');
      else localStorage.removeItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION);
    });
    expect(login).toHaveBeenCalledTimes(1);
    expect(notice).not.toHaveBeenCalled();
  },
);

it('취소 직후 다른 로그인이 완료되면 이전 화면의 재시도 안내도 생략한다', async () => {
  const notice = jest.spyOn(window, 'alert').mockImplementation(() => {});
  jest.mocked(login).mockImplementationOnce(async () => {
    const error = new LoginRetryRequired(sessionRevision(), 'rotation');
    startSession('next', 'next-club');
    localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION, 'rotation');
    throw error;
  });
  renderLogin();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));
  });
  expect(notice).not.toHaveBeenCalled();
});

it.each(['성공', '실패'])(
  '#2715 이전 로그인 %s 응답이 새 계정의 정보와 안내를 덮어쓰지 않는다',
  async (outcome) => {
    jest.spyOn(window, 'alert').mockImplementation(() => {});
    const previous = sessionRevision();
    let finish!: () => void;
    jest.mocked(login).mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          finish = () => {
            if (outcome === '실패') reject(new Error('이전 로그인 오류'));
            else resolve(previous);
          };
        }),
    );
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));
    await act(async () => {
      startSession('next', 'next-club');
      useAdminClubStore.getState().setClubId('next-club');
      localStorage.setItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO, 'false');
      finish();
    });
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('next');
    expect(useAdminClubStore.getState().clubId).toBe('next-club');
    expect(localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO)).toBe(
      'false',
    );
    expect(window.alert).not.toHaveBeenCalled();
  },
);

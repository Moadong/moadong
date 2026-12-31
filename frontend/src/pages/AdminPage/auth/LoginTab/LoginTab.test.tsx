import { MemoryRouter } from 'react-router-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { login } from '@/apis/auth';
import { startSession } from '@/apis/auth/adminSession';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import { theme } from '@/styles/theme';
import LoginTab from './LoginTab';

jest.mock('@/apis/auth', () => ({ login: jest.fn() }));
jest.mock('@/hooks/useAuth', () => () => ({
  isLoading: false,
  isAuthenticated: false,
}));
jest.mock('@/components/common/Header/Header', () => () => null);
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => () => jest.fn());

afterEach(() => {
  jest.restoreAllMocks();
  startSession(null);
  useAdminClubStore.setState({ clubId: null });
  localStorage.clear();
});

it.each(['성공', '실패'])(
  '#2715 이전 로그인 %s 응답이 새 계정의 정보와 안내를 덮어쓰지 않는다',
  async (outcome) => {
    jest.spyOn(window, 'alert').mockImplementation(() => {});
    let finish!: () => void;
    jest.mocked(login).mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          finish = () => {
            if (outcome === '실패') reject(new Error('이전 로그인 오류'));
            else
              resolve({
                accessToken: 'previous',
                clubId: 'previous-club',
                allowedPersonalInformation: true,
              });
          };
        }),
    );
    render(
      <MemoryRouter>
        <ThemeProvider theme={theme}>
          <LoginTab />
        </ThemeProvider>
      </MemoryRouter>,
    );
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

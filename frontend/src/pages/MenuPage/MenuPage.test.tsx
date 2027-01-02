import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { logoutStudentOAuth } from '@/apis/studentAuth';
import { useStudentProfile } from '@/hooks/Queries/useStudentProfile';
import MenuPage from './MenuPage';

jest.mock('@/apis/studentAuth', () => ({ logoutStudentOAuth: jest.fn() }));
jest.mock('@/hooks/Queries/useStudentProfile', () => ({
  useStudentProfile: jest.fn(),
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => () => jest.fn());

function renderMenu() {
  render(
    <MemoryRouter initialEntries={['/menu']}>
      <MenuPage />
    </MemoryRouter>,
  );
}
beforeEach(() => {
  (useStudentProfile as jest.Mock).mockReturnValue({
    data: { nickname: '봄날의 해달', profileImageUrl: null },
  });
});
afterEach(() => {
  jest.clearAllMocks();
  localStorage.removeItem('studentLoginAccessToken');
  delete window.ReactNativeWebView;
  jest.restoreAllMocks();
});

it.each(['Mobile Safari', 'MoadongApp/1.7.0'])(
  '비로그인 상태에서는 계정 메뉴와 프로필 요청이 없다 (%s)',
  (ua) => {
    jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
    renderMenu();
    expect(useStudentProfile).not.toHaveBeenCalled();
    expect(screen.getByText('모아동 우체통')).toBeInTheDocument();
    expect(
      screen.queryByText(/로그아웃|회원 탈퇴|프로필 편집/),
    ).not.toBeInTheDocument();
  },
);

it('로그인 필수 앱에서는 토큰 주입 전에도 계정 메뉴를 열 수 있다', () => {
  jest
    .spyOn(navigator, 'userAgent', 'get')
    .mockReturnValue('MoadongApp/1.8.0 MoadongSession/1 MoadongWithdrawal/1');
  window.ReactNativeWebView = { postMessage: jest.fn() };
  renderMenu();
  expect(screen.getByText('봄날의 해달')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '프로필 편집' })).toHaveAttribute(
    'href',
    '/menu/profile',
  );
  expect(screen.getByRole('link', { name: '회원 탈퇴' })).toHaveAttribute(
    'href',
    '/account/delete',
  );
  expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument();
});

it('웹에서 프로필 조회가 실패해도 로그아웃과 탈퇴가 가능하다', async () => {
  localStorage.setItem('studentLoginAccessToken', 'student');
  const refetch = jest.fn();
  (useStudentProfile as jest.Mock).mockReturnValue({ isError: true, refetch });
  renderMenu();
  await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('link', { name: '회원 탈퇴' })).toHaveAttribute(
    'href',
    '/account/delete',
  );
  await userEvent.click(screen.getByRole('button', { name: '로그아웃' }));
  expect(logoutStudentOAuth).toHaveBeenCalledTimes(1);
});

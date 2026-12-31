import '@testing-library/jest-dom';
import { Link, MemoryRouter, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { sessionRevision, startSession } from '@/apis/auth/adminSession';
import { useAdminSession } from '@/hooks/useAdminSession';
import useClubSaveGuard from '@/hooks/useClubSaveGuard';
import PrivateRoute from './PrivateRoute';

jest.mock('@/constants/api', () => ({ default: 'https://test.invalid' }));
jest.mock('@/apis/auth', () => ({
  getClubIdByToken: async () => 'a'.repeat(24),
}));
jest.mock('@/components/common/Spinner/Spinner', () => () => null);

it.each([
  'account-edit',
  'calendar-sync',
  'applicants-list',
  'club-intro',
  'club-info',
  'recruit-edit',
  'club-info/',
  'club-intro/',
  'recruit-edit/',
  'recruit-edit/extra',
])('%s 계정 전환 시 기존 초안 보호 화면만 유지한다', async (path) => {
  startSession('A');
  render(
    <MemoryRouter initialEntries={['/admin/' + path]}>
      <PrivateRoute>기존 관리자 화면</PrivateRoute>
    </MemoryRouter>,
  );
  await screen.findByText('기존 관리자 화면');
  act(() => startSession('B'));
  expect(!!screen.queryByText('기존 관리자 화면')).toBe(
    ['club-intro', 'club-info', 'recruit-edit'].includes(
      path.replace(/\/$/, ''),
    ),
  );
});

function Editor() {
  const guard = useClubSaveGuard('a'.repeat(24));
  const revision = useAdminSession();
  return (
    <>
      <button onClick={() => void guard.resume()}>복구</button>
      <Link to='/admin/account-edit'>이동</Link>
      <span>
        {guard.isLocked ? '잠김' : '편집'}-{revision}
      </span>
    </>
  );
}
it('편집 계정 복구 후 새 세션으로 다른 관리자 메뉴에 진입한다', async () => {
  startSession('A');
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/admin/club-intro']}>
        <PrivateRoute>
          <Editor />
        </PrivateRoute>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('복구');
  act(() => {
    startSession('B');
    startSession('A2');
  });
  fireEvent.click(screen.getByText('복구'));
  await screen.findByText('편집-' + sessionRevision());
  fireEvent.click(screen.getByText('이동'));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('계정 변경 후 다른 메뉴에서 뒤로 가도 잠긴 편집기를 다시 열지 않는다', async () => {
  function Back() {
    const navigate = useNavigate();
    return <button onClick={() => navigate(-1)}>뒤로</button>;
  }
  startSession('A');
  render(
    <MemoryRouter initialEntries={['/admin/club-intro/']}>
      <Back />
      <PrivateRoute>
        <Link to='/admin/account-edit'>메뉴 이동</Link>
      </PrivateRoute>
    </MemoryRouter>,
  );
  await screen.findByText('메뉴 이동');
  act(() => startSession('B'));
  fireEvent.click(screen.getByText('메뉴 이동'));
  expect(screen.getByRole('alert')).toBeInTheDocument();
  fireEvent.click(screen.getByText('뒤로'));
  expect(screen.queryByText('메뉴 이동')).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('계정이 변경됐어요');
  expect(screen.getByRole('link')).toHaveAttribute('href', '/admin/login');
});

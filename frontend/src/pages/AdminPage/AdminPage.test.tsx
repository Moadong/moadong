import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import AdminPage from './AdminPage';

jest.mock('@/components/common/Header/Header', () => () => null);
jest.mock('./components/SideBar/SideBar', () => () => null);
jest.mock(
  './components/PersonalInfoConsentModal/PersonalInfoConsentModal',
  () => () => null,
);
jest.mock('@/store/useAdminClubStore', () => ({
  useAdminClubId: () => ({ clubId: '1' }),
}));
let mockDetailError: Error | undefined;
jest.mock('@/hooks/Queries/useClub', () => ({
  useGetClubDetail: () => ({
    data: { name: '모아동' },
    error: mockDetailError,
  }),
}));
jest.mock('@/hooks/Queries/useApplication', () => ({
  useGetApplicationList: jest.fn(),
}));

it.each([
  ['/admin/account-edit', 0],
  ['/admin/club-intro', 0],
  ['/admin/club-info', 1],
] as const)('%s에서 플로팅 문의 버튼을 %i개 표시한다', (path, count) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path='/admin/*' element={<AdminPage />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(
    screen.queryAllByRole('link', {
      name: '모아동 운영진 카카오 오픈채팅 열기',
    }),
  ).toHaveLength(count);
});

it.each(['club-info', 'club-intro'])(
  '%s 재조회가 실패해도 편집 중인 화면을 유지한다',
  (path) => {
    const page = () => (
      <MemoryRouter initialEntries={['/admin/' + path]}>
        <Routes>
          <Route path='/admin' element={<AdminPage />}>
            <Route path={path} element={<input aria-label='초안' />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    const { rerender } = render(page());
    const field = screen.getByLabelText('초안');
    try {
      mockDetailError = new Error('재조회 실패');
      rerender(page());
      expect(screen.getByLabelText('초안')).toBe(field);
    } finally {
      mockDetailError = undefined;
    }
  },
);

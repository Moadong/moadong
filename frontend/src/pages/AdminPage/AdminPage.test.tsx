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
jest.mock('@/hooks/Queries/useClub', () => ({
  useGetClubDetail: () => ({ data: { name: '모아동' } }),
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

import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import Header from './Header';

// 이 모듈이 불러오는 상수 파일이 import.meta를 쓰는데 jest에서 파싱되지 않는다
jest.mock('@/apis/studentAuth', () => ({ logoutStudentOAuth: jest.fn() }));

jest.mock('@/components/common/SearchBox/SearchBox', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/components/common/Header/admin/AdminProfile', () => ({
  __esModule: true,
  default: () => null,
}));

const trackEvent = jest.fn();
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => trackEvent,
}));

const mockShouldShowInstallQr = jest.fn();
jest.mock('@/utils/installQr', () => ({
  ...jest.requireActual('@/utils/installQr'),
  shouldShowInstallQr: () => mockShouldShowInstallQr(),
}));

const renderHeader = ({ path = '/', width = 1280, canShowQr = true } = {}) => {
  window.innerWidth = width;
  mockShouldShowInstallQr.mockReturnValue(canShowQr);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Header />
    </MemoryRouter>,
  );
};

const queryDownloadButton = () =>
  screen.queryByRole('button', { name: '앱 다운로드' });

describe('Header 앱 다운로드 버튼', () => {
  const originalWidth = window.innerWidth;
  afterAll(() => {
    window.innerWidth = originalWidth;
  });

  it('PC에서 보이고, 누르면 설치 QR을 열며 이벤트를 남긴다', async () => {
    renderHeader({ width: 701 });

    fireEvent.click(screen.getByRole('button', { name: '앱 다운로드' }));

    expect(await screen.findByText(/QR코드를 스캔하면/)).toBeInTheDocument();
    expect(trackEvent).toHaveBeenCalledWith('App Download Header Clicked');
  });

  it.each([
    ['관리자 페이지', { path: '/admin/login' }],
    ['700px 이하 화면', { width: 700 }],
    ['QR을 띄우지 않는 기기(폰·태블릿·앱 웹뷰)', { canShowQr: false }],
  ])('%s에서는 숨긴다', (_, options) => {
    renderHeader(options);

    expect(queryDownloadButton()).not.toBeInTheDocument();
  });
});

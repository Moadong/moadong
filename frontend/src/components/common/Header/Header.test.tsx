import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { getAppStoreLink } from '@/utils/appStoreLink';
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
const mockIsStoreDevice = jest.fn();
jest.mock('@/utils/installQr', () => ({
  ...jest.requireActual('@/utils/installQr'),
  shouldShowInstallQr: () => mockShouldShowInstallQr(),
  isStoreDevice: () => mockIsStoreDevice(),
}));

const renderHeader = ({
  path = '/',
  width = 1280,
  canShowQr = true,
  onStoreDevice = false,
} = {}) => {
  window.innerWidth = width;
  mockShouldShowInstallQr.mockReturnValue(canShowQr);
  mockIsStoreDevice.mockReturnValue(onStoreDevice);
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
    expect(trackEvent).toHaveBeenCalledWith(
      'App Download Header Clicked',
      expect.objectContaining({ action: 'qr' }),
    );
  });

  it('폰에서는 QR 대신 스토어를 새 탭으로 연다', () => {
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    renderHeader({ width: 375, canShowQr: false, onStoreDevice: true });

    fireEvent.click(screen.getByRole('button', { name: '앱 다운로드' }));

    expect(open).toHaveBeenCalledWith(
      getAppStoreLink('header'),
      '_blank',
      'noopener,noreferrer',
    );
    expect(trackEvent).toHaveBeenCalledWith(
      'App Download Header Clicked',
      expect.objectContaining({ action: 'open' }),
    );
    expect(screen.queryByText(/QR코드를 스캔하면/)).not.toBeInTheDocument();
    open.mockRestore();
  });

  it.each([
    ['관리자 페이지', { path: '/admin/login', onStoreDevice: true }],
    ['700px 이하 PC 화면', { width: 700 }],
    ['앱 웹뷰', { canShowQr: false }],
  ])('%s에서는 숨긴다', (_, options) => {
    renderHeader(options);

    expect(queryDownloadButton()).not.toBeInTheDocument();
  });
});

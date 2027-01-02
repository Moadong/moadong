import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import Footer from '@/components/common/Footer/Footer';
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

  it('폰에서는 QR 대신 스토어로 가는 링크를 보여 준다', () => {
    renderHeader({ width: 375, canShowQr: false, onStoreDevice: true });

    const link = screen.getByRole('link', { name: '앱 다운로드' });
    expect(link).toHaveAttribute('href', getAppStoreLink('header'));
    expect(queryDownloadButton()).not.toBeInTheDocument();

    fireEvent.click(link);
    expect(trackEvent).toHaveBeenCalledWith(
      'App Download Header Clicked',
      expect.objectContaining({ action: 'open' }),
    );
  });

  it.each([
    ['관리자 페이지', { path: '/admin/login', onStoreDevice: true }],
    ['700px 이하 PC 화면', { width: 700 }],
    ['앱 웹뷰', { canShowQr: false }],
  ])('%s에서는 숨긴다', (_, options) => {
    renderHeader(options);

    expect(screen.queryByText('앱 다운로드')).not.toBeInTheDocument();
  });
});

it('다른 탭에서 학생이 로그아웃하면 헤더에 즉시 반영한다', () => {
  const key = 'studentLoginAccessToken';
  localStorage.setItem(key, 'student');
  renderHeader();
  expect(screen.getByRole('link', { name: '메뉴' })).toHaveAttribute(
    'href',
    '/menu',
  );
  expect(screen.queryByText('내 계정')).not.toBeInTheDocument();
  localStorage.removeItem(key);
  fireEvent(window, new StorageEvent('storage', { key, oldValue: 'student' }));
  expect(screen.queryByRole('link', { name: '메뉴' })).not.toBeInTheDocument();
});

it('푸터에 개인정보 처리방침과 서비스명을 표시하고 탈퇴 링크는 두지 않는다', () => {
  render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole('link', { name: '개인정보 처리방침' }),
  ).toHaveAttribute('href', '/privacy-policy');
  expect(
    screen.queryByRole('link', { name: '회원 탈퇴' }),
  ).not.toBeInTheDocument();
  expect(screen.getByText(/Copyright © moadong\./)).toBeInTheDocument();
});

it.each([
  [390, 'Mobile Safari'],
  [390, 'MoadongApp/1.8.0 MoadongSession/1 MoadongWithdrawal/1'],
  [1024, 'MoadongApp/1.8.0 MoadongSession/1 MoadongWithdrawal/1'],
] as const)(
  '하단 메뉴가 있으면 헤더에 계정 버튼을 두지 않는다 (%i, %s)',
  (width, agent) => {
    const ua = jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agent);
    localStorage.setItem('studentLoginAccessToken', 'student');
    window.ReactNativeWebView = { postMessage: jest.fn() };
    try {
      renderHeader({ width, canShowQr: false });
      expect(screen.queryByText('내 계정')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: '메뉴' }),
      ).not.toBeInTheDocument();
    } finally {
      localStorage.removeItem('studentLoginAccessToken');
      delete window.ReactNativeWebView;
      ua.mockRestore();
    }
  },
);

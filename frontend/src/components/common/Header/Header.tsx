import { useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { canWithdrawInApp, inStudentApp } from '@/apis/auth/appSession';
import {
  studentLoginToken,
  subscribeStudentSession,
} from '@/apis/auth/studentSession';
import { logoutStudentOAuth } from '@/apis/studentAuth';
import MobileMainIcon from '@/assets/images/logos/moadong_mobile_logo.svg';
import DesktopMainIcon from '@/assets/images/moadong_name_logo.svg';
import AdminProfile from '@/components/common/Header/admin/AdminProfile';
import InstallQrPopover from '@/components/common/InstallQrPopover/InstallQrPopover';
import SearchBox from '@/components/common/SearchBox/SearchBox';
import Toast from '@/components/common/Toast/Toast';
import { USER_EVENT } from '@/constants/eventName';
import useHeaderNavigation from '@/hooks/Header/useHeaderNavigation';
import useHeaderVisibility from '@/hooks/Header/useHeaderVisibility';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useScrollDetection } from '@/hooks/Scroll/useScrollDetection';
import useDevice from '@/hooks/useDevice';
import { DeviceType } from '@/types/device';
import { detectPlatform, getAppStoreLink } from '@/utils/appStoreLink';
import { isStoreDevice, shouldShowInstallQr } from '@/utils/installQr';
import * as Styled from './Header.styles';
import StudentAccountMenu from './StudentAccountMenu';

interface HeaderProps {
  showOn?: DeviceType[];
  hideOn?: DeviceType[];
}

const Header = ({ showOn, hideOn }: HeaderProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const trackEvent = useMixpanelTrack();
  const { isMobile, isTablet } = useDevice();
  const isScrolled = useScrollDetection();
  const isVisible = useHeaderVisibility(showOn, hideOn);
  const {
    handleHomeClick,
    handleIntroduceClick,
    handleClubUnionClick,
    handlePromotionClick,
  } = useHeaderNavigation();

  const isStudentLoggedIn = useSyncExternalStore(
    subscribeStudentSession,
    () => !!studentLoginToken(),
  );
  // 로그인 필수 앱에서는 첫 화면보다 토큰 주입이 늦을 수 있다.
  const showStudentAccount =
    isStudentLoggedIn || (inStudentApp() && canWithdrawInApp());
  const [logoutMessage, setLogoutMessage] = useState('');

  const isAdminPage = location.pathname.startsWith('/admin');
  const isAdminLoginPage = location.pathname.startsWith('/admin/login');
  const shouldShowHeaderControls = !isAdminPage;

  const showInstallQr =
    shouldShowHeaderControls && !isMobile && !isTablet && shouldShowInstallQr();

  const showStoreButton = shouldShowHeaderControls && isStoreDevice();

  const trackAppDownload = (action: 'qr' | 'open') =>
    trackEvent(USER_EVENT.APP_DOWNLOAD_HEADER_CLICKED, {
      action,
      platform: detectPlatform(),
    });

  const navLinks = [
    { label: '서비스 소개', handler: handleIntroduceClick, path: '/introduce' },
    {
      label: '홍보•이벤트',
      handler: handlePromotionClick,
      path: '/promotions',
    },
    {
      label: '총동아리연합회',
      handler: handleClubUnionClick,
      path: '/club-union',
    },
  ];

  const handleLogoutClick = async () => {
    try {
      await logoutStudentOAuth();
      setLogoutMessage('로그아웃되었습니다.');
    } catch {
      setLogoutMessage(
        '이 브라우저에서 로그아웃했어요. 서버 로그아웃은 확인하지 못했어요.',
      );
    }
    navigate('/', { replace: true });
  };

  if (!isVisible) {
    return null;
  }

  return (
    <>
      <Styled.Header $isScrolled={isScrolled}>
        <Styled.Container>
          <Styled.LeftSection>
            <Styled.LogoButton
              onClick={handleHomeClick}
              aria-label='홈으로 이동'
            >
              <img
                className='desktop-logo'
                src={DesktopMainIcon}
                alt='모아동 로고'
              />
              <img
                className='mobile-logo'
                src={MobileMainIcon}
                alt='모아동 로고'
              />
            </Styled.LogoButton>
            {!isAdminPage && (
              <Styled.Nav>
                {navLinks.map((link) => (
                  <Styled.NavLink
                    key={link.label}
                    $isActive={location.pathname === link.path}
                    onClick={link.handler}
                  >
                    {link.label}
                  </Styled.NavLink>
                ))}
              </Styled.Nav>
            )}
          </Styled.LeftSection>

          {shouldShowHeaderControls && (
            <Styled.SearchArea>
              <SearchBox />
            </Styled.SearchArea>
          )}
          {showInstallQr && (
            <InstallQrPopover
              align='right'
              onOpen={() => trackAppDownload('qr')}
              renderTrigger={(triggerProps) => (
                <Styled.AppDownloadButton type='button' {...triggerProps}>
                  앱 다운로드
                </Styled.AppDownloadButton>
              )}
            />
          )}
          {showStoreButton && (
            <Styled.AppDownloadButton
              as='a'
              href={getAppStoreLink('header')}
              target='_blank'
              rel='noopener noreferrer'
              onClick={() => trackAppDownload('open')}
            >
              앱 다운로드
            </Styled.AppDownloadButton>
          )}
          {shouldShowHeaderControls && showStudentAccount && (
            <StudentAccountMenu onLogout={handleLogoutClick} />
          )}
          {isAdminPage && !isAdminLoginPage && <AdminProfile />}
        </Styled.Container>
      </Styled.Header>
      <Toast
        isOpen={!!logoutMessage}
        onClose={() => setLogoutMessage('')}
        message={logoutMessage}
      />
    </>
  );
};

export default Header;

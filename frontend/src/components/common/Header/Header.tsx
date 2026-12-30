import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { logoutStudentOAuth } from '@/apis/studentAuth';
import MobileMainIcon from '@/assets/images/logos/moadong_mobile_logo.svg';
import DesktopMainIcon from '@/assets/images/moadong_name_logo.svg';
import AdminProfile from '@/components/common/Header/admin/AdminProfile';
import InstallQrPopover from '@/components/common/InstallQrPopover/InstallQrPopover';
import SearchBox from '@/components/common/SearchBox/SearchBox';
import Toast from '@/components/common/Toast/Toast';
import { USER_EVENT } from '@/constants/eventName';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import useHeaderNavigation from '@/hooks/Header/useHeaderNavigation';
import useHeaderVisibility from '@/hooks/Header/useHeaderVisibility';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useScrollDetection } from '@/hooks/Scroll/useScrollDetection';
import useDevice from '@/hooks/useDevice';
import { DeviceType } from '@/types/device';
import { detectPlatform, getAppStoreLink } from '@/utils/appStoreLink';
import { isStoreDevice, shouldShowInstallQr } from '@/utils/installQr';
import * as Styled from './Header.styles';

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

  const [isStudentLoggedIn, setIsStudentLoggedIn] = useState(
    () => !!localStorage.getItem(STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN),
  );
  const [showLogoutToast, setShowLogoutToast] = useState(false);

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

  const handleStoreClick = () => {
    // 스토어를 연 뒤에 보내면 탭 전환으로 유실될 수 있어 먼저 발송한다
    trackAppDownload('open');
    window.open(getAppStoreLink('header'), '_blank', 'noopener,noreferrer');
  };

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
    } catch {
      // BE 실패해도 로컬 토큰 제거
    } finally {
      localStorage.removeItem(STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN);
      setIsStudentLoggedIn(false);
      setShowLogoutToast(true);
      navigate('/', { replace: true });
    }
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
            <Styled.AppDownloadButton type='button' onClick={handleStoreClick}>
              앱 다운로드
            </Styled.AppDownloadButton>
          )}
          {/* TODO: 소셜 로그인 미완성 — 배포 준비 전까지 로그인 버튼 숨김 */}
          {shouldShowHeaderControls && isStudentLoggedIn && (
            <Styled.AuthButton onClick={handleLogoutClick}>
              로그아웃
            </Styled.AuthButton>
          )}
          {isAdminPage && !isAdminLoginPage && <AdminProfile />}
        </Styled.Container>
      </Styled.Header>
      <Toast
        isOpen={showLogoutToast}
        onClose={() => setShowLogoutToast(false)}
        message='로그아웃되었습니다.'
      />
    </>
  );
};

export default Header;

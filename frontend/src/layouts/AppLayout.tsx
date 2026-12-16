import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import BottomNavigation from '@/components/common/BottomNavigation/BottomNavigation';
import usePromotionNotification from '@/hooks/Queries/usePromotionNotification';
import useDevice from '@/hooks/useDevice';
import isInAppWebView from '@/utils/isInAppWebView';
import * as Styled from './AppLayout.styles';

/** 하단바가 실제로 보일 때만 홍보 알림 쿼리를 돌린다 */
const BottomNavigationWithNotification = () => {
  const promotionNotification = usePromotionNotification();

  return <BottomNavigation promotionNotification={promotionNotification} />;
};

const AppLayout = () => {
  const { isMobile } = useDevice();
  // 앱 웹뷰는 화면 폭과 무관하게 항상, 웹은 모바일에서만 하단바를 쓴다
  const showBottomNav = isInAppWebView() || isMobile;

  return (
    <>
      <Styled.Content $hasBottomNav={showBottomNav}>
        {/* 페이지 청크를 기다리는 동안 본문만 비우고 바텀네비는 남긴다.
            여기서 받지 않으면 AppRoutes의 최상위 Suspense까지 올라가 바텀네비도 같이 사라진다 */}
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </Styled.Content>
      {showBottomNav && <BottomNavigationWithNotification />}
    </>
  );
};

export default AppLayout;

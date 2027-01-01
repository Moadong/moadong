import { lazy, ReactNode, Suspense } from 'react';
import { useLocation } from 'react-router-dom';

const OpenAppPage = lazy(() => import('@/pages/OpenAppPage/OpenAppPage'));

const publicPaths = new Set([
  '/',
  '/clubs',
  '/callback/google',
  '/login/app',
  '/login/callback',
  '/privacy-policy',
  '/account/delete',
]);

interface Props {
  enabled: boolean;
  webview: boolean;
  children: ReactNode;
}

// 상세 데이터를 요청하는 공통 UI도 함께 제외한다. 실제 API 권한은 서버에서 확인한다.
export default function StudentWebGate({ enabled, webview, children }: Props) {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, '') || '/';
  if (
    !enabled ||
    webview ||
    publicPaths.has(path) ||
    path === '/admin' ||
    path.startsWith('/admin/')
  ) {
    return children;
  }
  return (
    <Suspense fallback={null}>
      <OpenAppPage />
    </Suspense>
  );
}

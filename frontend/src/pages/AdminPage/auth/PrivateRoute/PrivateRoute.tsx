import { useState, useSyncExternalStore } from 'react';
import { matchPath, Navigate, useLocation } from 'react-router-dom';
import { sessionRevision, subscribeSession } from '@/apis/auth/adminSession';
import RotationNotice from '@/components/common/RotationNotice/RotationNotice';
import Spinner from '@/components/common/Spinner/Spinner';
import { CLUB_INTRO_TAB_PATH } from '@/constants/adminTabs';
import {
  AdminSessionContext,
  ResumeSessionContext,
} from '@/hooks/useAdminSession';
import useAuth from '@/hooks/useAuth';
import SessionChangedNotice from '@/pages/AdminPage/components/SessionChangedNotice/SessionChangedNotice';

const draftPaths = [
  '/admin/club-info',
  CLUB_INTRO_TAB_PATH,
  '/admin/recruit-edit',
];

function useLockedDraftPath(pathname: string, changed: boolean) {
  const [draftPath, setDraftPath] = useState<string | null>(null);
  // 잠긴 화면을 떠난 뒤 뒤로 가더라도 이전 편집기를 새로 열지 않는다.
  const matched = draftPaths.find((path) => matchPath(path, pathname)) ?? null;
  const activeDraft = !changed || draftPath === matched ? matched : null;
  if (draftPath !== activeDraft) setDraftPath(activeDraft);

  return activeDraft;
}

const PrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const { isLoading, isAuthenticated, authenticatedRevision, resumeSession } =
    useAuth();
  const current = useSyncExternalStore(subscribeSession, sessionRevision);
  const { pathname } = useLocation();
  const changed = authenticatedRevision !== current;
  const activeDraft = useLockedDraftPath(pathname, changed);

  if (isLoading) return <Spinner />;
  if (!isAuthenticated) return <Navigate to='/admin/login' replace />;

  // 이미 편집 중인 세 화면은 자체 저장 잠금과 계정 재확인으로 초안을 보존한다.
  if (changed && !activeDraft) return <SessionChangedNotice />;
  return (
    <AdminSessionContext.Provider value={authenticatedRevision}>
      <ResumeSessionContext.Provider value={resumeSession}>
        {children}
        <RotationNotice />
      </ResumeSessionContext.Provider>
    </AdminSessionContext.Provider>
  );
};

export default PrivateRoute;

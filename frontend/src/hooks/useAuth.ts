import { useEffect, useState } from 'react';
import { getClubIdByToken } from '@/apis/auth';
import {
  AuthCheckUnavailable,
  confirmOwner,
  sessionRevision,
} from '@/apis/auth/adminSession';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { NetworkError } from '@/errors';
import { useAdminClubStore } from '@/store/useAdminClubStore';

const useAuth = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [authenticatedRevision, setAuthenticatedRevision] = useState<
    number | null
  >(null);
  const setClubId = useAdminClubStore((state) => state.setClubId);

  useEffect(() => {
    let active = true;
    const checkAuth = async (retry = true) => {
      const revision = sessionRevision();
      try {
        const clubId = await getClubIdByToken();
        if (!active) return;
        confirmOwner(revision, clubId);
        setClubId(clubId);
        setAuthenticatedRevision(revision);
      } catch (error) {
        if (!active) return;
        if (
          revision !== sessionRevision() &&
          localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)
        ) {
          // 이전 세션의 응답으로 새 로그인 상태를 지우지 않는다.
          if (retry) void checkAuth(false);
          else {
            setAuthenticatedRevision(null);
            setIsLoading(false);
          }
          return;
        }
        // 일시적인 확인 실패는 기존 동아리 정보를 보존하되 인증된 상태로 열지 않는다.
        if (
          !(
            error instanceof NetworkError ||
            error instanceof AuthCheckUnavailable
          )
        )
          setClubId(null);
        setAuthenticatedRevision(null);
      }
      setIsLoading(false);
    };

    void checkAuth();
    return () => {
      active = false;
    };
  }, [setClubId]);

  return {
    isLoading,
    isAuthenticated: authenticatedRevision !== null,
    authenticatedRevision,
    resumeSession: setAuthenticatedRevision,
  };
};

export default useAuth;

import { useEffect, useState } from 'react';
import { getClubIdByToken } from '@/apis/auth';
import { confirmOwner, sessionRevision } from '@/apis/auth/adminSession';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { NetworkError } from '@/errors';
import { useAdminClubStore } from '@/store/useAdminClubStore';

const useAuth = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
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
        setIsAuthenticated(true);
      } catch (error) {
        if (!active) return;
        if (
          revision !== sessionRevision() &&
          localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)
        ) {
          // 이전 세션의 응답으로 새 로그인 상태를 지우지 않는다.
          if (retry) void checkAuth(false);
          else {
            setIsAuthenticated(false);
            setIsLoading(false);
          }
          return;
        }
        // 인증이 무효면 지운다. 남겨 두면 이전 동아리 clubId가 계속 남는다.
        // 네트워크 오류는 인증 실패가 아니라서 지우지 않는다. 지우면 persist된 값이 사라져 다시 연결돼도 복원되지 않는다.
        if (!(error instanceof NetworkError)) setClubId(null);
        setIsAuthenticated(false);
      }
      setIsLoading(false);
    };

    void checkAuth();
    return () => {
      active = false;
    };
  }, [setClubId]);

  return { isLoading, isAuthenticated };
};

export default useAuth;

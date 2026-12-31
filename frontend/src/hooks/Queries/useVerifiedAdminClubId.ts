import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getClubIdByToken } from '@/apis/auth';
import {
  confirmOwner,
  sessionRevision,
  subscribeSession,
} from '@/apis/auth/adminSession';
import { queryKeys } from '@/constants/queryKeys';
import { STORAGE_KEYS } from '@/constants/storageKeys';

/**
 * 저장된 관리자 clubId를 토큰으로 다시 확인한다.
 * 저장값만 믿으면 토큰이 만료됐거나 다른 계정 토큰으로 바뀌어도 이전 동아리의 관리자 UI가 공개 화면에 남는다.
 * 저장값이 없으면(일반 방문자) 요청하지 않는다.
 */
export const useVerifiedAdminClubId = (storedClubId: string | null) => {
  const revision = useSyncExternalStore(subscribeSession, sessionRevision);
  return useQuery({
    queryKey: queryKeys.auth.adminClubId(storedClubId ?? '', revision),
    queryFn: async () => {
      const actual = await getClubIdByToken();
      // 공개 상세로 직접 진입해도 검증된 소유자를 기준으로 탭 간 갱신을 구분한다.
      confirmOwner(revision, actual);
      return actual;
    },
    enabled:
      storedClubId !== null &&
      !!localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
};

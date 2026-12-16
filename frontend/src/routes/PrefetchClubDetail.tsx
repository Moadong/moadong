import { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { clubQueries } from '@/hooks/Queries/useClub';

/**
 * 상세 페이지는 지연 로딩이라, 페이지 청크를 받은 뒤에야 상세 요청을 시작하면
 * 청크 → 요청이 한 줄로 늘어선다. 라우트가 정해진 시점에 요청을 먼저 출발시켜
 * 청크 다운로드와 겹치게 한다. 키·요청 함수는 페이지의 useGetClubDetail과 같은
 * clubQueries.detail을 써서 페이지가 이 요청 결과를 그대로 이어받는다.
 *
 * usePrefetchQuery는 쓰지 않는다. FloatingButtonGroup이 같은 키로 useGetClubDetail을
 * 먼저 부르는데, 쿼리 캐시 복원 중이라 요청 없이 쿼리만 만들어 두고, usePrefetchQuery는
 * 쿼리가 이미 있으면 건너뛰기 때문이다. prefetchQuery는 진행 중인 요청이나 신선한
 * 데이터가 있으면 새로 요청하지 않는다. 페이지가 Suspense로 커밋되기 전이라 이펙트가
 * 아니라 렌더에서 부른다.
 */
const PrefetchClubDetail = ({ children }: { children: ReactNode }) => {
  const { clubId, clubName } = useParams<{
    clubId: string;
    clubName: string;
  }>();
  const queryClient = useQueryClient();
  void queryClient.prefetchQuery(
    clubQueries.detail((clubName ?? clubId) || ''),
  );

  return children;
};

export default PrefetchClubDetail;

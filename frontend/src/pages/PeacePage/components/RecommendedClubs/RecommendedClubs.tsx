import useRecommendedClubs from '@/hooks/Queries/useRecommendedClubs';
import { Club } from '@/types/club';
import * as Styled from './RecommendedClubs.styles';

const MAX_CLUBS = 3;

interface RecommendedClubsProps {
  /** CategoryButtonList와 같은 한글 분과 라벨 */
  category: string;
  /** 태그 테두리 색. 유형의 분과 색(secondary[n].main) */
  accent: string;
  /** 클릭 트래킹용. 이동은 링크가 한다 */
  onClubClick: (club: Club) => void;
}

/**
 * 유형의 분과에 속한 동아리를 모아동 API로 받아 이름 태그 3개로 보여준다.
 * "부경대 학생이라면?"을 열 때만 마운트되므로 퀴즈 구간은 네트워크를 쓰지 않는다.
 */
const RecommendedClubs = ({
  category,
  accent,
  onClubClick,
}: RecommendedClubsProps) => {
  const { clubs, isPending, isError } = useRecommendedClubs(category);
  if (isPending) return <Styled.Notice>동아리를 찾는 중이에요</Styled.Notice>;
  if (isError || !clubs.length) return null;

  return (
    <Styled.TagList>
      {clubs.slice(0, MAX_CLUBS).map((club) => (
        <Styled.Tag
          key={club.id}
          to={`/clubDetail/@${encodeURIComponent(club.name)}`}
          $accent={accent}
          onClick={() => onClubClick(club)}
        >
          {club.name}
        </Styled.Tag>
      ))}
    </Styled.TagList>
  );
};

export default RecommendedClubs;

import { useGetCardList } from '@/hooks/Queries/useClub';
import { Club, RecruitmentStatus } from '@/types/club';

/** 모집중·상시모집을 앞에 세운다. 나머지는 서버 순서 유지 */
export const RECRUITING: RecruitmentStatus[] = ['OPEN', 'ALWAYS'];
// 같은 모집 우선순위 안에서만 시작점을 바꾼다. 평화축제는 서버 순서를 유지한다.
const rotate = (group: Club[], start: number) => {
  const offset = Math.floor(group.length * start);
  return [...group.slice(offset), ...group.slice(0, offset)];
};

const useRecommendedClubs = (category: string, start = 0) => {
  const { data, isPending, isError, refetch } = useGetCardList({
    keyword: '',
    recruitmentStatus: 'all',
    category,
    division: 'all',
  });
  const source = data?.clubs ?? [];
  const open: Club[] = [];
  const other: Club[] = [];
  for (const club of source) {
    if (RECRUITING.includes(club.recruitmentStatus)) open.push(club);
    else other.push(club);
  }
  const clubs = [...rotate(open, start), ...rotate(other, start)];
  return { clubs, isPending, isError, refetch };
};

export default useRecommendedClubs;

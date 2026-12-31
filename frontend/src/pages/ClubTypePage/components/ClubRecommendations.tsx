import { useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import defaultLogo from '@/assets/images/logos/default_profile_image.svg';
import useRecommendedClubs, {
  RECRUITING,
} from '@/hooks/Queries/useRecommendedClubs';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useSearchStore } from '@/store/useSearchStore';
import { Club } from '@/types/club';
import cdnImage from '@/utils/cdnImage';
import { ClubTypeId } from '../data/clubTypeData';
import * as Styled from './ClubRecommendations.styles';

const PAGE_SIZE = 3;
/** 추천에 섞을 상위 분과 수 */
const TOP_CATEGORY_COUNT = 3;
// 주소로 바로 들어온 경우에도 상세에서 돌아오면 같은 순서로 보인다.
const initialStart = Math.random();

const resetMainFilters = () => {
  useSearchStore.getState().resetSearch();
  useCategoryStore.getState().setSelectedCategory('all');
};

const isRecruiting = (club: Club) =>
  RECRUITING.includes(club.recruitmentStatus);

// 상위 세 분과에서 한 곳씩 뽑고, 그 안에서는 지금 지원할 수 있는 동아리를 위에 둔다.
const interleaveClubs = (clubs: Club[], ranking: ClubTypeId[]) => {
  const groups = ranking
    .map((category) => clubs.filter((club) => club.category === category))
    .filter((group) => group.length > 0)
    .slice(0, TOP_CATEGORY_COUNT);
  const ordered: Club[] = [];
  const rounds = Math.max(0, ...groups.map((group) => group.length));
  for (let i = 0; i < rounds; i++) {
    const round = groups.flatMap((group) => group[i] ?? []);
    ordered.push(
      ...round.filter(isRecruiting),
      ...round.filter((club) => !isRecruiting(club)),
    );
  }
  return ordered;
};

interface Props {
  categories: ClubTypeId[];
  onClubClick: (club: Club, position: number) => void;
  onExpand: (
    action: 'more' | 'all',
    visibleCount: number,
    totalCount: number,
  ) => void;
}

const ClubRecommendations = ({ categories, onClubClick, onExpand }: Props) => {
  const focusIndex = useRef<number | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const start = location.state?.recommendationStart ?? initialStart;
  const limit = location.state?.recommendationLimit ?? PAGE_SIZE;
  const singleCategory = categories.length === 1;
  const {
    clubs: source,
    isPending,
    isError,
    refetch,
  } = useRecommendedClubs(singleCategory ? categories[0] : 'all', start);
  const clubs = singleCategory ? source : interleaveClubs(source, categories);
  const visible = clubs.slice(0, limit);
  const remaining = clubs.length - visible.length;

  // 더 보기는 방문 기록을 늘리지 않고 현재 결과에만 펼친 개수를 남긴다.
  const expand = (action: 'more' | 'all') => {
    const next =
      action === 'all'
        ? clubs.length
        : Math.min(limit + PAGE_SIZE, clubs.length);
    focusIndex.current = visible.length;
    onExpand(action, next, clubs.length);
    navigate(location, {
      replace: true,
      state: {
        ...location.state,
        recommendationStart: start,
        recommendationLimit: next,
      },
    });
  };

  if (isPending)
    return <Styled.Notice role='status'>동아리를 찾는 중이에요.</Styled.Notice>;
  const errorNotice = isError && (
    <Styled.ErrorNotice role='status'>
      <span>
        {clubs.length
          ? '이전에 불러온 추천이에요.'
          : '추천 동아리를 불러오지 못했어요.'}
      </span>
      <Styled.Retry type='button' onClick={() => refetch()}>
        다시 시도
      </Styled.Retry>
    </Styled.ErrorNotice>
  );
  if (!clubs.length)
    return (
      errorNotice || (
        <>
          <Styled.Notice>아직 추천할 동아리가 없어요.</Styled.Notice>
          <Styled.All as={Link} to='/' onClick={resetMainFilters}>
            전체 동아리 둘러보기
          </Styled.All>
        </>
      )
    );

  return (
    <>
      {errorNotice}
      <Styled.List>
        {visible.map((club, index) => (
          <li key={club.id}>
            <Styled.Card
              to={`/clubDetail/@${encodeURIComponent(club.name)}`}
              ref={(link) => {
                if (link && focusIndex.current === index) {
                  focusIndex.current = null;
                  link.focus();
                }
              }}
              onClick={() => onClubClick(club, index + 1)}
            >
              <Styled.Logo
                src={cdnImage(club.logo || defaultLogo, 'logo')}
                alt=''
                onError={({ currentTarget }) => {
                  const src = currentTarget.getAttribute('src');
                  if (src !== defaultLogo)
                    currentTarget.src =
                      club.logo && src !== club.logo ? club.logo : defaultLogo;
                }}
              />
              <Styled.Info>
                <Styled.Meta>
                  {club.category && <span>{club.category} ·</span>}
                  <Styled.Status state={club.recruitmentStatus} />
                </Styled.Meta>
                <Styled.Name>{club.name}</Styled.Name>
                <Styled.Intro>
                  {club.introduction?.trim() || '동아리 자세히 보기'}
                </Styled.Intro>
              </Styled.Info>
              <Styled.Go>보러 가기</Styled.Go>
            </Styled.Card>
          </li>
        ))}
      </Styled.List>
      {visible.some((club) => club.recruitmentStatus === 'CLOSED') && (
        <Styled.Notice>
          모집이 끝난 동아리는 모아동 앱의 동아리 상세 화면에서 알림 설정을 할
          수 있어요.
        </Styled.Notice>
      )}
      {remaining > 0 && (
        <Styled.More>
          <Styled.Retry type='button' onClick={() => expand('more')}>
            다른 동아리 {Math.min(remaining, PAGE_SIZE)}곳 더 보기
          </Styled.Retry>
          {remaining > PAGE_SIZE && (
            <Styled.All type='button' onClick={() => expand('all')}>
              {singleCategory ? categories[0] : '추천'} 동아리 전체 보기 (
              {clubs.length})
            </Styled.All>
          )}
        </Styled.More>
      )}
    </>
  );
};

export default ClubRecommendations;

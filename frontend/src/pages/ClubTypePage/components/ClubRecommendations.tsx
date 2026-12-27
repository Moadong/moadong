import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChevronRight from '@/assets/images/icons/chevron_right_small.svg?react';
import defaultLogo from '@/assets/images/logos/default_profile_image.svg';
import ClubStateBox from '@/components/ClubStateBox/ClubStateBox';
import useRecommendedClubs from '@/hooks/Queries/useRecommendedClubs';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useSearchStore } from '@/store/useSearchStore';
import { Club } from '@/types/club';
import cdnImage from '@/utils/cdnImage';
import { ClubTypeId } from '../data/clubTypeData';
import * as Styled from './ClubRecommendations.styles';

const PAGE_SIZE = 3;
// 주소로 바로 들어온 경우에도 상세에서 돌아오면 같은 순서로 보인다.
const initialStart = Math.random();

interface Props {
  category: ClubTypeId;
  onClubClick: (club: Club, position: number) => void;
  onExpand: (
    action: 'more' | 'all',
    visibleCount: number,
    totalCount: number,
  ) => void;
}

const ClubRecommendations = ({ category, onClubClick, onExpand }: Props) => {
  const focusIndex = useRef<number | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const start = location.state?.recommendationStart ?? initialStart;
  const limit = location.state?.recommendationLimit ?? PAGE_SIZE;
  const { clubs, isPending, isError, refetch } = useRecommendedClubs(
    category,
    start,
  );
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
          <Styled.All
            type='button'
            onClick={() => {
              useSearchStore.getState().resetSearch();
              useCategoryStore.getState().setSelectedCategory('all');
              navigate('/');
            }}
          >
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
                <Styled.Heading>
                  <Styled.Name>{club.name}</Styled.Name>
                  <ClubStateBox state={club.recruitmentStatus} />
                </Styled.Heading>
                <Styled.Intro>
                  {club.introduction?.trim() || '동아리 자세히 보기'}
                </Styled.Intro>
              </Styled.Info>
              <ChevronRight aria-hidden width={9} height={16} />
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
              {category} 동아리 전체 보기 ({clubs.length})
            </Styled.All>
          )}
        </Styled.More>
      )}
    </>
  );
};

export default ClubRecommendations;

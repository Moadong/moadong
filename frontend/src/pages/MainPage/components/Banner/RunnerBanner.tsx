import { useEffect, useRef, useState } from 'react';
import { USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useRunnerLeaderboard } from '@/hooks/Queries/useRunnerLeaderboard';
import useNavigator from '@/hooks/useNavigator';
import { useRunnerDayRollover } from '@/hooks/useRunnerDayRollover';
import { useRunnerRankingRefresh } from '@/hooks/useRunnerRankingRefresh';
import { runnerWeekStart } from '@/utils/runnerTime';
import './winnerBannerElement';
import * as Styled from './RunnerBanner.styles';

interface WinnerBannerElement extends HTMLElement {
  winners: { nickname: string; score: number }[] | null;
  replay(): void;
}

interface RunnerBannerProps {
  onImageLoad?: () => void;
}

const RunnerBanner = ({ onImageLoad }: RunnerBannerProps) => {
  const handleLink = useNavigator();
  const trackEvent = useMixpanelTrack();
  const [week, setWeek] = useState(() => runnerWeekStart());
  const syncWeek = () => setWeek(runnerWeekStart());
  useRunnerDayRollover(syncWeek);
  const {
    data: leaderboard,
    isError,
    refetch,
    isFetching,
    isPaused,
  } = useRunnerLeaderboard(week);
  useRunnerRankingRefresh(week, refetch);
  const containerRef = useRef<HTMLDivElement>(null);

  // 같은 주의 순위는 재조회 실패 시에도 유지한다. 빈 캐시는 조회 성공 후에만 표시한다.
  const hasRanking = !!leaderboard?.length;
  const unavailable = !hasRanking && isError;
  const confirmedEmpty =
    leaderboard?.length === 0 && !isFetching && !isPaused && !isError;
  const winnersData =
    hasRanking || confirmedEmpty
      ? (leaderboard
          ?.filter((entry) => entry.rank <= 3)
          .sort((a, b) => a.rank - b.rank)
          .map(({ nickname, score }) => ({ nickname, score })) ?? null)
      : null;

  const champion = winnersData?.[0] ?? null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const el = document.createElement('winner-banner') as WinnerBannerElement;
    if (winnersData !== null) el.winners = winnersData;
    else el.dataset.state = unavailable ? 'unavailable' : 'loading';
    container.appendChild(el);
    if (winnersData !== null || unavailable) onImageLoad?.();
    return () => el.remove();
  }, [winnersData, unavailable, onImageLoad]);

  const handleClick = () => {
    trackEvent(USER_EVENT.RUNNER_BANNER_CLICKED, {
      champion_nickname: champion?.nickname ?? null,
      champion_score: champion?.score ?? null,
    });
    handleLink('/runner');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  };

  return (
    <Styled.Container
      ref={containerRef}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role='link'
      tabIndex={0}
      aria-label='러너 게임 하러 가기'
    />
  );
};

export default RunnerBanner;

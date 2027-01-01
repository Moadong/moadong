import { useCallback, useEffect, useRef, useState } from 'react';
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
  const syncWeek = useCallback(() => setWeek(runnerWeekStart()), []);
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

  // 같은 주의 순위는 재조회 중에도 유지하되 빈 캐시로 1등을 안내하지 않는다.
  const loading = !leaderboard?.length && (isFetching || isPaused);
  const winnersData =
    leaderboard && !loading && !isError
      ? leaderboard
          .filter((entry) => entry.rank <= 3)
          .sort((a, b) => a.rank - b.rank)
          .map(({ nickname, score }) => ({ nickname, score }))
      : null;

  const champion = winnersData?.[0] ?? null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const el = document.createElement('winner-banner') as WinnerBannerElement;
    if (winnersData !== null) el.winners = winnersData;
    else el.dataset.state = isError ? 'unavailable' : 'loading';
    container.appendChild(el);
    if (winnersData !== null || isError) onImageLoad?.();
    return () => el.remove();
  }, [winnersData, isError, onImageLoad]);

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

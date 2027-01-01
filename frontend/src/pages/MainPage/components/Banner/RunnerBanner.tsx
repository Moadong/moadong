import { useEffect, useRef } from 'react';
import { USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useRunnerLeaderboard } from '@/hooks/Queries/useRunnerLeaderboard';
import useNavigator from '@/hooks/useNavigator';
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
  const week = runnerWeekStart();
  const { data: leaderboard, isError } = useRunnerLeaderboard(week);
  const containerRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<WinnerBannerElement | null>(null);

  const winnersData = leaderboard
    ? leaderboard
        .filter((entry) => entry.rank <= 3)
        .sort((a, b) => a.rank - b.rank)
        .map(({ nickname, score }) => ({ nickname, score }))
    : null;

  const champion = winnersData?.[0] ?? null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!bannerRef.current) {
      const el = document.createElement('winner-banner') as WinnerBannerElement;
      container.appendChild(el);
      bannerRef.current = el;
    }

    const el = bannerRef.current;
    if (winnersData !== null) {
      el.winners = winnersData;
      onImageLoad?.();
    }

    return () => {
      el.remove();
      bannerRef.current = null;
    };
  }, [winnersData, onImageLoad]);

  useEffect(() => {
    if (isError) {
      onImageLoad?.();
    }
  }, [isError, onImageLoad]);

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

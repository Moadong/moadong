import { useCallback, useEffect, useMemo, useRef } from 'react';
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
  const { data: leaderboard } = useRunnerLeaderboard(week);
  const containerRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<WinnerBannerElement | null>(null);

  const winnersData = useMemo(() => {
    if (!leaderboard) return null;
    if (!leaderboard.length) return [];
    return leaderboard
      .filter((entry) => entry.rank <= 3)
      .sort((a, b) => a.rank - b.rank)
      .map(({ nickname, score }) => ({ nickname, score }));
  }, [leaderboard]);

  const champion = winnersData?.[0] ?? null;

  const ensureBanner = useCallback(() => {
    if (!containerRef.current) return null;
    if (!bannerRef.current) {
      const el = document.createElement(
        'winner-banner',
      ) as WinnerBannerElement;
      containerRef.current.appendChild(el);
      bannerRef.current = el;
    }
    return bannerRef.current;
  }, []);

  useEffect(() => {
    const el = ensureBanner();
    if (el && winnersData !== null) {
      el.winners = winnersData;
      onImageLoad?.();
    }
  }, [winnersData, onImageLoad, ensureBanner]);

  useEffect(() => {
    return () => {
      bannerRef.current = null;
    };
  }, []);

  const handleClick = () => {
    trackEvent(USER_EVENT.RUNNER_BANNER_CLICKED, {
      champion_nickname: champion?.nickname ?? null,
      champion_score: champion?.score ?? null,
    });
    handleLink('/runner');
  };

  return <Styled.Container ref={containerRef} onClick={handleClick} />;
};

export default RunnerBanner;

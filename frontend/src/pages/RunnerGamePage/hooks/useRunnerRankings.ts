import { useEffect, useRef } from 'react';
import {
  useRunnerLastWeekChampions,
  useRunnerLeaderboard,
} from '@/hooks/Queries/useRunnerLeaderboard';
import { runnerWeekStart } from '@/utils/runnerTime';
import { subscribeRunnerResume } from '../utils/subscribeRunnerResume';

const RESUME_INTERVAL_MS = 500;

export function useRunnerRankings(day: number) {
  const week = runnerWeekStart(day);
  const leaderboard = useRunnerLeaderboard(week);
  const champions = useRunnerLastWeekChampions(week);
  const { refetch: refreshLeaderboard } = leaderboard;
  const { refetch: refreshChampions } = champions;

  const lastRefresh = useRef({ week, at: -Infinity });

  useEffect(() => {
    if (week !== lastRefresh.current.week)
      lastRefresh.current = { week, at: Date.now() };
    return subscribeRunnerResume(() => {
      // 주가 바뀌면 새 키로 자동 조회한다. 이전 주 캐시에 새 응답을 넣지 않는다.
      if (week !== runnerWeekStart()) return;
      // 한 번 복귀할 때 여러 이벤트가 첫 응답 이후에도 이어질 수 있다.
      const now = Date.now();
      const elapsed = now - lastRefresh.current.at;
      if (elapsed >= 0 && elapsed < RESUME_INTERVAL_MS) return;
      lastRefresh.current = { week, at: now };
      void refreshLeaderboard({ cancelRefetch: false });
      void refreshChampions({ cancelRefetch: false });
    });
  }, [week, refreshLeaderboard, refreshChampions]);

  return { leaderboard, champions };
}

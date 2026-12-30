import { useEffect, useRef } from 'react';
import {
  useRunnerLastWeekChampions,
  useRunnerLeaderboard,
} from '@/hooks/Queries/useRunnerLeaderboard';
import { DAY_MS, runnerDayStart, runnerWeekStart } from '@/utils/runnerTime';

const RESUME_INTERVAL_MS = 500;

export function useRunnerRankings(day: number, syncDay: () => void) {
  const week = runnerWeekStart(day);
  const leaderboard = useRunnerLeaderboard(week);
  const champions = useRunnerLastWeekChampions(week);
  const { refetch: refreshLeaderboard } = leaderboard;
  const { refetch: refreshChampions } = champions;

  const lastRefresh = useRef({ week, at: -Infinity });

  useEffect(() => {
    if (week !== lastRefresh.current.week)
      lastRefresh.current = { week, at: Date.now() };
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      syncDay();
      const midnight = runnerDayStart() + DAY_MS;
      timer = setTimeout(schedule, Math.max(1, midnight - Date.now()));
    };
    const resume = (event: Event) => {
      if (
        event.type === 'pageshow' &&
        !(event as PageTransitionEvent).persisted
      )
        return;
      if (document.visibilityState === 'hidden') return;
      schedule();
      // 주가 바뀌면 새 키로 자동 조회한다. 이전 주 캐시에 새 응답을 넣지 않는다.
      if (week !== runnerWeekStart()) return;
      // 한 번 복귀할 때 여러 이벤트가 첫 응답 이후에도 이어질 수 있다.
      const now = Date.now();
      const elapsed = now - lastRefresh.current.at;
      if (elapsed >= 0 && elapsed < RESUME_INTERVAL_MS) return;
      lastRefresh.current = { week, at: now };
      void refreshLeaderboard({ cancelRefetch: false });
      void refreshChampions({ cancelRefetch: false });
    };
    schedule();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
    };
  }, [syncDay, week, refreshLeaderboard, refreshChampions]);

  return { leaderboard, champions };
}

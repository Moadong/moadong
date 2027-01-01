import { useEffect } from 'react';
import { runnerWeekStart } from '@/utils/runnerTime';
import { subscribeRunnerResume } from '@/utils/subscribeRunnerResume';

const RESUME_INTERVAL_MS = 500;
type Refresh = (options: { cancelRefetch: boolean }) => Promise<unknown>;

export function useRunnerRankingRefresh(
  week: number,
  refreshLeaderboard: Refresh,
  refreshChampions?: Refresh,
) {
  useEffect(() => {
    // 500ms는 첫 진입·주차 전환 또는 직전 복귀 처리 시점부터 센다.
    // 느린 응답이 끝나도 다시 500ms를 기다리지 않는다. 진행 중인 요청은 아래에서 재사용한다.
    let lastRefresh = Date.now();
    return subscribeRunnerResume(() => {
      const now = Date.now();
      // 주차 전환은 새 키에 맡겨 이전 주 캐시에 이번 주 응답이 들어가지 않게 한다.
      if (week !== runnerWeekStart(now)) return;
      const elapsed = now - lastRefresh;
      if (elapsed >= 0 && elapsed < RESUME_INTERVAL_MS) return;
      lastRefresh = now;
      void refreshLeaderboard({ cancelRefetch: false });
      void refreshChampions?.({ cancelRefetch: false });
    });
  }, [week, refreshLeaderboard, refreshChampions]);
}

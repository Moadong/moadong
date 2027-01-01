import { useEffect } from 'react';
import { DAY_MS, runnerDayStart } from '@/utils/runnerTime';
import { subscribeRunnerResume } from '@/utils/subscribeRunnerResume';

export function useRunnerDayRollover(syncDay: () => void) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      // 동기화 도중 자정을 넘더라도 방금 지난 자정을 건너뛰지 않고 곧바로 재확인한다.
      const midnight = runnerDayStart() + DAY_MS;
      syncDay();
      timer = setTimeout(schedule, Math.max(1, midnight - Date.now()));
    };
    schedule();
    const unsubscribe = subscribeRunnerResume(schedule);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [syncDay]);
}

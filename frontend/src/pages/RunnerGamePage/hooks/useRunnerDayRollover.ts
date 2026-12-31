import { useEffect } from 'react';
import { DAY_MS, runnerDayStart } from '@/utils/runnerTime';
import { subscribeRunnerResume } from '../utils/subscribeRunnerResume';

export function useRunnerDayRollover(syncDay: () => void) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      syncDay();
      const midnight = runnerDayStart() + DAY_MS;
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

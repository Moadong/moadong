import { runnerDayStart } from '@/utils/runnerTime';

export const RUNNER_SESSION_ID_KEY = 'sessionId';

export function isCurrentRunnerSession(day: number, sessionId: string) {
  return (
    runnerDayStart() === day &&
    localStorage.getItem(RUNNER_SESSION_ID_KEY) === sessionId
  );
}

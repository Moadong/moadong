const KST_OFFSET = 9 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

export function runnerDayStart(now = Date.now()) {
  return Math.floor((now + KST_OFFSET) / DAY_MS) * DAY_MS - KST_OFFSET;
}

// 한국 시간 월요일 00:00에 해당하는 epoch ms를 캐시 키와 카운트다운에 함께 쓴다.
export function runnerWeekStart(now = Date.now()) {
  const day = runnerDayStart(now);
  const weekday = new Date(day + KST_OFFSET).getUTCDay();
  return day - ((weekday + 6) % 7) * DAY_MS;
}

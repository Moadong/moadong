export const EMBED_COLOR = 0x5865f2;

export function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return Math.round(seconds) + "초";
  return Math.floor(seconds / 60) + "분 " + Math.round(seconds % 60) + "초";
}

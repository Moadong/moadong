import type { ClubDetail, RecruitmentChanges } from '@/types/club';
import { recruitmentDateParser } from './recruitmentDateParser';

export type RecruitmentDetail = Pick<
  ClubDetail,
  | 'id'
  | 'version'
  | 'recruitmentStart'
  | 'recruitmentEnd'
  | 'recruitmentTarget'
  | 'recruitmentStatus'
>;

export type Period = { start: Date | null; end: Date | null };

type PeriodSource = Pick<
  RecruitmentDetail,
  'recruitmentStart' | 'recruitmentEnd'
>;

export const readPeriod = (club: PeriodSource): Period => ({
  start: recruitmentDateParser(club.recruitmentStart),
  end: recruitmentDateParser(club.recruitmentEnd),
});

// 상세 조회에서 초 이하를 제공하지 않으므로 비교할 때만 분 단위로 맞춘다.
const minute = (date: Date | null) =>
  date === null ? null : Math.floor(date.getTime() / 60_000);

export const samePeriod = (a: Period, b: Period) =>
  minute(a.start) === minute(b.start) && minute(a.end) === minute(b.end);

export const periodChanges = ({ start, end }: Period): RecruitmentChanges => ({
  recruitmentStart: start?.toISOString() ?? null,
  recruitmentEnd: end?.toISOString() ?? null,
});

// PATCH의 UTC 시각을 상세 조회와 같은 한국 시각(분 단위)으로 맞춘다.
export function koreanMinute(iso: string | null) {
  if (iso === null) return '미정';
  const kst = new Date(Date.parse(iso) + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 16).replace(/-/g, '.').replace('T', ' ');
}

export const periodLabel = ({ start, end }: Period) =>
  start && end
    ? koreanMinute(start.toISOString()) +
      ' ~ ' +
      koreanMinute(end.toISOString())
    : '미정';

export function validVersion(version: number | undefined): version is number {
  return version !== undefined && Number.isSafeInteger(version) && version >= 0;
}

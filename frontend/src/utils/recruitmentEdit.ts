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

export const readPeriod = (club: RecruitmentDetail): Period => ({
  start: recruitmentDateParser(club.recruitmentStart),
  end: recruitmentDateParser(club.recruitmentEnd),
});

export const samePeriod = (a: Period, b: Period) =>
  a.start?.getTime() === b.start?.getTime() &&
  a.end?.getTime() === b.end?.getTime();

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

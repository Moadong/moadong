import type { Award } from '@/types/club';
import { formatSemesterLabel } from '@/utils/awardHelpers';

const UNSPECIFIED_SEMESTER = '학기 미지정';

export function semesterLabel(award: Award) {
  return formatSemesterLabel(award) ?? UNSPECIFIED_SEMESTER;
}

export function semesterName(award: Award) {
  return (
    formatSemesterLabel(award)?.replace(' ', '년 ') ?? UNSPECIFIED_SEMESTER
  );
}

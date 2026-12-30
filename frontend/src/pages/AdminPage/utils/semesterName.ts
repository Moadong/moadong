import { Award, SemesterTerm } from '@/types/club';
import { formatSemesterLabel } from '@/utils/awardHelpers';

export function semesterName(award: Award) {
  const term = award?.semesterTerm;
  if (term !== SemesterTerm.FIRST && term !== SemesterTerm.SECOND)
    return '학기 미지정';
  return formatSemesterLabel(award)?.replace(' ', '년 ') ?? '학기 미지정';
}

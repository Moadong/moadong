import { Award, SemesterTermType } from '@/types/club';
import { formatSemesterLabel, getAwardSortValue } from '@/utils/awardHelpers';
import useEditableRows from './useEditableRows';

export function semesterName(award: Award) {
  return formatSemesterLabel(award)?.replace(' ', '년 ') ?? '학기 미지정';
}

export default function useAwardEditor(
  awards: Award[],
  onChange: (awards: Award[]) => void,
  order: 'asc' | 'desc',
) {
  const rows = useEditableRows(awards.length);
  // 표시와 포커스는 order를 따르고, 저장 배열은 순서를 유지한 채 sourceIndex로 편집한다.
  const displayOrder = (items: Award[]) =>
    items
      .map((award, sourceIndex) => ({ award, sourceIndex }))
      .sort((a, b) => {
        const diff = getAwardSortValue(a.award) - getAwardSortValue(b.award);
        return order === 'asc' ? diff : -diff;
      });
  const sortedAwards = displayOrder(awards);
  const add = (year: number, semesterTerm: SemesterTermType) => {
    const next = [...awards, { year, semesterTerm, achievements: [''] }];
    rows.focusAfterAdd(
      displayOrder(next).findIndex((row) => row.sourceIndex === awards.length),
    );
    onChange(next);
  };
  const remove = (index: number) => {
    const { sourceIndex } = sortedAwards[index];
    rows.removeRow(sourceIndex, index);
    onChange(awards.filter((_, i) => i !== sourceIndex));
  };
  const update = (index: number, achievements: string[]) => {
    const { sourceIndex } = sortedAwards[index];
    onChange(
      awards.map((a, i) => (i === sourceIndex ? { ...a, achievements } : a)),
    );
  };
  return { rows, sortedAwards, add, remove, update };
}

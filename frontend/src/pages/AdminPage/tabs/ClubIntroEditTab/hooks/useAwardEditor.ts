import { Award, SemesterTermType } from '@/types/club';
import { formatSemesterLabel, getAwardSortValue } from '@/utils/awardHelpers';
import { useRowFocus } from './useEditableRows';

export function semesterName(award: Award) {
  return formatSemesterLabel(award)?.replace(' ', '년 ') ?? '학기 미지정';
}

export default function useAwardEditor(
  awards: Award[],
  onChange: (awards: Award[]) => void,
) {
  const focus = useRowFocus(awards.length);
  // 포커스만 최신 학기 순서로 계산하고 저장 순서는 바꾸지 않는다.
  const sortedAwards = [...awards].sort(
    (a, b) => getAwardSortValue(b) - getAwardSortValue(a),
  );
  const add = (year: number, semesterTerm: SemesterTermType) => {
    const added = { year, semesterTerm, achievements: [''] };
    focus.focusAfterAdd(
      awards.filter((a) => getAwardSortValue(a) > getAwardSortValue(added))
        .length,
    );
    onChange([...awards, added]);
  };
  const remove = (index: number) => {
    focus.focusAfterDelete(index);
    onChange(awards.filter((a) => a !== sortedAwards[index]));
  };
  const update = (award: Award, achievements: string[]) => {
    onChange(awards.map((a) => (a === award ? { ...a, achievements } : a)));
  };
  return { focus, sortedAwards, add, remove, update };
}

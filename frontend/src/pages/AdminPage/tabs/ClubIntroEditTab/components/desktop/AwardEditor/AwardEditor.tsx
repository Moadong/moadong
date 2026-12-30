import { useId, useState } from 'react';
import clearButton from '@/assets/images/icons/input_clear_button_icon.svg';
import { semesterName } from '@/pages/AdminPage/utils/semesterName';
import { Award, SemesterTerm, SemesterTermType } from '@/types/club';
import { formatSemesterLabel } from '@/utils/awardHelpers';
import useAwardEditor from '../../../hooks/useAwardEditor';
import useEditableRows from '../../../hooks/useEditableRows';
import { FieldLabel } from '../../FieldLabel';
import * as Styled from './AwardEditor.styles';
import KeyboardSelect from './KeyboardSelect';

interface AwardEditorProps {
  awards: Award[];
  onChange: (awards: Award[]) => void;
}

const START_YEAR = 2020;

const generateYearOptions = (currentYear: number) => {
  const years = Array.from(
    { length: currentYear - START_YEAR + 2 },
    (_, yearIndex) => START_YEAR + yearIndex,
  );
  return years.map((year) => ({
    value: year.toString(),
    label: `${year}년`,
  }));
};

const SEMESTER_OPTIONS = [
  { value: SemesterTerm.FIRST, label: '1학기' },
  { value: SemesterTerm.SECOND, label: '2학기' },
] as const;

const AwardEditor = ({ awards, onChange }: AwardEditorProps) => {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear.toString());
  const [selectedSemester, setSelectedSemester] = useState<SemesterTermType>(
    SemesterTerm.FIRST,
  );
  const editor = useAwardEditor(awards, onChange, 'desc');
  const yearOptions = generateYearOptions(currentYear);
  const handleAddSemester = () => {
    const year = parseInt(selectedYear, 10);

    const isDuplicate = awards.some(
      (award) => award.year === year && award.semesterTerm === selectedSemester,
    );
    if (isDuplicate) {
      alert('이미 추가된 학기입니다.');
      return;
    }

    editor.add(year, selectedSemester);
  };

  return (
    <Styled.Container>
      <Styled.Label>이런 상을 받았어요</Styled.Label>

      <Styled.AddSemesterSection>
        <KeyboardSelect
          label='연도'
          width={120}
          options={yearOptions}
          value={selectedYear}
          onSelect={setSelectedYear}
        />
        <KeyboardSelect
          label='학기'
          width={100}
          options={SEMESTER_OPTIONS}
          value={selectedSemester}
          onSelect={setSelectedSemester}
        />
        <Styled.AddButton
          ref={(el) => editor.rows.registerAdd(el)}
          onClick={handleAddSemester}
        >
          학기 추가
        </Styled.AddButton>
      </Styled.AddSemesterSection>

      <Styled.AwardsList>
        {editor.sortedAwards.map(({ award, sourceIndex }, index) => (
          <SemesterItem
            key={editor.rows.keys[sourceIndex]}
            award={award}
            index={index}
            editor={editor}
          />
        ))}
      </Styled.AwardsList>
    </Styled.Container>
  );
};

function SemesterItem({
  award,
  index,
  editor,
}: {
  award: Award;
  index: number;
  editor: ReturnType<typeof useAwardEditor>;
}) {
  const { achievements } = award;
  const rows = useEditableRows(achievements.length);
  const semester = semesterName(award);
  const id = useId();
  const add = () => {
    rows.focusAfterAdd();
    editor.update(index, [...achievements, '']);
  };
  const remove = (row: number) => {
    rows.removeRow(row);
    editor.update(
      index,
      achievements.filter((_, i) => i !== row),
    );
  };
  const firstRef = (el: HTMLElement | null) => editor.rows.register(index, el);
  return (
    <Styled.AwardItem>
      <Styled.SemesterHeader>
        <Styled.SemesterTitle>
          {formatSemesterLabel(award)}
        </Styled.SemesterTitle>
        <Styled.RemoveButton
          type='button'
          aria-label={semester + ' 삭제'}
          onClick={() => editor.remove(index)}
        >
          <img src={clearButton} alt='' />
        </Styled.RemoveButton>
      </Styled.SemesterHeader>
      <Styled.AchievementsList>
        {achievements.map((value, row) => {
          const name = `${semester} 수상 내역 ${row + 1}번`;
          const inputId = id + '-' + rows.keys[row];
          return (
            <Styled.AchievementItem key={rows.keys[row]}>
              <FieldLabel htmlFor={inputId}>{name}</FieldLabel>
              <Styled.AchievementInput
                id={inputId}
                ref={(el) => {
                  rows.register(row, el);
                  if (row === 0) firstRef(el);
                }}
                placeholder='수상 내역을 입력하세요'
                value={value}
                onChange={(e) =>
                  editor.update(
                    index,
                    achievements.map((v, i) =>
                      i === row ? e.target.value : v,
                    ),
                  )
                }
              />
              {achievements.length > 1 && (
                <Styled.AchievementRemoveButton
                  type='button'
                  aria-label={name + ' 삭제'}
                  onClick={() => remove(row)}
                >
                  <img src={clearButton} alt='' />
                </Styled.AchievementRemoveButton>
              )}
            </Styled.AchievementItem>
          );
        })}
      </Styled.AchievementsList>
      <Styled.AddAchievementButton
        ref={achievements.length ? undefined : firstRef}
        type='button'
        aria-label={semester + ' 수상 내역 추가'}
        onClick={add}
      >
        + 수상 내역 추가
      </Styled.AddAchievementButton>
    </Styled.AwardItem>
  );
}
export default AwardEditor;

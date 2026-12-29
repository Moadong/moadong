import { useId, useRef, useState } from 'react';
import closeCircleIcon from '@/assets/images/icons/close_circle_icon.svg';
import ClearButtonIcon from '@/assets/images/icons/dark_clear_button_icon.svg?react';
import AddItemButton from '@/pages/AdminPage/components/AddItemButton/AddItemButton';
import ClearButton from '@/pages/AdminPage/components/ClearButton';
import { Award } from '@/types/club';
import { formatSemesterLabel } from '@/utils/awardHelpers';
import { semesterName } from '../../../hooks/useAwardEditor';
import { useRowFocus } from '../../../hooks/useEditableRows';
import { FieldLabel } from '../../FieldLabel';
import * as Styled from './AwardSemesterCard.styles';

interface AwardSemesterCardProps {
  award: Award;
  firstRef: (element: HTMLElement | null) => void;
  onChange: (achievements: string[]) => void;
  onDelete: () => void;
}

const AwardSemesterCard = ({
  award,
  firstRef,
  onChange,
  onDelete,
}: AwardSemesterCardProps) => {
  const semesterLabel = formatSemesterLabel(award) ?? '';
  const semester = semesterName(award);
  const rows = useRowFocus(award.achievements.length);
  const handleAddAchievement = () => {
    rows.focusAfterAdd();
    onChange([...award.achievements, '']);
  };

  return (
    <Styled.Card>
      <Styled.Header>
        <Styled.SemesterLabel>{semesterLabel}</Styled.SemesterLabel>
        <ClearButton
          type='button'
          onClick={onDelete}
          aria-label={semester + ' 삭제'}
        >
          <img src={closeCircleIcon} alt='' width={22} height={22} />
        </ClearButton>
      </Styled.Header>

      {award.achievements.map((achievement, index) => (
        <AchievementRow
          key={index}
          name={`${semester} 수상 내역 ${index + 1}번`}
          value={achievement}
          register={(el) => {
            rows.register(index, el);
            if (index === 0) firstRef(el);
          }}
          onChange={(value) =>
            onChange(
              award.achievements.map((a, i) => (i === index ? value : a)),
            )
          }
        />
      ))}
      <AddItemButton
        ref={award.achievements.length ? undefined : firstRef}
        aria-label={semester + ' 수상내역 추가'}
        withIcon
        type='button'
        onClick={handleAddAchievement}
      >
        수상내역 추가
      </AddItemButton>
    </Styled.Card>
  );
};

function AchievementRow({
  name,
  value,
  onChange,
  register,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  register: (el: HTMLInputElement | null) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);
  return (
    <Styled.AchievementRow
      data-intro-scroll=''
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      <FieldLabel htmlFor={id}>{name}</FieldLabel>
      <Styled.AchievementInput
        id={id}
        ref={(el) => {
          input.current = el;
          register(el);
        }}
        value={value}
        placeholder='수상내역을 입력하세요'
        onChange={(e) => onChange(e.target.value)}
      />
      {focused && value.length > 0 && (
        <ClearButton
          type='button'
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            input.current?.focus();
            onChange('');
          }}
          aria-label={name + ' 내용 지우기'}
        >
          <ClearButtonIcon aria-hidden='true' />
        </ClearButton>
      )}
    </Styled.AchievementRow>
  );
}

export default AwardSemesterCard;

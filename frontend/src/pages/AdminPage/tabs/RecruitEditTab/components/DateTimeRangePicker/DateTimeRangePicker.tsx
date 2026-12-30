import { useEffect, useRef, useState } from 'react';
import { formatRecruitmentDateTime } from '@/utils/recruitmentDateFormatter';
import DateTimePanel from './DateTimePanel';
import * as Styled from './DateTimeRangePicker.styles';

type PickerType = 'start' | 'end';

interface DateTimeRangePickerProps {
  recruitmentStart: Date | null;
  recruitmentEnd: Date | null;
  onChangeRecruitmentStart: (date: Date | null) => void;
  onChangeRecruitmentEnd: (date: Date | null) => void;
  disabledEnd?: boolean;
  /** 폼 전체 비활성화. 두 입력을 잠그고 열린 패널을 닫는다 */
  disabled?: boolean;
}

const DateTimeRangePicker = ({
  recruitmentStart,
  recruitmentEnd,
  onChangeRecruitmentStart,
  onChangeRecruitmentEnd,
  disabledEnd = false,
  disabled = false,
}: DateTimeRangePickerProps) => {
  const [activePicker, setActivePicker] = useState<PickerType | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const togglePicker = (type: PickerType) => {
    setActivePicker((current) => (current === type ? null : type));
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const isOutSideClick =
        containerRef.current &&
        !containerRef.current.contains(event.target as Node);
      if (isOutSideClick) {
        setActivePicker(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 잠금 해제 후 이전에 열었던 패널이 다시 나타나지 않도록 선택을 해제한다.
  if (activePicker && (disabled || (disabledEnd && activePicker === 'end'))) {
    setActivePicker(null);
  }

  return (
    <Styled.Container ref={containerRef}>
      {/* 모집 시작 기간 */}
      <Styled.Input
        disabled={disabled}
        $isActive={activePicker === 'start'}
        onClick={() => !disabled && togglePicker('start')}
      >
        {recruitmentStart
          ? formatRecruitmentDateTime(recruitmentStart)
          : '모집 시작'}
      </Styled.Input>

      <Styled.Tilde>~</Styled.Tilde>

      {/* 모집 마감 기간 */}
      <Styled.Input
        disabled={disabled || disabledEnd}
        $isActive={activePicker === 'end'}
        onClick={() => !disabled && !disabledEnd && togglePicker('end')}
      >
        {recruitmentEnd
          ? formatRecruitmentDateTime(recruitmentEnd)
          : '모집 종료'}
      </Styled.Input>

      {activePicker && (
        <DateTimePanel
          $alignRight={activePicker === 'end'}
          date={
            (activePicker === 'start' ? recruitmentStart : recruitmentEnd) ??
            new Date()
          }
          onChangeDate={
            activePicker === 'start'
              ? onChangeRecruitmentStart
              : onChangeRecruitmentEnd
          }
        />
      )}
    </Styled.Container>
  );
};

export default DateTimeRangePicker;

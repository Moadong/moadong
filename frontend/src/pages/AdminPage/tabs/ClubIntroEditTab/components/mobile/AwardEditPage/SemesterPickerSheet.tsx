import { useEffect, useId, useRef, useState } from 'react';
import { Award, SemesterTermType } from '@/types/club';
import { generateSemesterOptions, SemesterOption } from '@/utils/awardHelpers';
import { getSemesterTerm } from '@/utils/semester';
import * as Styled from './SemesterPickerSheet.styles';

const ITEM_HEIGHT = 50;

const getDefaultIndex = (options: SemesterOption[]): number => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentTerm = getSemesterTerm(now.getMonth());

  const idx = options.findIndex(
    (opt) => opt.year === currentYear && opt.semesterTerm === currentTerm,
  );
  const defaultIndex = idx >= 0 ? idx : Math.floor(options.length / 2);
  return defaultIndex;
};

interface SemesterPickerSheetProps {
  existingAwards: Award[];
  onAdd: (year: number, semesterTerm: SemesterTermType) => void;
  onClose: () => void;
}

const SemesterPickerSheet = ({
  existingAwards,
  onAdd,
  onClose,
}: SemesterPickerSheetProps) => {
  const options = generateSemesterOptions(existingAwards);

  const [selectedIndex, setSelectedIndex] = useState(() =>
    getDefaultIndex(options),
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const initialIndex = useRef(selectedIndex);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = initialIndex.current * ITEM_HEIGHT;
      scrollRef.current.focus();
    }
  }, []);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const index = Math.round(scrollRef.current.scrollTop / ITEM_HEIGHT);
    setSelectedIndex(Math.max(0, Math.min(index, options.length - 1)));
  };

  const select = (index: number) => {
    const next = Math.max(0, Math.min(index, options.length - 1));
    setSelectedIndex(next);
    if (scrollRef.current) scrollRef.current.scrollTop = next * ITEM_HEIGHT;
  };
  const handleAdd = () => {
    const selected = options[selectedIndex];
    if (selected) {
      onAdd(selected.year, selected.semesterTerm);
    }
  };

  if (options.length === 0) return null;

  return (
    <Styled.Overlay onClick={onClose}>
      <Styled.Sheet
        role='dialog'
        aria-modal='true'
        aria-labelledby={id}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
          if (e.key === 'Tab') {
            e.preventDefault();
            (e.target === scrollRef.current
              ? confirmRef
              : scrollRef
            ).current?.focus();
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <Styled.SheetTitle id={id}>학기를 선택해주세요</Styled.SheetTitle>

        <Styled.PickerWrapper>
          <Styled.SelectedHighlight />
          <Styled.ScrollContainer
            role='listbox'
            tabIndex={0}
            aria-labelledby={id}
            aria-activedescendant={id + '-' + selectedIndex}
            onKeyDown={(e) => {
              switch (e.key) {
                case 'ArrowUp':
                  select(selectedIndex - 1);
                  break;
                case 'ArrowDown':
                  select(selectedIndex + 1);
                  break;
                case 'Home':
                  select(0);
                  break;
                case 'End':
                  select(options.length - 1);
                  break;
                case 'Enter':
                case ' ':
                  confirmRef.current?.focus();
                  break;
                default:
                  return;
              }
              e.preventDefault();
            }}
            ref={scrollRef}
            onScroll={handleScroll}
          >
            <Styled.ScrollSpacer />
            {options.map((opt, i) => (
              <Styled.PickerItem
                role='option'
                id={id + '-' + i}
                aria-selected={i === selectedIndex}
                onClick={() => select(i)}
                key={`${opt.year}-${opt.semesterTerm}`}
                $isSelected={i === selectedIndex}
                $distance={Math.abs(i - selectedIndex)}
              >
                {opt.label}
              </Styled.PickerItem>
            ))}
            <Styled.ScrollSpacer />
          </Styled.ScrollContainer>
        </Styled.PickerWrapper>

        <Styled.ConfirmButton ref={confirmRef} onClick={handleAdd}>
          추가하기
        </Styled.ConfirmButton>
      </Styled.Sheet>
    </Styled.Overlay>
  );
};

export default SemesterPickerSheet;

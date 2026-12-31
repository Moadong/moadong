import { useEffect, useRef, useState } from 'react';
import addLargeIcon from '@/assets/images/icons/add_large_icon.svg';
import FixedBottomButtonArea from '@/components/common/FixedBottomButtonArea/FixedBottomButtonArea';
import WebviewTopBar from '@/components/common/WebviewTopBar/WebviewTopBar';
import { SCROLL_TRIGGER_DISABLED } from '@/hooks/Scroll/useScrollTrigger';
import AddItemButton from '@/pages/AdminPage/components/AddItemButton/AddItemButton';
import MobileFloatingButton from '@/pages/AdminPage/components/MobileFloatingButton/MobileFloatingButton';
import { Award, SemesterTermType } from '@/types/club';
import useAwardEditor from '../../../hooks/useAwardEditor';
import useIntroFieldScroll from '../../../hooks/useIntroFieldScroll';
import * as Styled from './AwardEditPage.styles';
import AwardSemesterCard from './AwardSemesterCard';
import SemesterPickerSheet from './SemesterPickerSheet';

interface AwardEditPageProps {
  initialAwards: Award[];
  isPending: boolean;
  onSave: (awards: Award[]) => void;
  onSaveToServer: (awards: Award[]) => void;
  onBack: () => void;
}

const AwardEditPage = ({
  initialAwards,
  isPending,
  onSave,
  onSaveToServer,
  onBack,
}: AwardEditPageProps) => {
  const { containerRef, actionsRef, floatingRef } = useIntroFieldScroll(true);
  const [awards, setAwards] = useState<Award[]>(initialAwards);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  useEffect(() => {
    document.body.dataset[SCROLL_TRIGGER_DISABLED] = 'true';
    window.dispatchEvent(new Event('scroll'));
    return () => {
      delete document.body.dataset[SCROLL_TRIGGER_DISABLED];
    };
  }, []);

  const isDirty = JSON.stringify(awards) !== JSON.stringify(initialAwards);

  const editor = useAwardEditor(awards, setAwards, 'asc');
  const opener = useRef<HTMLButtonElement | null>(null);
  const openPicker = (button: HTMLButtonElement | null) => {
    opener.current = button;
    setIsPickerOpen(true);
  };
  const handleAddSemester = (year: number, semesterTerm: SemesterTermType) => {
    editor.add(year, semesterTerm);
    setIsPickerOpen(false);
  };

  const handleSave = () => {
    onSave(awards);
    onSaveToServer(awards);
    onBack();
  };

  return (
    <>
      <Styled.Container ref={containerRef}>
        <WebviewTopBar title='이런 상을 받았어요' onBack={onBack} />
        <Styled.Content>
          <Styled.PageHeader>
            <Styled.PageTitle>
              수상 내역으로 동아리의 강점을 보여주세요
            </Styled.PageTitle>
            <Styled.PageSubtitle>
              등록하면 지원자들이 볼 수 있어요
            </Styled.PageSubtitle>
          </Styled.PageHeader>

          {awards.length === 0 ? (
            <Styled.EmptyCard>
              <Styled.EmptyText>등록된 수상내역이 없습니다</Styled.EmptyText>
              <AddItemButton
                withIcon
                ref={(el) => editor.rows.registerAdd(el)}
                onClick={(e) => openPicker(e.currentTarget)}
              >
                <span>학기 추가</span>
              </AddItemButton>
            </Styled.EmptyCard>
          ) : (
            <Styled.AwardList>
              {editor.sortedAwards.map(({ award, sourceIndex }, index) => (
                <AwardSemesterCard
                  key={editor.rows.keys[sourceIndex]}
                  award={award}
                  firstRef={(el) => editor.rows.register(index, el)}
                  onChange={(values) => editor.update(index, values)}
                  onDelete={() => editor.remove(index)}
                />
              ))}
            </Styled.AwardList>
          )}
        </Styled.Content>
      </Styled.Container>

      <MobileFloatingButton
        ref={floatingRef}
        onClick={() => openPicker(floatingRef.current)}
        icon={addLargeIcon}
        ariaLabel='학기 추가'
        bottom='calc(101px + env(safe-area-inset-bottom))'
      />

      <FixedBottomButtonArea
        ref={actionsRef}
        variant='save'
        onClick={handleSave}
        disabled={!isDirty || isPending}
      >
        저장하기
      </FixedBottomButtonArea>

      {isPickerOpen && (
        <SemesterPickerSheet
          existingAwards={awards}
          onAdd={handleAddSemester}
          onClose={() => {
            setIsPickerOpen(false);
            opener.current?.focus();
          }}
        />
      )}
    </>
  );
};

export default AwardEditPage;

import { useEffect, useState } from 'react';
import addLargeIcon from '@/assets/images/icons/add_large_icon.svg';
import FixedBottomButtonArea from '@/components/common/FixedBottomButtonArea/FixedBottomButtonArea';
import WebviewTopBar from '@/components/common/WebviewTopBar/WebviewTopBar';
import { SCROLL_TRIGGER_DISABLED } from '@/hooks/Scroll/useScrollTrigger';
import AddItemButton from '@/pages/AdminPage/components/AddItemButton/AddItemButton';
import MobileFloatingButton from '@/pages/AdminPage/components/MobileFloatingButton/MobileFloatingButton';
import { Award, SemesterTermType } from '@/types/club';
import { getAwardSortValue } from '@/utils/awardHelpers';
import useIntroFieldScroll from '../../../hooks/useIntroFieldScroll';
import * as Styled from './AwardEditPage.styles';
import AwardSemesterCard from './AwardSemesterCard';
import SemesterPickerSheet from './SemesterPickerSheet';

interface AwardEditPageProps {
  initialAwards: Award[];
  onSave: (awards: Award[]) => void;
  onSaveToServer: (awards: Award[]) => void;
  onBack: () => void;
}

const AwardEditPage = ({
  initialAwards,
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

  const sortedAwards = [...awards].sort(
    (a, b) => getAwardSortValue(a) - getAwardSortValue(b),
  );

  const handleAddSemester = (year: number, semesterTerm: SemesterTermType) => {
    setAwards((prev) => [...prev, { year, semesterTerm, achievements: [''] }]);
    setIsPickerOpen(false);
  };

  const handleUpdateAward = (
    year: number,
    semesterTerm: SemesterTermType,
    updated: Award,
  ) => {
    setAwards((prev) =>
      prev.map((award) =>
        award.year === year && award.semesterTerm === semesterTerm
          ? updated
          : award,
      ),
    );
  };

  const handleDeleteAward = (year: number, semesterTerm: SemesterTermType) => {
    setAwards((prev) =>
      prev.filter(
        (award) =>
          !(award.year === year && award.semesterTerm === semesterTerm),
      ),
    );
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
              <AddItemButton withIcon onClick={() => setIsPickerOpen(true)}>
                <span>학기 추가</span>
              </AddItemButton>
            </Styled.EmptyCard>
          ) : (
            <Styled.AwardList>
              {sortedAwards.map((award) => (
                <AwardSemesterCard
                  key={`${award.year}-${award.semesterTerm}`}
                  award={award}
                  onChange={(updated) =>
                    handleUpdateAward(award.year, award.semesterTerm, updated)
                  }
                  onDelete={() =>
                    handleDeleteAward(award.year, award.semesterTerm)
                  }
                />
              ))}
            </Styled.AwardList>
          )}
        </Styled.Content>
      </Styled.Container>

      <MobileFloatingButton
        ref={floatingRef}
        onClick={() => setIsPickerOpen(true)}
        icon={addLargeIcon}
        ariaLabel='학기 추가'
        bottom='calc(101px + env(safe-area-inset-bottom))'
      />

      <FixedBottomButtonArea
        ref={actionsRef}
        variant='save'
        onClick={handleSave}
        disabled={!isDirty}
      >
        저장하기
      </FixedBottomButtonArea>

      {isPickerOpen && (
        <SemesterPickerSheet
          existingAwards={awards}
          onAdd={handleAddSemester}
          onClose={() => setIsPickerOpen(false)}
        />
      )}
    </>
  );
};

export default AwardEditPage;

import { useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { setYear } from 'date-fns';
import Button from '@/components/common/Button/Button';
import ClubConflictDialog from '@/components/common/ClubConflictDialog/ClubConflictDialog';
import ClubSessionDialog from '@/components/common/ClubSessionDialog/ClubSessionDialog';
import InputField from '@/components/common/InputField/InputField';
import Toast from '@/components/common/Toast/Toast';
import ToggleButton from '@/components/common/ToggleButton/ToggleButton';
import {
  FAR_FUTURE_YEAR,
  RECRUIT_TARGET_MAX,
} from '@/constants/adminFieldLimits';
import { ADMIN_EVENT, PAGE_VIEW } from '@/constants/eventName';
import { requestFeedbackPrompt } from '@/feedbackPrompt/feedbackPromptController';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import useDevice from '@/hooks/useDevice';
import { ContentSection } from '@/pages/AdminPage/components/ContentSection/ContentSection';
import { ClubDetail } from '@/types/club';
import { createUuid } from '@/utils/createUuid';
import { Period } from '@/utils/recruitmentEdit';
import DateTimeRangePicker from './components/DateTimeRangePicker/DateTimeRangePicker';
import { useRecruitmentDraft } from './hooks/useRecruitmentDraft';
import * as Styled from './RecruitEditTab.styles';
import RecruitEditTabMobile from './RecruitEditTabMobile';

const RecruitEditTab = () => {
  const club = useOutletContext<ClubDetail>();
  return club ? <RecruitEditor key={club.id} clubDetail={club} /> : null;
};

function RecruitEditor({ clubDetail }: { clubDetail: ClubDetail }) {
  const { isMobile, isTablet } = useDevice();
  const trackEvent = useMixpanelTrack();
  useTrackPageView(PAGE_VIEW.RECRUITMENT_INFO_EDIT_PAGE);
  const [toastMessage, setToastMessage] = useState('');
  const { draft, edit, submit, canSave, saveLabel, dialog, isLocked, resume } =
    useRecruitmentDraft(clubDetail, setToastMessage);
  const {
    period: { start: recruitmentStart, end: recruitmentEnd },
    target: recruitmentTarget,
  } = draft;
  const isAlwaysRecruiting = recruitmentEnd?.getFullYear() === FAR_FUTURE_YEAR;
  const backup = useRef<{ period: Period; always: Period } | null>(null);
  const setRecruitmentTarget = (target: string) => edit({ target });

  const handleStartChange = (start: Date | null) => {
    const end =
      isAlwaysRecruiting && start
        ? setYear(start, FAR_FUTURE_YEAR)
        : start && recruitmentEnd && start > recruitmentEnd
          ? start
          : recruitmentEnd;
    edit({ period: { start, end } });
  };
  const handleEndChange = (end: Date | null) => {
    const start =
      end && recruitmentStart && end < recruitmentStart
        ? end
        : recruitmentStart;
    edit({ period: { start, end } });
  };

  const toggleAlwaysRecruiting = () => {
    trackEvent(ADMIN_EVENT.ALWAYS_OPEN_RECRUITMENT_BUTTON_CLICKED);
    const start = recruitmentStart ?? new Date();
    if (isAlwaysRecruiting) {
      edit({
        period:
          backup.current?.always === draft.period
            ? backup.current.period
            : { start, end: start },
      });
    } else {
      const always = { start, end: setYear(start, FAR_FUTURE_YEAR) };
      backup.current = { period: draft.period, always };
      edit({ period: always });
    }
  };

  const handleUpdateClub = () => {
    trackEvent(ADMIN_EVENT.RECRUITMENT_UPDATE_BUTTON_CLICKED);
    submit(() => {
      setToastMessage('모집 정보가 수정됐어요.');
      void requestFeedbackPrompt({
        eventId: createUuid(),
        triggerType: 'ADMIN_RECRUITMENT_INFO_SAVED',
        clubId: clubDetail.id,
        sourcePath: window.location.pathname,
        accessToken: localStorage.getItem('accessToken') ?? undefined,
      });
    });
  };

  return (
    <>
      {isLocked ? (
        <ClubSessionDialog resume={resume} />
      ) : (
        dialog && <ClubConflictDialog {...dialog} />
      )}
      {isMobile || isTablet ? (
        <RecruitEditTabMobile
          recruitmentStart={recruitmentStart}
          recruitmentEnd={recruitmentEnd}
          recruitmentTarget={recruitmentTarget}
          isAlwaysRecruiting={isAlwaysRecruiting}
          canSave={canSave}
          saveLabel={saveLabel}
          onStartChange={handleStartChange}
          onEndChange={handleEndChange}
          onTargetChange={setRecruitmentTarget}
          onToggleAlwaysRecruiting={toggleAlwaysRecruiting}
          onSave={handleUpdateClub}
        />
      ) : (
        <Styled.Container>
          <ContentSection>
            <ContentSection.Header
              title='모집 정보'
              action={
                <Button
                  width='135px'
                  animated
                  disabled={!canSave}
                  onClick={handleUpdateClub}
                >
                  {saveLabel}
                </Button>
              }
            />
            <ContentSection.Body>
              <div>
                <Styled.Label>모집 기간</Styled.Label>
                <Styled.RecruitPeriodContainer>
                  <DateTimeRangePicker
                    recruitmentStart={recruitmentStart}
                    recruitmentEnd={recruitmentEnd}
                    onChangeRecruitmentStart={handleStartChange}
                    onChangeRecruitmentEnd={handleEndChange}
                    disabledEnd={isAlwaysRecruiting}
                  />
                  <Styled.AlwaysRecruitButtonWrapper>
                    <ToggleButton
                      active={isAlwaysRecruiting}
                      onClick={toggleAlwaysRecruiting}
                      aria-pressed={isAlwaysRecruiting}
                    >
                      상시모집
                    </ToggleButton>
                  </Styled.AlwaysRecruitButtonWrapper>
                </Styled.RecruitPeriodContainer>
              </div>
              <InputField
                label='모집 대상'
                placeholder='모집대상을 입력해주세요'
                type='text'
                value={recruitmentTarget}
                onChange={(e) => setRecruitmentTarget(e.target.value)}
                onClear={() => setRecruitmentTarget('')}
                maxLength={RECRUIT_TARGET_MAX}
              />
            </ContentSection.Body>
          </ContentSection>
        </Styled.Container>
      )}
      <Toast
        isOpen={!!toastMessage}
        onClose={() => setToastMessage('')}
        message={toastMessage}
      />
    </>
  );
}

export default RecruitEditTab;

import Button from '@/components/common/Button/Button';
import ClubConflictDialog from '@/components/common/ClubConflictDialog/ClubConflictDialog';
import ClubSessionDialog from '@/components/common/ClubSessionDialog/ClubSessionDialog';
import CustomTextArea from '@/components/common/CustomTextArea/CustomTextArea';
import {
  ACTIVITY_DESCRIPTION_PLACEHOLDER,
  BENEFITS_PLACEHOLDER,
  IDEAL_CANDIDATE_PLACEHOLDER,
  INTRO_DESCRIPTION_PLACEHOLDER,
} from '@/constants/adminFieldPlaceholders';
import { PAGE_VIEW } from '@/constants/eventName';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import useDevice from '@/hooks/useDevice';
import { ContentSection } from '@/pages/AdminPage/components/ContentSection/ContentSection';
import * as Styled from './ClubIntroEditTab.styles';
import ClubIntroEditTabMobile from './ClubIntroEditTabMobile';
import ContactLink from './components/ContactLink/ContactLink';
import AwardEditor from './components/desktop/AwardEditor/AwardEditor';
import FAQEditor from './components/desktop/FAQEditor/FAQEditor';
import useClubIntroEdit from './hooks/useClubIntroEdit';

const ClubIntroEditTab = () => {
  const { isMobile, isTablet } = useDevice();
  useTrackPageView(PAGE_VIEW.CLUB_INTRO_EDIT_PAGE);

  const editor = useClubIntroEdit();
  const { conflict, isLocked, resume } = editor;
  const conflictDialog = isLocked ? (
    <ClubSessionDialog resume={resume} />
  ) : (
    conflict && <ClubConflictDialog {...conflict} />
  );

  if (isMobile || isTablet) {
    return (
      <>
        {conflictDialog}
        <ClubIntroEditTabMobile {...editor} />
      </>
    );
  }

  const {
    fieldLimits,
    isPending,
    saveLabel,
    introDescription,
    setIntroDescription,
    activityDescription,
    setActivityDescription,
    awards,
    setAwards,
    idealCandidate,
    setIdealCandidate,
    benefits,
    setBenefits,
    faqs,
    setFaqs,
    handleUpdateClub,
  } = editor;

  return (
    <Styled.Container>
      {conflictDialog}
      <ContentSection>
        <ContentSection.Header
          title='상세 정보 수정'
          action={
            <Button
              width={'150px'}
              animated
              disabled={isPending}
              onClick={handleUpdateClub}
            >
              {saveLabel}
            </Button>
          }
        />

        <ContentSection.Body>
          <CustomTextArea
            variant='semantic'
            label='동아리를 소개할게요'
            placeholder={INTRO_DESCRIPTION_PLACEHOLDER}
            value={introDescription}
            onChange={(e) => setIntroDescription(e.target.value)}
            {...fieldLimits.introDescription}
          />

          <CustomTextArea
            variant='semantic'
            label='이런 활동을 해요'
            placeholder={ACTIVITY_DESCRIPTION_PLACEHOLDER}
            value={activityDescription}
            onChange={(e) => setActivityDescription(e.target.value)}
            {...fieldLimits.activityDescription}
          />

          <AwardEditor awards={awards} onChange={setAwards} />

          <CustomTextArea
            variant='semantic'
            label='이런 사람이 오면 좋아요'
            placeholder={IDEAL_CANDIDATE_PLACEHOLDER}
            value={idealCandidate.content}
            onChange={(e) =>
              setIdealCandidate({ ...idealCandidate, content: e.target.value })
            }
            {...fieldLimits.idealCandidate}
          />

          <CustomTextArea
            variant='semantic'
            label='부원이 되면 이런 혜택이 있어요'
            placeholder={BENEFITS_PLACEHOLDER}
            value={benefits}
            onChange={(e) => setBenefits(e.target.value)}
            {...fieldLimits.benefits}
          />

          <FAQEditor faqs={faqs} onChange={setFaqs} />
          <ContactLink />
        </ContentSection.Body>
      </ContentSection>
    </Styled.Container>
  );
};

export default ClubIntroEditTab;

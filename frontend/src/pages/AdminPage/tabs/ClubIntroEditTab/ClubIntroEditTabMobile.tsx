import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomTextArea from '@/components/common/CustomTextArea/CustomTextArea';
import FixedBottomButtonArea from '@/components/common/FixedBottomButtonArea/FixedBottomButtonArea';
import WebviewTopBar from '@/components/common/WebviewTopBar/WebviewTopBar';
import {
  ACTIVITY_DESCRIPTION_MAX,
  BENEFITS_MAX,
  IDEAL_CANDIDATE_MAX,
  INTRO_DESCRIPTION_MAX,
} from '@/constants/adminFieldLimits';
import {
  ACTIVITY_DESCRIPTION_PLACEHOLDER,
  BENEFITS_PLACEHOLDER,
  IDEAL_CANDIDATE_PLACEHOLDER,
  INTRO_DESCRIPTION_PLACEHOLDER,
} from '@/constants/adminFieldPlaceholders';
import { Award, FAQ, IdealCandidate } from '@/types/club';
import * as Styled from './ClubIntroEditTabMobile.styles';
import ContactLink from './components/ContactLink/ContactLink';
import AwardEditPage from './components/mobile/AwardEditPage/AwardEditPage';
import AwardSection from './components/mobile/AwardSection/AwardSection';
import FAQSection from './components/mobile/FAQSection/FAQSection';
import useIntroFieldScroll from './hooks/useIntroFieldScroll';

interface ClubIntroEditTabMobileProps {
  introDescription: string;
  setIntroDescription: (v: string) => void;
  activityDescription: string;
  setActivityDescription: (v: string) => void;
  awards: Award[];
  setAwards: (awards: Award[]) => void;
  idealCandidate: IdealCandidate;
  setIdealCandidate: (v: IdealCandidate) => void;
  benefits: string;
  setBenefits: (v: string) => void;
  faqs: FAQ[];
  setFaqs: (v: FAQ[]) => void;
  isDirty: boolean;
  handleUpdateClub: () => void;
  handleUpdateClubWithAwards: (awards: Award[]) => void;
}

type ActivePage = 'main' | 'award';

const ClubIntroEditTabMobile = ({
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
  isDirty,
  handleUpdateClub,
  handleUpdateClubWithAwards,
}: ClubIntroEditTabMobileProps) => {
  const navigate = useNavigate();
  const [activePage, setActivePage] = useState<ActivePage>('main');
  const { containerRef, actionsRef } = useIntroFieldScroll(
    activePage === 'main',
  );
  const savedScrollY = useRef(0);

  useEffect(() => {
    if (activePage === 'main') {
      window.scrollTo({ top: savedScrollY.current, behavior: 'instant' });
      window.dispatchEvent(new Event('scroll'));
    }
  }, [activePage]);

  const handleNavigateToAward = () => {
    savedScrollY.current = window.scrollY;
    setActivePage('award');
  };

  const handleIdealCandidateChange = (value: string) =>
    setIdealCandidate({ ...idealCandidate, content: value });

  if (activePage === 'award') {
    return (
      <AwardEditPage
        initialAwards={awards}
        onSave={setAwards}
        onSaveToServer={handleUpdateClubWithAwards}
        onBack={() => setActivePage('main')}
      />
    );
  }

  return (
    <>
      <Styled.MobileContainer ref={containerRef}>
        <WebviewTopBar
          title='상세 정보 수정'
          onBack={() => navigate('/admin')}
        />

        <Styled.FormSection>
          <Styled.PageTitle>동아리 상세 정보를 입력해주세요</Styled.PageTitle>
          <Styled.PageSubtitle>
            지원자가 가장 먼저 확인하는 소개글이에요
          </Styled.PageSubtitle>

          <Styled.FieldList>
            <CustomTextArea
              variant='semantic'
              autoGrowMode='mirror'
              label='동아리를 소개할게요'
              name='introDescription'
              value={introDescription}
              onChange={(e) => setIntroDescription(e.target.value)}
              placeholder={INTRO_DESCRIPTION_PLACEHOLDER}
              maxLength={INTRO_DESCRIPTION_MAX}
              showMaxChar
              showClearButton
              onClear={() => setIntroDescription('')}
            />

            <CustomTextArea
              variant='semantic'
              autoGrowMode='mirror'
              label='이런 활동을 해요'
              name='activityDescription'
              value={activityDescription}
              onChange={(e) => setActivityDescription(e.target.value)}
              placeholder={ACTIVITY_DESCRIPTION_PLACEHOLDER}
              maxLength={ACTIVITY_DESCRIPTION_MAX}
              showMaxChar
              showClearButton
              onClear={() => setActivityDescription('')}
            />

            <AwardSection awards={awards} onNavigate={handleNavigateToAward} />

            <CustomTextArea
              variant='semantic'
              autoGrowMode='mirror'
              label='이런 사람이 오면 좋아요'
              name='idealCandidate.content'
              value={idealCandidate.content}
              onChange={(e) => handleIdealCandidateChange(e.target.value)}
              placeholder={IDEAL_CANDIDATE_PLACEHOLDER}
              maxLength={IDEAL_CANDIDATE_MAX}
              showMaxChar
              showClearButton
              onClear={() => handleIdealCandidateChange('')}
            />

            <CustomTextArea
              variant='semantic'
              autoGrowMode='mirror'
              label='부원이 되면 이런 혜택이 있어요'
              name='benefits'
              value={benefits}
              onChange={(e) => setBenefits(e.target.value)}
              placeholder={BENEFITS_PLACEHOLDER}
              maxLength={BENEFITS_MAX}
              showMaxChar
              showClearButton
              onClear={() => setBenefits('')}
            />

            <FAQSection faqs={faqs} onChange={setFaqs} />
            <ContactLink />
          </Styled.FieldList>
        </Styled.FormSection>
      </Styled.MobileContainer>

      <FixedBottomButtonArea
        ref={actionsRef}
        variant='save'
        onClick={handleUpdateClub}
        disabled={!isDirty}
      >
        저장하기
      </FixedBottomButtonArea>
    </>
  );
};

export default ClubIntroEditTabMobile;

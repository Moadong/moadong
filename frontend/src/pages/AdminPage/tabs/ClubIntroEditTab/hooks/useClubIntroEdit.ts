import {
  ACTIVITY_DESCRIPTION_MAX,
  BENEFITS_MAX,
  IDEAL_CANDIDATE_MAX,
  INTRO_DESCRIPTION_MAX,
} from '@/constants/adminFieldLimits';
import { ADMIN_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useClubInfoDraft from '@/pages/AdminPage/hooks/useClubInfoDraft';
import type { Award, FAQ, IdealCandidate } from '@/types/club';
import { fieldLimit } from '../utils/fieldLimit';

const useClubIntroEdit = () => {
  const trackEvent = useMixpanelTrack();
  const {
    draft,
    saved,
    submit,
    edit,
    isDirty,
    saveLabel,
    retryingAwards,
    hasConflict,
    isPending,
    conflict,
    isLocked,
    resume,
    setSubpageOpen,
    clubDetail,
  } = useClubInfoDraft();

  // 저장 전에는 삭제한 분량을 다시 입력할 수 있어야 한다. 서버와 동일한 UTF-16 길이를 쓴다.
  const fieldLimits = {
    introDescription: fieldLimit(
      INTRO_DESCRIPTION_MAX,
      saved.introDescription,
      draft.introDescription,
    ),
    activityDescription: fieldLimit(
      ACTIVITY_DESCRIPTION_MAX,
      saved.activityDescription,
      draft.activityDescription,
    ),
    idealCandidate: fieldLimit(
      IDEAL_CANDIDATE_MAX,
      saved.candidateContent,
      draft.candidateContent,
    ),
    benefits: fieldLimit(BENEFITS_MAX, saved.benefits, draft.benefits),
  };

  const handleUpdateClub = () => {
    if (
      !hasConflict &&
      !retryingAwards &&
      Object.values(fieldLimits).some((field) => field.isError)
    ) {
      alert('글자 수를 초과한 항목을 줄인 뒤 다시 저장해주세요.');
      return;
    }
    trackEvent(ADMIN_EVENT.CLUB_UPDATE_BUTTON_CLICKED, { section: 'intro' });
    submit('동아리 상세 정보 수정에 실패했습니다: ', undefined, () =>
      alert('동아리 상세 정보가 성공적으로 수정되었습니다.'),
    );
  };

  return {
    fieldLimits,
    introDescription: draft.introDescription,
    setIntroDescription: (introDescription: string) =>
      edit({ introDescription }),
    activityDescription: draft.activityDescription,
    setActivityDescription: (activityDescription: string) =>
      edit({ activityDescription }),
    awards: draft.awards,
    setAwards: (awards: Award[]) => edit({ awards }),
    idealCandidate: {
      tags: clubDetail?.description?.idealCandidate?.tags ?? [],
      content: draft.candidateContent,
    },
    setIdealCandidate: ({ content }: IdealCandidate) =>
      edit({ candidateContent: content }),
    benefits: draft.benefits,
    setBenefits: (benefits: string) => edit({ benefits }),
    faqs: draft.faqs,
    setFaqs: (faqs: FAQ[]) =>
      edit({
        faqs: faqs.map(({ question, answer }) => ({ question, answer })),
      }),
    isDirty,
    saveLabel,
    isPending,
    conflict,
    isLocked,
    resume,
    setSubpageOpen,
    handleUpdateClub,
    handleUpdateClubWithAwards: (awards: Award[]) =>
      submit('수상 내역 수정에 실패했습니다: ', { awards }),
  };
};
export default useClubIntroEdit;

import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  ACTIVITY_DESCRIPTION_MAX,
  BENEFITS_MAX,
  IDEAL_CANDIDATE_MAX,
  INTRO_DESCRIPTION_MAX,
} from '@/constants/adminFieldLimits';
import { ADMIN_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useUpdateClubDetail } from '@/hooks/Queries/useClub';
import { EMPTY_CLUB_DESCRIPTION } from '@/pages/AdminPage/constants/emptyClubDescription';
import {
  Award,
  ClubDetail,
  DetailedDescription,
  FAQ,
  IdealCandidate,
} from '@/types/club';
import { fieldLimit } from '../utils/fieldLimit';

const useClubIntroEdit = () => {
  const trackEvent = useMixpanelTrack();
  const clubDetail = useOutletContext<ClubDetail | null>();
  const { mutate: updateClub, isPending } = useUpdateClubDetail(clubDetail?.id);
  const description = clubDetail?.description ?? EMPTY_CLUB_DESCRIPTION;
  const [lastDescription, setLastDescription] = useState(description);
  const [saved, setSaved] = useState(description);
  const [draft, setDraft] = useState(description);

  const isDirty =
    draft !== saved && JSON.stringify(draft) !== JSON.stringify(saved);

  if (lastDescription !== description) {
    // 편집 중 건너뛴 응답은 초안을 원복해도 다시 적용하지 않는다.
    setLastDescription(description);
    if (!isDirty && !isPending) {
      setSaved(description);
      setDraft(description);
    }
  }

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
      saved.idealCandidate?.content,
      draft.idealCandidate?.content,
    ),
    benefits: fieldLimit(BENEFITS_MAX, saved.benefits, draft.benefits),
  };

  const edit = (changes: Partial<DetailedDescription>) =>
    setDraft((prev) => ({ ...prev, ...changes }));

  const save = (newAwards?: Award[]) => {
    if (!clubDetail?.id) {
      alert('클럽 정보가 로드되지 않았습니다.');
      return;
    }
    if (isPending) return;
    if (Object.values(fieldLimits).some((field) => field.isError)) {
      alert('글자 수를 초과한 항목을 줄인 뒤 다시 저장해주세요.');
      return;
    }

    if (!newAwards) {
      trackEvent(ADMIN_EVENT.CLUB_UPDATE_BUTTON_CLICKED, { section: 'intro' });
    }

    // 모바일 수상 저장도 소개 전체를 전송한다. 요청 후 입력한 내용은 draft에 남긴다.
    const submitted = newAwards ? { ...draft, awards: newAwards } : draft;
    updateClub(
      {
        name: clubDetail.name,
        category: clubDetail.category,
        division: clubDetail.division,
        tags: clubDetail.tags,
        introduction: clubDetail.introduction,
        presidentName: clubDetail.presidentName,
        presidentPhoneNumber: clubDetail.presidentPhoneNumber,
        socialLinks: clubDetail.socialLinks,
        description: submitted,
      },
      {
        onSuccess: () => {
          setSaved(submitted);
          if (!newAwards)
            alert('동아리 상세 정보가 성공적으로 수정되었습니다.');
        },
        onError: (error) => {
          const target = newAwards ? '수상 내역' : '동아리 상세 정보';
          alert(`${target} 수정에 실패했습니다: ${error.message}`);
        },
      },
    );
  };

  return {
    fieldLimits,
    // 입력란에만 빈 값을 제공해 수정하지 않은 null 필드도 저장할 때 보존한다.
    introDescription: draft.introDescription ?? '',
    setIntroDescription: (introDescription: string) =>
      edit({ introDescription }),
    activityDescription: draft.activityDescription ?? '',
    setActivityDescription: (activityDescription: string) =>
      edit({ activityDescription }),
    awards: draft.awards ?? [],
    setAwards: (awards: Award[]) => edit({ awards }),
    idealCandidate: {
      ...(draft.idealCandidate ?? EMPTY_CLUB_DESCRIPTION.idealCandidate),
      content: draft.idealCandidate?.content ?? '',
    },
    setIdealCandidate: (idealCandidate: IdealCandidate) =>
      edit({ idealCandidate }),
    benefits: draft.benefits ?? '',
    setBenefits: (benefits: string) => edit({ benefits }),
    faqs: draft.faqs ?? [],
    setFaqs: (faqs: FAQ[]) => edit({ faqs }),
    isDirty,
    isPending,
    handleUpdateClub: () => save(),
    handleUpdateClubWithAwards: save,
  };
};

export default useClubIntroEdit;

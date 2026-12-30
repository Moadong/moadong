import type { SetStateAction } from 'react';
import { ADMIN_EVENT, PAGE_VIEW } from '@/constants/eventName';
import { requestFeedbackPrompt } from '@/feedbackPrompt/feedbackPromptController';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import useClubInfoDraft from '@/pages/AdminPage/hooks/useClubInfoDraft';
import { TAG_COLORS } from '@/styles/clubTags';
import { SNSPlatform } from '@/types/club';
import { createUuid } from '@/utils/createUuid';
import { validateSocialLink } from '@/utils/validateSocialLink';

const DIVISION_LABELS: Record<string, string> = {
  중동: '중앙동아리',
  과동: '과동아리',
};

export const divisions = [
  {
    value: '중동',
    label: DIVISION_LABELS['중동'],
    color: TAG_COLORS['중동'],
  },
  {
    value: '과동',
    label: DIVISION_LABELS['과동'],
    color: TAG_COLORS['과동'],
  },
];

export const categories = [
  { value: '봉사', label: '봉사', color: TAG_COLORS['봉사'] },
  { value: '종교', label: '종교', color: TAG_COLORS['종교'] },
  { value: '취미교양', label: '취미교양', color: TAG_COLORS['취미교양'] },
  { value: '학술', label: '학술', color: TAG_COLORS['학술'] },
  { value: '운동', label: '운동', color: TAG_COLORS['운동'] },
  { value: '공연', label: '공연', color: TAG_COLORS['공연'] },
];

export const EDITABLE_SNS_PLATFORMS = ['instagram', 'youtube'] as const;

const useClubInfoEdit = () => {
  const trackEvent = useMixpanelTrack();
  useTrackPageView(PAGE_VIEW.CLUB_INFO_EDIT_PAGE);
  const {
    clubDetail,
    draft,
    saved,
    edit,
    submit,
    isDirty,
    saveLabel,
    hasConflict,
    isPending,
    conflict,
    setSubpageOpen,
  } = useClubInfoDraft();
  const socialLinks = {
    instagram: draft.instagram,
    youtube: draft.youtube,
    x: clubDetail?.socialLinks?.x ?? '',
  };
  const snsErrors = {
    instagram:
      draft.instagram === saved.instagram
        ? ''
        : validateSocialLink('instagram', draft.instagram),
    youtube:
      draft.youtube === saved.youtube
        ? ''
        : validateSocialLink('youtube', draft.youtube),
  };
  const handleUpdateClub = () => {
    trackEvent(ADMIN_EVENT.CLUB_UPDATE_BUTTON_CLICKED, { section: 'info' });
    if (!hasConflict && Object.values(snsErrors).some(Boolean)) {
      alert('SNS 링크에 오류가 있어요. 수정 후 다시 시도해주세요!');
      return;
    }
    submit('동아리 정보 수정에 실패했습니다: ', undefined, () => {
      alert('동아리 정보가 성공적으로 수정되었습니다.');
      if (clubDetail)
        void requestFeedbackPrompt({
          eventId: createUuid(),
          triggerType: 'ADMIN_CLUB_INFO_UPDATED',
          clubId: clubDetail.id,
          sourcePath: window.location.pathname,
          accessToken: localStorage.getItem('accessToken') ?? undefined,
        });
    });
  };
  return {
    clubDetail,
    clubName: draft.name,
    setClubName: (name: string) => edit({ name }),
    introduction: draft.introduction,
    setIntroduction: (introduction: string) => edit({ introduction }),
    selectedDivision: draft.division,
    setSelectedDivision: (division: string) => edit({ division }),
    selectedCategory: draft.category,
    setSelectedCategory: (category: string) => edit({ category }),
    clubTags: [
      ...draft.tags,
      ...Array<string>(Math.max(0, 2 - draft.tags.length)).fill(''),
    ],
    setClubTags: (tags: string[]) => edit({ tags }),
    socialLinks,
    snsErrors,
    setSocialLinks: (value: SetStateAction<Record<SNSPlatform, string>>) => {
      const { instagram, youtube } =
        typeof value === 'function' ? value(socialLinks) : value;
      edit({ instagram, youtube });
    },
    handleSocialLinkChange: (
      key: (typeof EDITABLE_SNS_PLATFORMS)[number],
      value: string,
    ) => edit({ [key]: value }),
    handleUpdateClub,
    handleUpdateClubWithLinks: (
      links: Pick<typeof socialLinks, 'instagram' | 'youtube'>,
    ) =>
      submit('링크 저장에 실패했습니다: ', {
        instagram: links.instagram,
        youtube: links.youtube,
      }),
    handleUpdateClubWithTags: (tags: string[]) =>
      submit('자유태그 저장에 실패했습니다: ', { tags }),
    isDirty,
    saveLabel,
    isPending,
    conflict,
    setSubpageOpen,
  };
};
export default useClubInfoEdit;

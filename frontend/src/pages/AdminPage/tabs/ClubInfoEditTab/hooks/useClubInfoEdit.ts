import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ADMIN_EVENT, PAGE_VIEW } from '@/constants/eventName';
import { requestFeedbackPrompt } from '@/feedbackPrompt/feedbackPromptController';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import { useUpdateClubDetail } from '@/hooks/Queries/useClub';
import { EMPTY_CLUB_DESCRIPTION } from '@/pages/AdminPage/constants/emptyClubDescription';
import { TAG_COLORS } from '@/styles/clubTags';
import { ClubDetail, SNSPlatform } from '@/types/club';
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

// 관리자가 편집하는 SNS. X는 상세 페이지에 노출되지 않아 입력란을 두지 않는다.
// 이미 저장된 x 값은 socialLinks 상태에 남아 저장 시 그대로 전송된다.
export const EDITABLE_SNS_PLATFORMS: SNSPlatform[] = ['instagram', 'youtube'];

interface InitialValues {
  clubName: string;
  introduction: string;
  selectedDivision: string;
  selectedCategory: string;
  clubTags: string[];
  socialLinks: Record<SNSPlatform, string>;
}

const useClubInfoEdit = () => {
  const trackEvent = useMixpanelTrack();
  useTrackPageView(PAGE_VIEW.CLUB_INFO_EDIT_PAGE);

  const clubDetail = useOutletContext<ClubDetail | null>();
  const { mutate: updateClub } = useUpdateClubDetail(clubDetail?.id);
  const description = clubDetail?.description ?? EMPTY_CLUB_DESCRIPTION;

  const [initialValues, setInitialValues] = useState<InitialValues | null>(
    null,
  );

  const [clubName, setClubName] = useState('');
  const [clubPresidentName, setClubPresidentName] = useState('');
  const [telephoneNumber, setTelephoneNumber] = useState('');
  const [introduction, setIntroduction] = useState('');
  const [selectedDivision, setSelectedDivision] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [clubTags, setClubTags] = useState<string[]>(() => ['', '']);
  const [socialLinks, setSocialLinks] = useState<Record<SNSPlatform, string>>({
    instagram: '',
    youtube: '',
    x: '',
  });

  const [snsErrors, setSnsErrors] = useState<Record<SNSPlatform, string>>({
    instagram: '',
    youtube: '',
    x: '',
  });

  const isDirty =
    initialValues !== null &&
    (clubName !== initialValues.clubName ||
      introduction !== initialValues.introduction ||
      selectedDivision !== initialValues.selectedDivision ||
      selectedCategory !== initialValues.selectedCategory ||
      clubTags.join(',') !== initialValues.clubTags.join(',') ||
      socialLinks.instagram !== initialValues.socialLinks.instagram ||
      socialLinks.youtube !== initialValues.socialLinks.youtube ||
      socialLinks.x !== initialValues.socialLinks.x);

  useEffect(() => {
    // 배너/로고 업로드 등으로 clubDetail이 refetch돼도, 편집 중(isDirty)이면
    // 서버 값으로 덮어쓰지 않는다. (미저장 입력 유실 방지)
    if (clubDetail && !isDirty) {
      const tags =
        clubDetail.tags.length >= 2
          ? clubDetail.tags
          : [...clubDetail.tags, ''];
      const links = {
        instagram: clubDetail.socialLinks?.instagram || '',
        youtube: clubDetail.socialLinks?.youtube || '',
        x: clubDetail.socialLinks?.x || '',
      };

      setClubName(clubDetail.name);
      setClubPresidentName(clubDetail.presidentName);
      setTelephoneNumber(clubDetail.presidentPhoneNumber);
      setIntroduction(clubDetail.introduction);
      setSelectedDivision(clubDetail.division);
      setSelectedCategory(clubDetail.category);
      setClubTags(tags);
      setSocialLinks(links);

      setInitialValues({
        clubName: clubDetail.name,
        introduction: clubDetail.introduction,
        selectedDivision: clubDetail.division,
        selectedCategory: clubDetail.category,
        clubTags: tags,
        socialLinks: links,
      });
    }
    // isDirty는 의도적으로 deps에서 제외한다 — clubDetail이 refetch되는 시점의
    // 현재 편집 상태만 확인하면 되고, deps에 넣으면 재동기화 루프가 생긴다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubDetail]);

  const handleSocialLinkChange = (key: SNSPlatform, value: string) => {
    const errorMsg = validateSocialLink(key, value);
    setSnsErrors((prev) => ({ ...prev, [key]: errorMsg }));
    setSocialLinks((prev) => ({ ...prev, [key]: value }));
  };

  const handleUpdateClub = () => {
    trackEvent(ADMIN_EVENT.CLUB_UPDATE_BUTTON_CLICKED, { section: 'info' });

    if (!clubDetail || !clubDetail.id) {
      alert('클럽 정보가 로드되지 않았습니다.');
      console.error(
        '[ERROR] clubDetail or clubDetail.id is undefined:',
        clubDetail,
      );
      return;
    }

    const hasSnsErrors = Object.values(snsErrors).some((error) => error !== '');
    if (hasSnsErrors) {
      alert('SNS 링크에 오류가 있어요. 수정 후 다시 시도해주세요!');
      return;
    }

    const updatedData = {
      id: clubDetail.id,
      name: clubName,
      category: selectedCategory,
      division: selectedDivision,
      tags: clubTags,
      introduction: introduction,
      presidentName: clubPresidentName,
      presidentPhoneNumber: telephoneNumber,
      socialLinks: socialLinks,
      description,
    };

    updateClub(updatedData, {
      onSuccess: () => {
        alert('동아리 정보가 성공적으로 수정되었습니다.');
        void requestFeedbackPrompt({
          eventId: createUuid(),
          triggerType: 'ADMIN_CLUB_INFO_UPDATED',
          clubId: clubDetail.id,
          sourcePath: window.location.pathname,
          accessToken: localStorage.getItem('accessToken') ?? undefined,
        });
        setInitialValues({
          clubName,
          introduction,
          selectedDivision,
          selectedCategory,
          clubTags,
          socialLinks,
        });
      },
      onError: (error) => {
        alert(`동아리 정보 수정에 실패했습니다: ${error.message}`);
      },
    });
  };

  const handleUpdateClubWithLinks = (newLinks: {
    instagram: string;
    youtube: string;
  }) => {
    if (!clubDetail || !clubDetail.id) return;

    const mergedLinks = { ...socialLinks, ...newLinks };

    updateClub(
      {
        id: clubDetail.id,
        name: clubName,
        category: selectedCategory,
        division: selectedDivision,
        tags: clubTags,
        introduction: introduction,
        presidentName: clubPresidentName,
        presidentPhoneNumber: telephoneNumber,
        socialLinks: mergedLinks,
        description,
      },
      {
        onSuccess: () => {
          setInitialValues((prev) =>
            prev ? { ...prev, socialLinks: mergedLinks } : null,
          );
        },
        onError: (error) => {
          alert(`링크 저장에 실패했습니다: ${error.message}`);
        },
      },
    );
  };

  const handleUpdateClubWithTags = (newTags: string[]) => {
    if (!clubDetail || !clubDetail.id) return;

    updateClub(
      {
        id: clubDetail.id,
        name: clubName,
        category: selectedCategory,
        division: selectedDivision,
        tags: newTags,
        introduction: introduction,
        presidentName: clubPresidentName,
        presidentPhoneNumber: telephoneNumber,
        socialLinks: socialLinks,
        description,
      },
      {
        onSuccess: () => {
          setInitialValues((prev) =>
            prev ? { ...prev, clubTags: newTags } : null,
          );
        },
        onError: (error) => {
          alert(`자유태그 저장에 실패했습니다: ${error.message}`);
        },
      },
    );
  };

  return {
    clubDetail,
    clubName,
    setClubName,
    clubPresidentName,
    setClubPresidentName,
    telephoneNumber,
    setTelephoneNumber,
    introduction,
    setIntroduction,
    selectedDivision,
    setSelectedDivision,
    selectedCategory,
    setSelectedCategory,
    clubTags,
    setClubTags,
    socialLinks,
    setSocialLinks,
    snsErrors,
    setSnsErrors,
    handleSocialLinkChange,
    handleUpdateClub,
    handleUpdateClubWithLinks,
    handleUpdateClubWithTags,
    isDirty,
  };
};

export default useClubInfoEdit;

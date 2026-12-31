import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FixedBottomButtonArea from '@/components/common/FixedBottomButtonArea/FixedBottomButtonArea';
import WebviewTopBar from '@/components/common/WebviewTopBar/WebviewTopBar';
import {
  CLUB_INTRODUCTION_MAX,
  CLUB_NAME_MAX,
} from '@/constants/adminFieldLimits';
import {
  CLUB_INTRODUCTION_PLACEHOLDER,
  CLUB_NAME_PLACEHOLDER,
} from '@/constants/adminFieldPlaceholders';
import { ADMIN_EVENT, INPUT_FIELD } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { TAG_COLORS } from '@/styles/clubTags';
import { colors } from '@/styles/theme/colors';
import { ClubDetail, SNSPlatform } from '@/types/club';
import * as Styled from './ClubInfoEditTabMobile.styles';
import DivisionField from './components/DivisionField/DivisionField';
import EditField from './components/mobile/EditField/EditField';
import FreeTagEditPage from './components/mobile/FreeTagEditPage/FreeTagEditPage';
import LinkEditPage from './components/mobile/LinkEditPage/LinkEditPage';
import MobileBannerSection from './components/mobile/MobileBannerSection/MobileBannerSection';
import NavField from './components/mobile/NavField/NavField';
import TextField from './components/mobile/TextField/TextField';
import { categories, EDITABLE_SNS_PLATFORMS } from './hooks/useClubInfoEdit';

interface ClubInfoEditTabMobileProps {
  clubDetail: ClubDetail | null;
  clubName: string;
  setClubName: (v: string) => void;
  introduction: string;
  setIntroduction: (v: string) => void;
  savedDivision: string;
  selectedDivision: string;
  setSelectedDivision: (v: string) => void;
  selectedCategory: string;
  setSelectedCategory: (v: string) => void;
  clubTags: string[];
  setClubTags: (tags: string[]) => void;
  socialLinks: Record<SNSPlatform, string>;
  onSocialLinksChange: (links: { instagram: string; youtube: string }) => void;
  handleUpdateClub: () => void;
  handleUpdateClubWithLinks: (links: {
    instagram: string;
    youtube: string;
  }) => void;
  handleUpdateClubWithTags: (newTags: string[]) => void;
  isDirty: boolean;
  isPending: boolean;
  saveLabel: string;
  setSubpageOpen: (value: boolean) => void;
}

type ActivePage = 'main' | 'freeTags' | 'links';

const ClubInfoEditTabMobile = ({
  clubDetail,
  clubName,
  setClubName,
  introduction,
  setIntroduction,
  savedDivision,
  selectedDivision,
  setSelectedDivision,
  selectedCategory,
  setSelectedCategory,
  clubTags,
  setClubTags,
  socialLinks,
  onSocialLinksChange,
  handleUpdateClub,
  handleUpdateClubWithLinks,
  handleUpdateClubWithTags,
  isDirty,
  isPending,
  saveLabel,
  setSubpageOpen,
}: ClubInfoEditTabMobileProps) => {
  const navigate = useNavigate();
  const trackEvent = useMixpanelTrack();
  const [activePage, setActivePage] = useState<ActivePage>('main');

  const bannerColor = TAG_COLORS[selectedCategory] || colors.gray[400];
  const snsLinkCount = EDITABLE_SNS_PLATFORMS.filter(
    (key) => socialLinks[key].trim() !== '',
  ).length;
  const filledTags = clubTags.filter((t) => t.trim() !== '');

  if (activePage === 'freeTags') {
    return (
      <FreeTagEditPage
        initialTags={clubTags}
        onSave={setClubTags}
        onSaveToServer={handleUpdateClubWithTags}
        onBack={() => {
          setSubpageOpen(false);
          setActivePage('main');
        }}
      />
    );
  }

  if (activePage === 'links') {
    return (
      <LinkEditPage
        initialLinks={{
          instagram: socialLinks.instagram,
          youtube: socialLinks.youtube,
        }}
        onSave={onSocialLinksChange}
        onSaveToServer={handleUpdateClubWithLinks}
        onBack={() => {
          setSubpageOpen(false);
          setActivePage('main');
        }}
      />
    );
  }

  return (
    <>
      <Styled.MobileContainer>
        <WebviewTopBar
          title='기본 정보 수정'
          onBack={() => navigate('/admin')}
        />
        <MobileBannerSection
          coverUrl={clubDetail?.cover}
          logoUrl={clubDetail?.logo}
          bannerColor={bannerColor}
        />

        <Styled.FormSection>
          <TextField
            label='동아리명'
            placeholder={CLUB_NAME_PLACEHOLDER}
            value={clubName}
            maxLength={CLUB_NAME_MAX}
            onChange={setClubName}
            onClear={() =>
              trackEvent(ADMIN_EVENT.INPUT_CLEARED, {
                field: INPUT_FIELD.CLUB_NAME,
              })
            }
          />

          <TextField
            label='동아리소개'
            placeholder={CLUB_INTRODUCTION_PLACEHOLDER}
            value={introduction}
            maxLength={CLUB_INTRODUCTION_MAX}
            onChange={setIntroduction}
            onClear={() =>
              trackEvent(ADMIN_EVENT.INPUT_CLEARED, {
                field: INPUT_FIELD.CLUB_INTRODUCTION,
              })
            }
          />

          <DivisionField
            mobile
            value={selectedDivision}
            savedDivision={savedDivision}
            isPending={isPending}
            onChange={setSelectedDivision}
          />

          <EditField label='분과'>
            <Styled.TagList>
              {categories.map((tag) => (
                <Styled.TagPill
                  key={tag.value}
                  $isSelected={selectedCategory === tag.value}
                  $color={tag.color}
                  onClick={() => setSelectedCategory(tag.value)}
                >
                  {tag.label}
                </Styled.TagPill>
              ))}
            </Styled.TagList>
          </EditField>

          <NavField
            disabled={isPending}
            label='자유태그 (5자이내)'
            onNavigate={() => {
              setSubpageOpen(true);
              trackEvent(ADMIN_EVENT.ADMIN_TAB_CLICKED, {
                tab_name: '자유태그',
              });
              setActivePage('freeTags');
            }}
          >
            {filledTags.length > 0 ? (
              <Styled.TagList>
                {filledTags.map((tag, i) => (
                  <Styled.FreeTagPill key={i}>{`#${tag}`}</Styled.FreeTagPill>
                ))}
              </Styled.TagList>
            ) : (
              <Styled.NavFieldContent>없음</Styled.NavFieldContent>
            )}
          </NavField>

          <NavField
            disabled={isPending}
            label='링크 추가'
            onNavigate={() => {
              setSubpageOpen(true);
              trackEvent(ADMIN_EVENT.ADMIN_TAB_CLICKED, {
                tab_name: '링크 추가',
              });
              setActivePage('links');
            }}
          >
            {snsLinkCount > 0 ? (
              <Styled.CountText>{snsLinkCount}</Styled.CountText>
            ) : (
              <Styled.NavFieldContent>없음</Styled.NavFieldContent>
            )}
          </NavField>
        </Styled.FormSection>
      </Styled.MobileContainer>

      <FixedBottomButtonArea
        variant='save'
        onClick={handleUpdateClub}
        disabled={!isDirty || isPending}
      >
        {saveLabel}
      </FixedBottomButtonArea>
    </>
  );
};

export default ClubInfoEditTabMobile;

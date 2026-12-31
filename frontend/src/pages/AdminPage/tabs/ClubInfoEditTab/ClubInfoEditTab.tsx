import Button from '@/components/common/Button/Button';
import ClubConflictDialog from '@/components/common/ClubConflictDialog/ClubConflictDialog';
import ClubSessionDialog from '@/components/common/ClubSessionDialog/ClubSessionDialog';
import InputField from '@/components/common/InputField/InputField';
import {
  CLUB_INTRODUCTION_MAX,
  CLUB_NAME_MAX,
} from '@/constants/adminFieldLimits';
import {
  CLUB_INTRODUCTION_PLACEHOLDER,
  CLUB_NAME_PLACEHOLDER,
} from '@/constants/adminFieldPlaceholders';
import { ADMIN_EVENT, INPUT_FIELD } from '@/constants/eventName';
import { SNS_CONFIG } from '@/constants/snsConfig';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useDevice from '@/hooks/useDevice';
import ClubCoverEditor from '@/pages/AdminPage/components/ClubCoverEditor/ClubCoverEditor';
import ClubLogoEditor from '@/pages/AdminPage/components/ClubLogoEditor/ClubLogoEditor';
import { ContentSection } from '@/pages/AdminPage/components/ContentSection/ContentSection';
import ClubInfoEditTabMobile from '@/pages/AdminPage/tabs/ClubInfoEditTab/ClubInfoEditTabMobile';
import MakeTags from '@/pages/AdminPage/tabs/ClubInfoEditTab/components/desktop/MakeTags/MakeTags';
import SelectTags from '@/pages/AdminPage/tabs/ClubInfoEditTab/components/desktop/SelectTags/SelectTags';
import * as Styled from './ClubInfoEditTab.styles';
import DivisionField from './components/DivisionField/DivisionField';
import useClubInfoEdit, {
  categories,
  EDITABLE_SNS_PLATFORMS,
} from './hooks/useClubInfoEdit';

const ClubInfoEditTab = () => {
  const { isMobile, isTablet } = useDevice();
  const trackEvent = useMixpanelTrack();
  const {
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
    setSocialLinks,
    snsErrors,
    conflict,
    isLocked,
    resume,
    isPending,
    saveLabel,
    setSubpageOpen,
    handleSocialLinkChange,
    handleUpdateClub,
    handleUpdateClubWithLinks,
    handleUpdateClubWithTags,
    isDirty,
  } = useClubInfoEdit();

  const conflictDialog = isLocked ? (
    <ClubSessionDialog resume={resume} />
  ) : (
    conflict && <ClubConflictDialog {...conflict} />
  );

  if (isMobile || isTablet) {
    return (
      <>
        {conflictDialog}
        <ClubInfoEditTabMobile
          saveLabel={saveLabel}
          isPending={isPending}
          setSubpageOpen={setSubpageOpen}
          clubDetail={clubDetail}
          clubName={clubName}
          setClubName={setClubName}
          introduction={introduction}
          setIntroduction={setIntroduction}
          savedDivision={savedDivision}
          selectedDivision={selectedDivision}
          setSelectedDivision={setSelectedDivision}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          clubTags={clubTags}
          setClubTags={setClubTags}
          socialLinks={socialLinks}
          onSocialLinksChange={(links) =>
            setSocialLinks((prev) => ({ ...prev, ...links }))
          }
          handleUpdateClub={handleUpdateClub}
          handleUpdateClubWithLinks={handleUpdateClubWithLinks}
          handleUpdateClubWithTags={handleUpdateClubWithTags}
          isDirty={isDirty}
        />
      </>
    );
  }

  return (
    <Styled.Container>
      {conflictDialog}
      <ContentSection>
        <ContentSection.Header
          title='기본 정보 수정'
          action={
            <Button
              width='135px'
              animated
              disabled={!isDirty || isPending}
              onClick={handleUpdateClub}
            >
              {saveLabel}
            </Button>
          }
        />

        <ContentSection.Body>
          <ClubLogoEditor clubLogo={clubDetail?.logo} />
          <ClubCoverEditor coverImage={clubDetail?.cover} />
          <InputField
            label='동아리명'
            placeholder={CLUB_NAME_PLACEHOLDER}
            value={clubName}
            onChange={(e) => setClubName(e.target.value)}
            onClear={() => {
              trackEvent(ADMIN_EVENT.INPUT_CLEARED, {
                field: INPUT_FIELD.CLUB_NAME,
              });
              setClubName('');
            }}
            width='50%'
            maxLength={CLUB_NAME_MAX}
            showMaxChar={true}
          />

          <InputField
            label='한줄소개'
            placeholder={CLUB_INTRODUCTION_PLACEHOLDER}
            type='text'
            maxLength={CLUB_INTRODUCTION_MAX}
            showMaxChar={true}
            value={introduction}
            onChange={(e) => setIntroduction(e.target.value)}
            onClear={() => {
              trackEvent(ADMIN_EVENT.INPUT_CLEARED, {
                field: INPUT_FIELD.CLUB_INTRODUCTION,
              });
              setIntroduction('');
            }}
          />

          <DivisionField
            value={selectedDivision}
            savedDivision={savedDivision}
            isPending={isPending}
            onChange={setSelectedDivision}
          />

          <SelectTags
            label='분과'
            tags={categories}
            selected={selectedCategory}
            onChange={setSelectedCategory}
          />

          <MakeTags value={clubTags} onChange={setClubTags} />
        </ContentSection.Body>
      </ContentSection>

      <ContentSection>
        <ContentSection.Header title='인스타그램·유튜브 링크' />

        <ContentSection.Body>
          {EDITABLE_SNS_PLATFORMS.map((key) => {
            const { label, placeholder } = SNS_CONFIG[key];

            return (
              <Styled.SNSRow key={key}>
                <Styled.SNSLabel>{label}</Styled.SNSLabel>
                <InputField
                  placeholder={placeholder}
                  value={socialLinks[key]}
                  onChange={(e) => handleSocialLinkChange(key, e.target.value)}
                  onClear={() => {
                    trackEvent(ADMIN_EVENT.INPUT_CLEARED, {
                      field: INPUT_FIELD.CLUB_SNS_LINK,
                      sns_platform: label,
                    });
                    setSocialLinks((prev) => ({ ...prev, [key]: '' }));
                  }}
                  isError={snsErrors[key] !== ''}
                  helperText={snsErrors[key]}
                />
              </Styled.SNSRow>
            );
          })}
        </ContentSection.Body>
      </ContentSection>
    </Styled.Container>
  );
};

export default ClubInfoEditTab;

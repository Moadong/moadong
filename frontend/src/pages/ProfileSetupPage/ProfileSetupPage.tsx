import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { inStudentApp } from '@/apis/auth/appSession';
import LogoEditIcon from '@/assets/images/icons/logo_edit_icon.svg?react';
import RefreshIcon from '@/assets/images/icons/refresh_icon.svg?react';
import defaultProfileImage from '@/assets/images/logos/default_profile_image.svg';
import FixedBottomButtonArea from '@/components/common/FixedBottomButtonArea/FixedBottomButtonArea';
import Header from '@/components/common/Header/Header';
import InputField from '@/components/common/InputField/InputField';
import OutlinePillButton from '@/components/common/OutlinePillButton/OutlinePillButton';
import Spinner from '@/components/common/Spinner/Spinner';
import Toast from '@/components/common/Toast/Toast';
import WebviewTopBar from '@/components/common/WebviewTopBar/WebviewTopBar';
import { ALLOWED_IMAGE_TYPES, MAX_FILE_SIZE } from '@/constants/uploadLimit';
import {
  useDeleteProfileImage,
  useStudentProfile,
  useUpdateStudentProfile,
  useUploadProfileImage,
} from '@/hooks/Queries/useStudentProfile';
import useDevice from '@/hooks/useDevice';
import { colors } from '@/styles/theme/colors';
import generateNickname from '@/utils/generateOnboardingNickname';
import { requestNavigateBack } from '@/utils/webviewBridge';
import * as Styled from './ProfileSetupPage.styles';

const MAX_NICKNAME_LENGTH = 20;

const useProfilePageMode = (edit: boolean) => {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { isMobile, isTablet } = useDevice();
  const isSmallScreen = isMobile || isTablet;

  if (edit) {
    return {
      title: '프로필 편집',
      isCompactLayout: isSmallScreen || inStudentApp(),
      welcome: null,
      subtitle: null,
      photoCaption: '사진은 변경 즉시 반영돼요',
      nicknameHint: null,
      showMobilePhotoReset: true,
      onFinish: () => {
        if (state?.fromMenu) navigate(-1);
        else navigate('/menu', { replace: true });
      },
    };
  }

  return {
    title: '프로필 설정',
    isCompactLayout: isSmallScreen,
    welcome: (
      <>
        <Styled.PageTitleHighlight>모아동</Styled.PageTitleHighlight>에 오신 걸
        환영합니다!
      </>
    ),
    subtitle: '프로필 사진과 닉네임을 설정해보세요!',
    photoCaption: isSmallScreen
      ? '사진은 나중에 올려도 괜찮아요'
      : '사진은 나중에 올려도 괜찮아요. (JPG, PNG)',
    nicknameHint: '닉네임은 나중에 언제든 바꿀 수 있어요',
    showMobilePhotoReset: false,
    onFinish: () => {
      if (inStudentApp() && requestNavigateBack()) return;
      navigate('/', { replace: true });
    },
  };
};

const ProfileSetupPage = ({ edit = false }: { edit?: boolean }) => {
  const page = useProfilePageMode(edit);
  const [localNickname, setLocalNickname] = useState<string | undefined>(
    undefined,
  );
  const [suggestions, setSuggestions] = useState(() =>
    Array.from({ length: 3 }, generateNickname),
  );
  const [errorToast, setErrorToast] = useState('');
  const [localImageUrl, setLocalImageUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (localImageUrl) return () => URL.revokeObjectURL(localImageUrl);
  }, [localImageUrl]);

  const { data: profile, isLoading, isError, refetch } = useStudentProfile();
  const { mutate: updateProfile, isPending: isSaving } =
    useUpdateStudentProfile();
  const { mutateAsync: uploadImage, isPending: isUploading } =
    useUploadProfileImage();
  const { mutateAsync: deleteImage, isPending: isDeleting } =
    useDeleteProfileImage();

  const isImageMutating = isUploading || isDeleting;

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      setErrorToast(
        '지원하지 않는 파일 형식이에요. JPG, PNG, GIF, BMP, WebP만 가능해요.',
      );
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setErrorToast(
        '파일 크기가 너무 커요. 10MB 이하 이미지만 업로드할 수 있어요.',
      );
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setLocalImageUrl(previewUrl);
    try {
      await uploadImage(file);
    } catch {
      setLocalImageUrl(null);
      setErrorToast('이미지 업로드에 실패했어요. 다시 시도해 주세요.');
    }
  };

  const handleDeleteImage = async () => {
    try {
      await deleteImage();
      setLocalImageUrl(null);
    } catch {
      setErrorToast('이미지 삭제에 실패했어요. 다시 시도해 주세요.');
    }
  };

  const nickname = localNickname ?? profile?.nickname ?? '';
  const displayedImageUrl =
    localImageUrl ?? profile?.profileImageUrl ?? defaultProfileImage;

  const handleRegenerate = () => {
    setLocalNickname(generateNickname());
    setSuggestions(Array.from({ length: 3 }, generateNickname));
  };

  const handleSave = () => {
    const trimmed = nickname.trim();
    if (!trimmed) return;
    // 저장 중 화면을 떠나면 완료 콜백이 다시 뒤로 이동하지 않도록 한다.
    updateProfile(trimmed, {
      onSuccess: page.onFinish,
      onError: () => setErrorToast('저장에 실패했어요. 다시 시도해 주세요.'),
    });
  };

  const topBar = page.isCompactLayout ? (
    <WebviewTopBar title={page.title} onBack={page.onFinish} />
  ) : (
    <Header />
  );

  if (isLoading) return <Spinner />;
  if (isError)
    return (
      <>
        {topBar}
        <Styled.MobileContainer>
          <Styled.DescriptionSection>
            <Styled.PageSubtitle>
              프로필 정보를 불러오지 못했어요.
            </Styled.PageSubtitle>
          </Styled.DescriptionSection>
          <OutlinePillButton $tone='primary' onClick={() => refetch()}>
            다시 시도
          </OutlinePillButton>
        </Styled.MobileContainer>
      </>
    );

  const nicknameInputBlock = (
    <Styled.NicknameInputWrapper>
      <InputField
        value={nickname}
        onChange={(e) =>
          setLocalNickname(e.target.value.slice(0, MAX_NICKNAME_LENGTH))
        }
        placeholder='닉네임을 입력하세요'
        ariaLabel='닉네임'
        showClearButton={false}
      />
      <Styled.RegenerateButton
        type='button'
        onClick={handleRegenerate}
        aria-label='닉네임 재생성'
      >
        <RefreshIcon aria-hidden='true' />
        랜덤
      </Styled.RegenerateButton>
    </Styled.NicknameInputWrapper>
  );

  const hint = (
    <Styled.HintSection>
      <Styled.HintText>
        랜덤 버튼을 누르면 새 닉네임을 받을 수 있어요
      </Styled.HintText>
      {page.nicknameHint && (
        <Styled.HintText>{page.nicknameHint}</Styled.HintText>
      )}
    </Styled.HintSection>
  );

  const suggestionPills = (
    <Styled.SuggestionSection>
      <Styled.SuggestionTitle>이런 닉네임은 어때요?</Styled.SuggestionTitle>
      <Styled.SuggestionPillList>
        {suggestions.map((s) => (
          <Styled.SuggestionPill
            key={s}
            type='button'
            onClick={() => setLocalNickname(s)}
          >
            {s}
          </Styled.SuggestionPill>
        ))}
      </Styled.SuggestionPillList>
    </Styled.SuggestionSection>
  );

  return (
    <>
      {page.isCompactLayout ? (
        <>
          {topBar}
          <Styled.MobileContainer>
            {page.welcome && (
              <Styled.DescriptionSection>
                <Styled.PageTitle>{page.welcome}</Styled.PageTitle>
                <Styled.PageSubtitleGroup>
                  <Styled.PageSubtitle>{page.subtitle}</Styled.PageSubtitle>
                </Styled.PageSubtitleGroup>
              </Styled.DescriptionSection>
            )}

            <Styled.ProfileSection>
              <input
                type='file'
                accept={ALLOWED_IMAGE_TYPES.join(',')}
                ref={fileInputRef}
                onChange={handleImageChange}
                style={{ display: 'none' }}
              />
              <Styled.ProfileImageButton
                type='button'
                aria-label='프로필 사진 수정'
                onClick={() => fileInputRef.current?.click()}
                disabled={isImageMutating}
              >
                <Styled.ProfileImageBox>
                  <img src={displayedImageUrl} alt='' />
                </Styled.ProfileImageBox>
                <Styled.ProfileImageEditIcon>
                  <LogoEditIcon aria-hidden='true' />
                </Styled.ProfileImageEditIcon>
              </Styled.ProfileImageButton>
              {page.showMobilePhotoReset && profile?.profileImageUrl && (
                <Styled.ResetPhoto
                  type='button'
                  onClick={handleDeleteImage}
                  disabled={isImageMutating}
                >
                  기본 이미지로 변경
                </Styled.ResetPhoto>
              )}
              <Styled.ProfileImageCaption>
                {page.photoCaption}
              </Styled.ProfileImageCaption>
            </Styled.ProfileSection>

            <Styled.NicknameSection>
              <Styled.NicknameLabelRow>
                <Styled.NicknameLabel>닉네임</Styled.NicknameLabel>
                <Styled.NicknameCharCount>
                  {nickname.length}/{MAX_NICKNAME_LENGTH}
                </Styled.NicknameCharCount>
              </Styled.NicknameLabelRow>
              {nicknameInputBlock}
              {hint}
              {suggestionPills}
            </Styled.NicknameSection>
          </Styled.MobileContainer>
          <FixedBottomButtonArea
            onClick={handleSave}
            disabled={!nickname.trim() || isSaving || isImageMutating}
          >
            저장하기
          </FixedBottomButtonArea>
        </>
      ) : (
        <>
          {topBar}
          <Styled.DesktopWrapper>
            <Styled.DesktopCard>
              <Styled.DesktopCardHeader>
                <Styled.DesktopHeaderLeft>
                  <Styled.DesktopCardTitle>
                    {page.welcome ?? page.title}
                  </Styled.DesktopCardTitle>
                  {page.subtitle && (
                    <Styled.DesktopCardSubtitle>
                      {page.subtitle}
                    </Styled.DesktopCardSubtitle>
                  )}
                </Styled.DesktopHeaderLeft>
                <Styled.DesktopSaveButton
                  onClick={handleSave}
                  disabled={!nickname.trim() || isSaving || isImageMutating}
                  animated
                >
                  저장하기
                </Styled.DesktopSaveButton>
              </Styled.DesktopCardHeader>

              <Styled.DesktopSection>
                <Styled.DesktopSectionTitle>
                  프로필 사진
                </Styled.DesktopSectionTitle>
                <Styled.DesktopProfileRow>
                  <Styled.DesktopProfileImage src={displayedImageUrl} alt='' />
                  <Styled.DesktopProfileRight>
                    <Styled.DesktopProfileButtons>
                      <input
                        type='file'
                        accept={ALLOWED_IMAGE_TYPES.join(',')}
                        ref={fileInputRef}
                        onChange={handleImageChange}
                        style={{ display: 'none' }}
                      />
                      <OutlinePillButton
                        $tone='primary'
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isImageMutating}
                      >
                        이미지 수정
                      </OutlinePillButton>
                      <OutlinePillButton
                        $tone='gray'
                        onClick={handleDeleteImage}
                        disabled={isImageMutating || !profile?.profileImageUrl}
                      >
                        초기화
                      </OutlinePillButton>
                    </Styled.DesktopProfileButtons>
                    <Styled.DesktopProfileCaption>
                      {page.photoCaption}
                    </Styled.DesktopProfileCaption>
                  </Styled.DesktopProfileRight>
                </Styled.DesktopProfileRow>
              </Styled.DesktopSection>

              <Styled.DesktopSection>
                <Styled.DesktopSectionTitle>닉네임</Styled.DesktopSectionTitle>
                <Styled.DesktopNicknameSectionBody>
                  {nicknameInputBlock}
                  <Styled.DesktopHintCharRow>
                    {hint}
                    <Styled.NicknameCharCount>
                      {nickname.length}/{MAX_NICKNAME_LENGTH}
                    </Styled.NicknameCharCount>
                  </Styled.DesktopHintCharRow>
                  {suggestionPills}
                </Styled.DesktopNicknameSectionBody>
              </Styled.DesktopSection>
            </Styled.DesktopCard>
          </Styled.DesktopWrapper>
        </>
      )}
      <Toast
        isOpen={!!errorToast}
        onClose={() => setErrorToast('')}
        message={errorToast}
        backgroundColor={colors.primary[900]}
      />
    </>
  );
};

export default ProfileSetupPage;

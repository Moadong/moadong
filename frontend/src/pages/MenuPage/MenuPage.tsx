import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { inStudentApp } from '@/apis/auth/appSession';
import { logoutStudentOAuth } from '@/apis/studentAuth';
import ChevronIcon from '@/assets/images/icons/menu/chevron.svg?react';
import defaultProfileImage from '@/assets/images/logos/default_profile_image.svg';
import mailboxIllustration from '@/assets/images/menu/mailbox_illustration.png';
import Toast from '@/components/common/Toast/Toast';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import useHeaderNavigation from '@/hooks/Header/useHeaderNavigation';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import { useStudentProfile } from '@/hooks/Queries/useStudentProfile';
import useDevice from '@/hooks/useDevice';
import useStudentAccount from '@/hooks/useStudentAccount';
import getAppVersion from '@/utils/getAppVersion';
import isInAppWebView from '@/utils/isInAppWebView';
import * as Styled from './MenuPage.styles';

function MenuProfile() {
  const { data, isError, refetch } = useStudentProfile();
  if (isError) {
    return (
      <Styled.ProfileRow>
        <span role='status'>프로필을 불러오지 못했어요.</span>
        <Styled.Retry type='button' onClick={() => refetch()}>
          다시 시도
        </Styled.Retry>
      </Styled.ProfileRow>
    );
  }
  if (!data)
    return (
      <Styled.ProfileRow role='status'>
        프로필을 불러오는 중이에요.
      </Styled.ProfileRow>
    );
  return (
    <Styled.ProfileRow>
      <Styled.Avatar src={data.profileImageUrl || defaultProfileImage} alt='' />
      <Styled.Nickname>{data.nickname}</Styled.Nickname>
      <Styled.EditLink to='/menu/profile' state={{ fromMenu: true }}>
        프로필 편집
      </Styled.EditLink>
    </Styled.ProfileRow>
  );
}

const MenuPage = () => {
  useTrackPageView(PAGE_VIEW.MENU_PAGE);
  const { handleIntroduceClick, handleClubUnionClick } = useHeaderNavigation();
  const trackEvent = useMixpanelTrack();
  const navigate = useNavigate();
  const appVersion = getAppVersion();
  const hasAccount = useStudentAccount();
  const { isMobile } = useDevice();
  const showBottomNav = isMobile || isInAppWebView();
  const [logoutMessage, setLogoutMessage] = useState('');

  const handleLogoutClick = async () => {
    try {
      await logoutStudentOAuth();
      if (!inStudentApp()) setLogoutMessage('로그아웃되었습니다.');
    } catch {
      setLogoutMessage(
        '이 브라우저에서 로그아웃했어요. 서버 로그아웃은 확인하지 못했어요.',
      );
    }
  };

  const handleFeedbackClick = () => {
    trackEvent(USER_EVENT.FEEDBACK_ENTRY_CLICKED, { source: 'menu' });
    navigate('/feedback');
  };

  return (
    <Styled.Container>
      <Styled.TitleRow>
        <Styled.Title>메뉴</Styled.Title>
        {!showBottomNav && <Styled.HomeLink to='/'>홈으로</Styled.HomeLink>}
      </Styled.TitleRow>
      {hasAccount && <MenuProfile />}

      <Styled.CardGrid>
        <Styled.MailboxCard type='button' onClick={handleFeedbackClick}>
          <Styled.CardHeader>
            <Styled.CardTitle>모아동 우체통</Styled.CardTitle>
            <Styled.CardChevron>
              <ChevronIcon width={22} height={22} aria-hidden />
            </Styled.CardChevron>
          </Styled.CardHeader>
          <Styled.CardDescription>
            {'소식을 확인하고 의견을\n보내보세요'}
          </Styled.CardDescription>
          <Styled.MailboxIllustration src={mailboxIllustration} alt='' />
        </Styled.MailboxCard>

        <Styled.Card type='button' onClick={handleIntroduceClick}>
          <Styled.CardHeader>
            <Styled.CardTitle>서비스 소개</Styled.CardTitle>
            <Styled.CardChevron>
              <ChevronIcon width={22} height={22} aria-hidden />
            </Styled.CardChevron>
          </Styled.CardHeader>
          <Styled.CardDescription>
            {'모아동 서비스가\n궁금하다면'}
          </Styled.CardDescription>
        </Styled.Card>

        <Styled.Card type='button' onClick={handleClubUnionClick}>
          <Styled.CardHeader>
            <Styled.CardTitle>총 동아리 연합회</Styled.CardTitle>
            <Styled.CardChevron>
              <ChevronIcon width={22} height={22} aria-hidden />
            </Styled.CardChevron>
          </Styled.CardHeader>
          <Styled.CardDescription>
            {"제 17대 총동아리\n연합회 'we:sh'"}
          </Styled.CardDescription>
        </Styled.Card>
      </Styled.CardGrid>

      <Styled.InfoSection>
        {/* 자체 도메인 페이지다. 외부 Notion 링크는 스토어·OAuth 심사에서 문제가 됐다 */}
        <Styled.InfoLink to='/privacy-policy'>
          개인정보 처리방침
          <Styled.CardChevron>
            <ChevronIcon width={22} height={22} aria-hidden />
          </Styled.CardChevron>
        </Styled.InfoLink>

        {appVersion && (
          <>
            <Styled.Divider />
            <Styled.InfoRow>
              앱 버전
              <Styled.VersionText>{appVersion}</Styled.VersionText>
            </Styled.InfoRow>
          </>
        )}

        <Styled.AdminButton
          type='button'
          onClick={() => navigate('/admin/login')}
        >
          관리자 페이지
          <Styled.AdminChevron>
            <ChevronIcon width={22} height={22} aria-hidden />
          </Styled.AdminChevron>
        </Styled.AdminButton>
        {hasAccount && (
          <Styled.AccountActions aria-label='계정 관리'>
            <button type='button' onClick={handleLogoutClick}>
              로그아웃
            </button>
            <Link to='/account/delete'>회원 탈퇴</Link>
          </Styled.AccountActions>
        )}
      </Styled.InfoSection>
      <Toast
        isOpen={!!logoutMessage}
        onClose={() => setLogoutMessage('')}
        message={logoutMessage}
        bottomOffset={
          showBottomNav ? 'calc(96px + env(safe-area-inset-bottom))' : undefined
        }
      />
    </Styled.Container>
  );
};

export default MenuPage;

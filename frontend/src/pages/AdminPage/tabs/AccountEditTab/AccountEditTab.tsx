import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { changePassword } from '@/apis/auth';
import { assertSessionRevision } from '@/apis/auth/adminSession';
import InputField from '@/components/common/InputField/InputField';
import WebviewTopBar from '@/components/common/WebviewTopBar/WebviewTopBar';
import { PASSWORD_MAX } from '@/constants/adminFieldLimits';
import { ADMIN_EVENT, INPUT_FIELD, PAGE_VIEW } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import { useAdminSession } from '@/hooks/useAdminSession';
import useDevice from '@/hooks/useDevice';
import { ADMIN_CONTACT_OPEN_CHAT_URL } from '@/pages/AdminPage/constants/adminContact';
import * as Styled from './AccountEditTab.styles';
import usePasswordFieldScroll from './hooks/usePasswordFieldScroll';

const PASSWORD_REGEX =
  /^(?=.*[a-zA-Z])(?=.*[0-9])(?=.*[!@#$%^])(?!.*\s).{8,20}$/;

const PASSWORD_FORMAT_ERROR = '8~20자, 영문·숫자와 기호(!@#$%^) 필수';

const AccountEditTab = () => {
  const revision = useAdminSession();
  const { isMobile, isTablet } = useDevice();
  const compact = isMobile || isTablet;
  const Actions = compact ? Styled.MobileActions : Styled.DesktopActions;
  const navigate = useNavigate();
  const trackEvent = useMixpanelTrack();
  useTrackPageView(PAGE_VIEW.ADMIN_ACCOUNT_EDIT_PAGE);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const isPasswordInvalid =
    newPassword.length > 0 && !PASSWORD_REGEX.test(newPassword);

  const isMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  const { containerRef, actionsRef } = usePasswordFieldScroll(
    compact,
    isPasswordInvalid,
    isMismatch,
  );

  const handleChangePassword = async () => {
    if (!newPassword || !confirmPassword) {
      alert('새 비밀번호와 확인 필드를 모두 입력해주세요.');
      return;
    }
    if (isPasswordInvalid) {
      alert(`비밀번호가 조건에 맞지 않습니다.\n${PASSWORD_FORMAT_ERROR}`);
      return;
    }
    if (isMismatch) {
      alert('새 비밀번호가 일치하지 않습니다.');
      return;
    }

    setIsLoading(true);

    try {
      await changePassword({ password: newPassword }, revision);
      assertSessionRevision(revision);

      trackEvent(ADMIN_EVENT.PASSWORD_CHANGE_BUTTON_CLICKED, {
        new_password_length: newPassword.length,
        confirm_password_length: confirmPassword.length,
      });

      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      if (err instanceof Error) {
        alert(err.message);
      } else {
        alert('알 수 없는 오류가 발생했습니다.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const canSubmit =
    !!newPassword && !!confirmPassword && !isPasswordInvalid && !isMismatch;

  const isSubmitBlocked = isLoading || (compact && !canSubmit);

  return (
    <Styled.Container ref={containerRef}>
      {compact && (
        <WebviewTopBar
          title='비밀번호 수정'
          onBack={() => navigate('/admin')}
        />
      )}
      <Styled.Content>
        <Styled.Title>
          {compact ? '변경할 비밀번호를 입력해 주세요' : '비밀번호 수정'}
        </Styled.Title>
        <Styled.GuidanceBox>
          비밀번호를 잊으신 경우{' '}
          <a
            href={ADMIN_CONTACT_OPEN_CHAT_URL}
            aria-label='모아동 관리자 카카오 오픈채팅 열기'
            target='_blank'
            rel='noopener noreferrer'
          >
            모아동 관리자
          </a>
          에게 <span>연락해 주세요.</span>
        </Styled.GuidanceBox>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (isSubmitBlocked) return;
            void handleChangePassword();
          }}
        >
          <Styled.FieldList>
            <InputField
              variant='semantic'
              disabled={isLoading}
              label='새 비밀번호'
              placeholder='새 비밀번호 입력'
              type='password'
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              onClear={() => {
                setNewPassword('');
                trackEvent(ADMIN_EVENT.INPUT_CLEARED, {
                  field: INPUT_FIELD.NEW_PASSWORD,
                });
              }}
              maxLength={PASSWORD_MAX}
              isError={isPasswordInvalid}
              helperText={
                isPasswordInvalid
                  ? PASSWORD_FORMAT_ERROR
                  : '8~20자, 영문·숫자·기호(!@#$%^) 포함'
              }
            />
            <InputField
              variant='semantic'
              disabled={isLoading}
              label='새 비밀번호 재입력'
              placeholder='한 번 더 입력해 주세요'
              type='password'
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              onClear={() => {
                setConfirmPassword('');
                trackEvent(ADMIN_EVENT.INPUT_CLEARED, {
                  field: INPUT_FIELD.CONFIRM_PASSWORD,
                });
              }}
              maxLength={PASSWORD_MAX}
              isError={isMismatch}
              helperText={
                isMismatch
                  ? '비밀번호가 일치하지 않습니다.'
                  : '위와 같은 비밀번호를 입력해 주세요.'
              }
            />
          </Styled.FieldList>
          <Actions ref={actionsRef}>
            <Styled.SubmitButton
              width='100%'
              type='submit'
              disabled={isSubmitBlocked}
            >
              {isLoading ? '변경 중...' : '비밀번호 변경하기'}
            </Styled.SubmitButton>
          </Actions>
        </form>
      </Styled.Content>
    </Styled.Container>
  );
};

export default AccountEditTab;

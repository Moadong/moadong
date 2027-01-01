import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  completeAppLogin,
  exchangeStudentOAuthCode,
  type OAuthProvider,
} from '@/apis/studentAuth';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import StudentWithdrawalPage from '@/pages/StudentWithdrawalPage/StudentWithdrawalPage';
import { returnToStudentApp } from '@/routes/studentAppLink';

const VALID_PROVIDERS: OAuthProvider[] = ['kakao', 'google', 'apple'];

const isOAuthProvider = (value: string | null): value is OAuthProvider =>
  VALID_PROVIDERS.includes(value as OAuthProvider);

const StudentOAuthCallbackPage = () => {
  const [withdrawal] = useState(
    () =>
      Boolean(sessionStorage.getItem(STORAGE_KEYS.STUDENT_WITHDRAWAL_STATE)) ||
      new URLSearchParams(window.location.search)
        .get('state')
        ?.startsWith('withdrawal:'),
  );
  return withdrawal ? <StudentWithdrawalPage callback /> : <LoginCallback />;
};

const LoginCallback = () => {
  const navigate = useNavigate();

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const handleCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const error = params.get('error');

      const appState = sessionStorage.getItem(STORAGE_KEYS.STUDENT_APP_STATE);
      sessionStorage.removeItem(STORAGE_KEYS.STUDENT_APP_STATE);
      const code = params.get('code');
      const state = params.get('state');
      const provider = sessionStorage.getItem(
        STORAGE_KEYS.STUDENT_OAUTH_PROVIDER,
      );
      const savedState = sessionStorage.getItem(
        STORAGE_KEYS.STUDENT_OAUTH_STATE,
      );

      sessionStorage.removeItem(STORAGE_KEYS.STUDENT_OAUTH_PROVIDER);
      sessionStorage.removeItem(STORAGE_KEYS.STUDENT_OAUTH_STATE);

      if (
        error ||
        !code ||
        !isOAuthProvider(provider) ||
        !state ||
        state !== savedState
      ) {
        if (appState) {
          const cancelled =
            state &&
            state === savedState &&
            (error === 'access_denied' ||
              error === 'user_cancelled_authorize' ||
              error === 'cancel');
          returnToStudentApp(appState, {
            error: cancelled ? 'cancelled' : 'failed',
          });
        } else navigate('/login', { replace: true });
        return;
      }

      try {
        if (appState) {
          returnToStudentApp(appState, {
            ticket: await completeAppLogin(appState, code),
          });
          return;
        }
        const { isNewUser } = await exchangeStudentOAuthCode(provider, code);

        navigate(isNewUser ? '/onboarding/profile' : '/', { replace: true });
      } catch {
        if (appState) returnToStudentApp(appState, { error: 'failed' });
        else navigate('/login', { replace: true });
      }
    };

    handleCallback();
  }, [navigate]);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        fontSize: '18px',
      }}
    >
      로그인 처리 중...
    </div>
  );
};

export default StudentOAuthCallbackPage;

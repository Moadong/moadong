import API_BASE_URL from '@/constants/api';
import {
  APPLE_CLIENT_ID,
  GOOGLE_CLIENT_ID,
  KAKAO_CLIENT_ID,
} from '@/constants/oauthClient';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { createUuid } from '@/utils/createUuid';
import { inStudentApp, logoutApp } from './auth/appSession';
import {
  setStudentSession,
  studentLoginToken,
  studentSubject,
  withStudentCookieLock,
} from './auth/studentSession';
import { handleResponse } from './utils/apiHelpers';
import { fetchWithTimeout } from './utils/fetchWithTimeout';

export type OAuthProvider = 'kakao' | 'google' | 'apple';

interface OAuthCallbackResponse {
  accessToken: string;
  isNewUser: boolean;
}

const STUDENT_OAUTH_REDIRECT_URI = `${window.location.origin}/login/callback`;

interface OAuthProviderConfig {
  authUrl: string;
  clientId: string;
  extraParams?: Record<string, string>;
}

const OAUTH_PROVIDERS: Record<OAuthProvider, OAuthProviderConfig> = {
  kakao: {
    authUrl: 'https://kauth.kakao.com/oauth/authorize',
    clientId: KAKAO_CLIENT_ID,
  },
  google: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    clientId: GOOGLE_CLIENT_ID,
    extraParams: { scope: 'openid' },
  },
  apple: {
    authUrl: 'https://appleid.apple.com/auth/authorize',
    clientId: APPLE_CLIENT_ID,
    // 콜백은 쿼리로 코드를 읽는다. Apple에서 이름이나 이메일을 요청하면 form_post 처리가 필요하다.
    extraParams: { response_mode: 'query' },
  },
};

export const getStudentOAuthUrl = (provider: OAuthProvider): string => {
  const state = createUuid();
  sessionStorage.removeItem(STORAGE_KEYS.STUDENT_WITHDRAWAL_STATE);
  sessionStorage.setItem(STORAGE_KEYS.STUDENT_OAUTH_STATE, state);
  return buildOAuthUrl(provider, state);
};

export const getStudentWithdrawalUrl = (provider: OAuthProvider) => {
  if (!OAUTH_PROVIDERS[provider].clientId?.trim()) {
    throw new Error('소셜 계정 확인 설정이 없어요.');
  }
  const state = `withdrawal:${provider}:${createUuid()}`;
  sessionStorage.removeItem(STORAGE_KEYS.STUDENT_APP_STATE);
  sessionStorage.removeItem(STORAGE_KEYS.STUDENT_OAUTH_STATE);
  sessionStorage.removeItem(STORAGE_KEYS.STUDENT_OAUTH_PROVIDER);
  sessionStorage.setItem(STORAGE_KEYS.STUDENT_WITHDRAWAL_STATE, state);
  return buildOAuthUrl(provider, state);
};

const buildOAuthUrl = (provider: OAuthProvider, state: string) => {
  const { authUrl, clientId, extraParams = {} } = OAUTH_PROVIDERS[provider];
  const params = new URLSearchParams({
    redirect_uri: STUDENT_OAUTH_REDIRECT_URI,
    response_type: 'code',
    state,
    client_id: clientId,
    ...extraParams,
    ...(state.startsWith('withdrawal:') && provider !== 'apple'
      ? { prompt: 'select_account' }
      : {}),
  });

  return `${authUrl}?${params}`;
};

export const exchangeStudentOAuthCode = async (
  provider: OAuthProvider,
  code: string,
): Promise<OAuthCallbackResponse> =>
  withStudentCookieLock(async () => {
    const response = await fetchWithTimeout(
      `${API_BASE_URL}/auth/student/oauth/${provider}/callback`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, redirectUri: STUDENT_OAUTH_REDIRECT_URI }),
        credentials: 'include',
      },
    );
    const data = await handleResponse<OAuthCallbackResponse>(
      response,
      '소셜 로그인에 실패했습니다.',
    );
    if (!data?.accessToken) {
      throw new Error('accessToken이 없습니다.');
    }
    setStudentSession(data.accessToken);
    return data;
  });

export const logoutStudentOAuth = async (): Promise<void> => {
  if (inStudentApp()) return logoutApp();
  if (!studentLoginToken()) return;
  // 대기 중인 갱신이 세션을 복원하지 못하게 먼저 로컬 로그인을 끝낸다.
  setStudentSession(null);
  await withStudentCookieLock(async () => {
    if (studentLoginToken()) return;
    const response = await fetchWithTimeout(
      `${API_BASE_URL}/auth/student/oauth/logout`,
      {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
      },
    );
    await handleResponse(response, '로그아웃에 실패했습니다.');
  });
};

export async function completeAppLogin(state: string, code: string) {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/auth/student/oauth/app/complete`,
    {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        state,
        code,
        redirectUri: STUDENT_OAUTH_REDIRECT_URI,
      }),
    },
  );
  const result = await handleResponse<{ ticket: string }>(response);
  if (!result?.ticket) throw new Error('앱 로그인 요청이 만료됐어요.');
  return result.ticket;
}

export interface WithdrawalVerification {
  accountId: string;
  nickname: string;
  proof: string;
}

export class WithdrawalAccountMismatch extends Error {}

function checkWithdrawalAccount(accountId: string) {
  const token = studentLoginToken();
  if (token && studentSubject(token) !== accountId) {
    throw new WithdrawalAccountMismatch();
  }
}

const withdrawalEndpoint = `${API_BASE_URL}/auth/student/oauth/withdrawal`;

export async function verifyStudentWithdrawal(
  provider: OAuthProvider,
  code: string,
) {
  const response = await fetchWithTimeout(`${withdrawalEndpoint}/verify`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider,
      code,
      redirectUri: STUDENT_OAUTH_REDIRECT_URI,
    }),
  });
  const data = await handleResponse<WithdrawalVerification>(response);
  if (
    !data ||
    ![data.accountId, data.nickname, data.proof].every(
      (value) => typeof value === 'string' && value.trim(),
    )
  ) {
    throw new Error('계정을 확인할 수 없어요.');
  }
  checkWithdrawalAccount(data.accountId);
  return data;
}

export function withdrawStudent({ proof, accountId }: WithdrawalVerification) {
  return withStudentCookieLock(async () => {
    checkWithdrawalAccount(accountId);
    const response = await fetchWithTimeout(withdrawalEndpoint, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proof }),
    });
    if ((await handleResponse(response)) !== 'ok') {
      throw new Error('탈퇴 결과를 확인할 수 없어요.');
    }
    const token = studentLoginToken();
    if (token && studentSubject(token) === accountId) setStudentSession(null);
  });
}

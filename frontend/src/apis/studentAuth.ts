import API_BASE_URL from '@/constants/api';
import {
  APPLE_CLIENT_ID,
  GOOGLE_CLIENT_ID,
  KAKAO_CLIENT_ID,
} from '@/constants/oauthClient';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { createUuid } from '@/utils/createUuid';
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
  sessionStorage.setItem(STORAGE_KEYS.STUDENT_OAUTH_STATE, state);

  const { authUrl, clientId, extraParams = {} } = OAUTH_PROVIDERS[provider];
  const params = new URLSearchParams({
    redirect_uri: STUDENT_OAUTH_REDIRECT_URI,
    response_type: 'code',
    state,
    client_id: clientId,
    ...extraParams,
  });

  return `${authUrl}?${params}`;
};

export const exchangeStudentOAuthCode = async (
  provider: OAuthProvider,
  code: string,
): Promise<OAuthCallbackResponse> => {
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
  return data;
};

export const logoutStudentOAuth = async (): Promise<void> => {
  const accessToken = localStorage.getItem(
    STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN,
  );
  if (!accessToken) return;

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/auth/student/oauth/logout`,
    {
      method: 'GET',
      credentials: 'include',
    },
  );
  await handleResponse(response, '로그아웃에 실패했습니다.');
};

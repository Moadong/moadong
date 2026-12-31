import { fetchWithTimeout } from '@/apis/utils/fetchWithTimeout';
import API_BASE_URL from '@/constants/api';
import { AuthCheckUnavailable } from './adminSession';

export const refreshAccessToken = async (): Promise<string> => {
  const res = await fetchWithTimeout(`${API_BASE_URL}/auth/user/refresh`, {
    method: 'POST',
    credentials: 'include',
  });

  if (res.status === 401 || res.status === 403)
    throw new Error('REFRESH_FAILED');
  if (res.status !== 200) throw new AuthCheckUnavailable();

  const body = await res.json().catch(() => null);
  const token = body?.data?.accessToken;
  if (typeof token !== 'string' || !token.trim())
    throw new AuthCheckUnavailable();
  return token;
};

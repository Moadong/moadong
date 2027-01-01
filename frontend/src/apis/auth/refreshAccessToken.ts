import { fetchJsonWithTimeout } from '@/apis/utils/fetchWithTimeout';
import API_BASE_URL from '@/constants/api';
import { AuthCheckUnavailable } from './authErrors';

export class RefreshRejected extends Error {
  constructor(readonly status: 401 | 403) {
    super('REFRESH_FAILED');
  }
}
export class RefreshConflict extends AuthCheckUnavailable {}

export const refreshAccessToken = async (): Promise<string> => {
  const { response: res, body } = await fetchJsonWithTimeout<{
    data?: { accessToken?: unknown };
    statusCode?: string;
    statuscode?: string;
  }>(
    `${API_BASE_URL}/auth/user/refresh`,
    {
      method: 'POST',
      credentials: 'include',
    },
    [409],
  );

  if (res.status === 401 || res.status === 403)
    throw new RefreshRejected(res.status);
  if (res.status === 409 && (body?.statusCode ?? body?.statuscode) === '701-3')
    throw new RefreshConflict();
  if (res.status !== 200) throw new AuthCheckUnavailable();

  const token = body?.data?.accessToken;
  if (typeof token !== 'string' || !token.trim())
    throw new AuthCheckUnavailable();
  return token;
};

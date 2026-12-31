import { fetchWithTimeout } from '@/apis/utils/fetchWithTimeout';
import API_BASE_URL from '@/constants/api';
import { AdminSessionChanged, AuthCheckUnavailable } from './authErrors';

// 후보 토큰으로 직접 조회한다. 여기서 secureFetch를 호출하면 갱신이 재귀한다.
export async function verifyToken(token: string, clubId: string) {
  const response = await fetchWithTimeout(
    API_BASE_URL + '/auth/user/find/club',
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      credentials: 'include',
    },
  );
  if (response.status === 401) return false;
  if (response.status === 403) throw new AdminSessionChanged();
  if (!response.ok) throw new AuthCheckUnavailable();
  const body = await response.json().catch(() => null);
  const actual = body?.data?.clubId;
  if (typeof actual !== 'string' || !actual.trim())
    throw new AuthCheckUnavailable();
  if (actual !== clubId) throw new AdminSessionChanged();
  return true;
}

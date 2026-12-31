import { refreshAccessToken } from '@/apis/auth/refreshAccessToken';
import { fetchWithTimeout } from '@/apis/utils/fetchWithTimeout';
import API_BASE_URL from '@/constants/api';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import {
  AdminSessionChanged,
  assertSession,
  confirmOwner,
  rotateToken,
  sessionRevision,
  startSession,
  verifiedOwner,
} from './adminSession';

// 후보 토큰으로 직접 조회한다. 여기서 secureFetch를 호출하면 갱신이 재귀한다.
async function verifyToken(token: string, clubId: string) {
  try {
    const response = await fetchWithTimeout(
      API_BASE_URL + '/auth/user/find/club',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        credentials: 'include',
      },
    );
    if (response.status === 401) return false;
    if (!response.ok) throw new AdminSessionChanged();
    const body = await response.json();
    if (body?.data?.clubId !== clubId) throw new AdminSessionChanged();
  } catch {
    throw new AdminSessionChanged();
  }
  return true;
}

let pending:
  | { revision: number; promise: ReturnType<typeof refresh> }
  | undefined;

async function refresh(revision: number, expectedClubId?: string) {
  let fresh: string;
  try {
    fresh = await refreshAccessToken();
    if (!fresh || typeof fresh !== 'string') throw new Error('토큰 누락');
  } catch (error) {
    assertSession(revision);
    startSession(null);
    throw new Error('REFRESH_FAILED: ' + (error as Error).message);
  }
  assertSession(revision);
  // 공개 상세에서 소유자 확인과 일반 요청의 401이 겹쳐도 다른 계정의 토큰을 먼저 설치하지 않는다.
  // 저장된 ID는 검증 조건으로만 사용한다. 확인에 성공한 토큰에만 소유자를 연결한다.
  const owner =
    verifiedOwner() ?? expectedClubId ?? useAdminClubStore.getState().clubId;
  if (!owner) {
    // 소유자가 불명확한 갱신은 새 세션이다. 이전 토큰으로 시작한 계정 조회 결과를 버린다.
    startSession(fresh);
    return { token: fresh, revision: sessionRevision() };
  }
  if (!(await verifyToken(fresh, owner))) throw new AdminSessionChanged();
  confirmOwner(revision, owner);
  rotateToken(revision, fresh);
  return { token: fresh, revision };
}

export const secureFetch = async (
  input: RequestInfo,
  options: RequestInit & { expectedClubId?: string } = {},
  timeoutMs?: number,
): Promise<Response> => {
  const { expectedClubId, ...init } = options;
  const revision = sessionRevision();
  const accessToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  const send = (token: string | null, active = revision) => {
    assertSession(active);
    const headers = new Headers(init.headers);
    headers.set('Authorization', 'Bearer ' + token);
    return fetchWithTimeout(
      input,
      { ...init, headers, credentials: 'include' },
      timeoutMs,
    );
  };

  // 직접 진입한 상세 모달 등 아직 이 토큰의 소유자를 확인하지 않은 경우.
  let expired = false;
  if ('expectedClubId' in options) {
    if (
      !accessToken ||
      typeof expectedClubId !== 'string' ||
      !/^[a-f\d]{24}$/i.test(expectedClubId)
    )
      throw new AdminSessionChanged();
    const owner = verifiedOwner();
    if (owner && owner !== expectedClubId) throw new AdminSessionChanged();
    if (!owner) {
      expired = !(await verifyToken(accessToken, expectedClubId));
      if (!expired) confirmOwner(revision, expectedClubId);
    }
  }

  if (!expired) {
    const response = await send(accessToken);
    assertSession(revision);
    if (response.status !== 401) return response;
  }

  // 한 세션의 동시 401은 갱신을 공유한다. 늦게 온 401은 이미 갱신된 토큰을 사용한다.
  assertSession(revision);
  let next = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  let active = revision;
  if (next === accessToken) {
    if (pending?.revision !== revision) {
      pending = {
        revision,
        promise: refresh(revision, expectedClubId).finally(() => {
          if (pending?.revision === revision) pending = undefined;
        }),
      };
    }
    const refreshed = await pending.promise;
    next = refreshed.token;
    if (!expectedClubId) active = refreshed.revision;
  }
  assertSession(active);
  if (expectedClubId && !verifiedOwner()) {
    if (!next || !(await verifyToken(next, expectedClubId)))
      throw new AdminSessionChanged();
    confirmOwner(revision, expectedClubId);
  }
  if (expectedClubId && verifiedOwner() !== expectedClubId)
    throw new AdminSessionChanged();
  const response = await send(next, active);
  assertSession(active);
  if (expectedClubId && response.status === 401)
    throw new AdminSessionChanged();
  return response;
};

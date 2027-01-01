import {
  refreshAccessToken,
  RefreshConflict,
  RefreshRejected,
} from '@/apis/auth/refreshAccessToken';
import {
  DEFAULT_TIMEOUT_MS,
  fetchWithTimeout,
} from '@/apis/utils/fetchWithTimeout';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import {
  AdminSessionChanged,
  assertSession,
  assertSessionAndCheckStartingToken,
  assertSessionRevision,
  AuthCheckUnavailable,
  confirmOwner,
  currentSessionToken,
  rotateToken,
  sessionRevision,
  startSession,
  verifiedOwner,
} from './adminSession';
import { observeRefresh, refreshSnapshot } from './refreshHandoff';
import { withAdminAuthLock, type AssertHeld } from './refreshLock';
import { verifyToken } from './verifyToken';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

let pending: { revision: number; promise: Promise<number> } | undefined;

async function refreshCurrent(
  revision: number,
  previous: string | null,
  handoff: ReturnType<typeof observeRefresh>,
  assertHeld: AssertHeld,
  expectedClubId?: string,
) {
  // 다른 탭에서 이미 검증된 갱신이 끝났다면 늦은 성공·실패로 덮어쓰지 않는다.
  const replaced = async () =>
    (await currentSessionToken(revision)) !== previous;
  if (await handoff.reuse(revision, previous)) return revision;
  if (!assertSessionAndCheckStartingToken(revision, previous)) return revision;
  let fresh: string;
  try {
    assertHeld(DEFAULT_TIMEOUT_MS);
    handoff.announce();
    fresh = await refreshAccessToken();
  } catch (error) {
    if (await replaced()) return revision;
    if (!(error instanceof RefreshRejected || error instanceof RefreshConflict))
      throw error;
    // 701-3은 갱신 성공을 보장하지 않는다. 401도 이전 쿠키가 먼저 교체된 경우일 수 있다.
    if (
      (error instanceof RefreshConflict || error.status === 401) &&
      (await handoff.reuse(revision, previous, true))
    )
      return revision;
    if (error instanceof RefreshConflict) throw error;
    if (!assertSessionAndCheckStartingToken(revision, previous))
      return revision;
    assertHeld();
    startSession(null);
    throw error;
  }
  if (await replaced()) return revision;
  // 공개 상세에서 소유자 확인과 일반 요청의 401이 겹쳐도 다른 계정의 토큰을 먼저 설치하지 않는다.
  // 저장된 ID는 검증 조건으로만 사용한다. 확인에 성공한 토큰에만 소유자를 연결한다.
  const owner =
    verifiedOwner() ?? expectedClubId ?? useAdminClubStore.getState().clubId;
  if (!owner) {
    // 소유자가 불명확한 갱신은 새 세션이다. 이전 토큰으로 시작한 계정 조회 결과를 버린다.
    if (!assertSessionAndCheckStartingToken(revision, previous))
      return revision;
    assertHeld();
    startSession(fresh);
    return sessionRevision();
  }
  let valid: boolean;
  try {
    valid = await verifyToken(fresh, owner);
  } catch (error) {
    if (await replaced()) return revision;
    throw error;
  }
  if (await replaced()) return revision;
  if (!assertSessionAndCheckStartingToken(revision, previous)) return revision;
  if (!valid) throw new AdminSessionChanged();
  assertHeld();
  confirmOwner(revision, owner);
  const marker = rotateToken(revision, fresh);
  await handoff.publish(marker, previous === fresh);
  return revision;
}

// 호출 시점에는 잠금을 보유하지 않아야 한다. 비밀번호 PUT과 일반 요청이 같은 갱신을 공유한다.
export async function refreshAfter401(
  revision: number,
  accessToken: string | null,
  snapshot: ReturnType<typeof refreshSnapshot>,
  expectedClubId?: string,
) {
  // 한 세션의 동시 401은 갱신을 공유한다. 늦게 온 401은 이미 갱신된 토큰을 사용한다.
  const current = await currentSessionToken(revision);

  if (current === accessToken) {
    if (pending?.revision !== revision) {
      const handoff = observeRefresh(snapshot);
      pending = {
        revision,
        promise: withAdminAuthLock(
          (assertHeld) =>
            refreshCurrent(
              revision,
              accessToken,
              handoff,
              assertHeld,
              expectedClubId,
            ),
          'refresh',
        ).finally(() => {
          handoff.close();
          if (pending?.revision === revision) pending = undefined;
        }),
      };
    }
    return pending.promise;
  }
  return revision;
}

// 응답이 도착한 시점에 진행 중인 소유자 확인을 기다린다.
// 확인 불가 상태에서도 이미 성공한 변경을 실패로 바꿔 재제출을 유도하지 않는다.
async function checkResponseSession(
  revision: number,
  response: Response,
  method = 'GET',
) {
  try {
    await currentSessionToken(revision);
  } catch (error) {
    const canKeepResponse =
      error instanceof AuthCheckUnavailable &&
      response.ok &&
      MUTATION_METHODS.has(method.toUpperCase());
    if (!canKeepResponse) throw error;
  }
  assertSessionRevision(revision);
}

export const secureFetch = async (
  input: RequestInfo,
  options: RequestInit & {
    expectedClubId?: string;
    expectedRevision?: number;
  } = {},
  timeoutMs?: number,
): Promise<Response> => {
  const { expectedClubId, expectedRevision, ...init } = options;
  const revision = expectedRevision ?? sessionRevision();
  const accessToken = await currentSessionToken(revision);
  const snapshot = refreshSnapshot();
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

  // 저장 대상 ID가 있는 요청은 현재 토큰의 소유자와 일치할 때만 보낸다.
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
    // 상세 페이지에 직접 진입한 경우 등 아직 소유자를 모를 때만 조회한다.
    if (!owner) {
      expired = !(await verifyToken(accessToken, expectedClubId));
      if (!expired) confirmOwner(revision, expectedClubId);
    }
  }

  if (!expired) {
    const response = await send(accessToken);
    if (response.status !== 401) {
      await checkResponseSession(revision, response, init.method);
      return response;
    }
  }

  const refreshed = await refreshAfter401(
    revision,
    accessToken,
    snapshot,
    expectedClubId,
  );
  const active =
    !expectedClubId && expectedRevision === undefined ? refreshed : revision;
  const next = await currentSessionToken(active);
  if (expectedClubId && !verifiedOwner()) {
    if (!next || !(await verifyToken(next, expectedClubId)))
      throw new AdminSessionChanged();
    confirmOwner(revision, expectedClubId);
  }
  if (expectedClubId && verifiedOwner() !== expectedClubId)
    throw new AdminSessionChanged();
  const response = await send(next, active);
  await checkResponseSession(active, response, init.method);
  if (expectedClubId && response.status === 401)
    throw new AdminSessionChanged();
  return response;
};

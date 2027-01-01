import API_BASE_URL from '@/constants/api';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import { createUuid } from '@/utils/createUuid';
import {
  AdminSessionChanged,
  assertSession,
  assertSessionRevision,
  AuthCheckUnavailable,
  currentSessionToken,
  invalidateLogin,
  sessionRevision,
  startSession,
  verifiedOwner,
} from './auth/adminSession';
import { LoginStateError } from './auth/authErrors';
import { refreshSnapshot } from './auth/refreshHandoff';
import { withAdminAuthLock } from './auth/refreshLock';
import { refreshAfter401, secureFetch } from './auth/secureFetch';
import { handleResponse } from './utils/apiHelpers';
import {
  DEFAULT_TIMEOUT_MS,
  fetchAndReadWithTimeout,
} from './utils/fetchWithTimeout';

interface LoginResponseData {
  accessToken: string;
  clubId: string;
  allowedPersonalInformation: boolean | null;
}

interface ChangePasswordPayload {
  password: string;
}

// 쿠키를 바꾼 요청이 잠금을 놓기 전에 로컬 상태까지 반영한다.
// 화면 이동과 알림은 호출자가 완료된 세션 번호를 다시 확인한 뒤 처리한다.
export function login(userId: string, password: string) {
  const revision = sessionRevision();
  return withAdminAuthLock(async (assertHeld) => {
    assertSessionRevision(revision);
    assertHeld(DEFAULT_TIMEOUT_MS);
    let cookieChanged = false;
    let data: LoginResponseData | undefined;
    try {
      data = await fetchAndReadWithTimeout(
        `${API_BASE_URL}/auth/user/login`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, password }),
        },
        DEFAULT_TIMEOUT_MS,
        (response) => {
          cookieChanged = response.ok;
          return handleResponse<LoginResponseData>(
            response,
            '로그인에 실패하였습니다.',
          );
        },
      );
    } catch (error) {
      if (!cookieChanged) throw error;
      // 2xx 응답 본문이 끊기면 쿠키는 바뀌었어도 새 계정을 확인할 수 없다.
    }
    assertHeld();
    assertSessionRevision(revision);
    try {
      if (
        !data ||
        typeof data.accessToken !== 'string' ||
        !data.accessToken.trim() ||
        typeof data.clubId !== 'string' ||
        !data.clubId.trim()
      ) {
        throw new Error('로그인 응답을 확인할 수 없습니다.');
      }
      // 동의와 동아리 저장이 끝나야 구독자에게 인증된 세션을 공개한다.
      localStorage.setItem(
        STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO,
        JSON.stringify(data.allowedPersonalInformation === true),
      );
      useAdminClubStore.getState().setClubId(data.clubId);
      startSession(data.accessToken, data.clubId);
    } catch {
      try {
        useAdminClubStore.getState().setClubId(null);
      } catch {
        // persist가 실패해도 메모리의 동아리 ID는 먼저 초기화된다.
      }
      invalidateLogin();
      throw new LoginStateError(sessionRevision());
    }
    return sessionRevision();
  });
}

export function logout(revision: number) {
  return withAdminAuthLock(async (assertHeld) => {
    if (!(await currentSessionToken(revision))) throw new AdminSessionChanged();
    assertSession(revision);
    assertHeld(DEFAULT_TIMEOUT_MS);
    await fetchAndReadWithTimeout(
      `${API_BASE_URL}/auth/user/logout`,
      { method: 'GET', credentials: 'include' },
      DEFAULT_TIMEOUT_MS,
      async (response) => {
        if (!response.ok)
          await handleResponse(response, '로그아웃에 실패하였습니다.');
      },
    );
    assertHeld();
    assertSessionRevision(revision);
    startSession(null);
    useAdminClubStore.getState().setClubId(null);
    return sessionRevision();
  });
}

export const getClubIdByToken = async (): Promise<string> => {
  const response = await secureFetch(`${API_BASE_URL}/auth/user/find/club`, {
    method: 'POST',
  });
  const data = await handleResponse<{ clubId: string }>(
    response,
    '인증에 실패했습니다.',
  );
  if (!data?.clubId) {
    throw new Error('ClubId를 가져올 수 없습니다.');
  }
  return data.clubId;
};

export const allowPersonalInformation = async (
  revision: number,
): Promise<void> => {
  const response = await secureFetch(
    `${API_BASE_URL}/auth/user/allow/personal-information`,
    {
      method: 'PUT',
      expectedRevision: revision,
    },
  );
  await handleResponse(response, '개인정보 활용 동의에 실패했습니다.');
  assertSessionRevision(revision);
};

export const changePassword = async (
  payload: ChangePasswordPayload,
  revision: number,
): Promise<void> => {
  // 비밀번호 변경은 갱신 쿠키만 교체한다. 초안 세션이나 접근 토큰 갱신 기록은 바꾸지 않는다.
  const key = STORAGE_KEYS.ADMIN_PASSWORD_CHANGE;
  let previous = localStorage.getItem(key);
  const prefix =
    'pending:' +
    (localStorage.getItem(STORAGE_KEYS.ADMIN_SESSION_EPOCH) ?? '') +
    ':';
  const pending = prefix + createUuid();
  const owner = verifiedOwner();
  const attempt = () =>
    withAdminAuthLock(async (assertHeld) => {
      const token = await currentSessionToken(revision);
      assertSession(revision);
      if (!token || !owner || verifiedOwner() !== owner)
        throw new AdminSessionChanged();
      if (localStorage.getItem(key) !== previous)
        throw new Error('이미 비밀번호가 변경됐어요. 다시 확인해 주세요.');
      // 완료 기록을 쓸 수 없었던 세션에서는 성공 여부를 확인하기 전 다시 전송하지 않는다.
      if (previous?.startsWith(prefix))
        throw new Error(
          '비밀번호 변경 결과를 확인할 수 없어요. 다시 로그인해 주세요.',
        );
      assertHeld(DEFAULT_TIMEOUT_MS);
      try {
        localStorage.setItem(key, pending);
      } catch {
        throw new AuthCheckUnavailable();
      }
      const snapshot = refreshSnapshot();
      let expired: boolean;
      try {
        expired = await fetchAndReadWithTimeout(
          `${API_BASE_URL}/auth/user/`,
          {
            method: 'PUT',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + token,
            },
            body: JSON.stringify(payload),
          },
          DEFAULT_TIMEOUT_MS,
          async (response) => {
            if (response.status === 401) return true;
            if (!response.ok)
              await handleResponse(response, '비밀번호 변경에 실패했습니다.');
            return false;
          },
        );
        assertSessionRevision(revision);
        assertHeld();
      } finally {
        // 잠금 대기 전의 값으로 돌아가지 않는다. 완료 기록 실패 시 예약을 남겨
        // 후속 PUT만 막고 이미 성공한 서버 응답은 그대로 돌려준다.
        try {
          if (localStorage.getItem(key) === pending) {
            const completed = createUuid();
            localStorage.setItem(key, completed);
            previous = completed;
          }
        } catch {
          /* 같은 로그인에서 다음 요청은 pending을 확인한다. */
        }
      }
      if (expired) {
        if (localStorage.getItem(key) !== previous)
          throw new AuthCheckUnavailable();
        return { token, snapshot };
      }
    });

  const rejected = await attempt();
  if (!rejected) return;
  // 갱신을 기다릴 때는 PUT 잠금을 보유하지 않는다. 재전송 직전에도 같은 검사를 거친다.
  await refreshAfter401(revision, rejected.token, rejected.snapshot);
  if (await attempt()) throw new AdminSessionChanged();
};

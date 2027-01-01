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
  loginRetrySnapshot,
  sessionRevision,
  startSession,
  verifiedOwner,
} from './auth/adminSession';
import { LoginRetryRequired, LoginStateError } from './auth/authErrors';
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
  const before = loginRetrySnapshot();
  return withAdminAuthLock(async (assertHeld) => {
    const current = sessionRevision();
    if (current !== revision) {
      // 로그인 화면은 소유자를 확인하지 못해 정상 갱신도 세션 변경으로 볼 수 있다.
      // 구버전 탭은 계정이 바뀌어도 epoch를 갱신하지 않아 사용자도 비교한다.
      const after = loginRetrySnapshot();
      if (
        after.epoch === before.epoch &&
        after.marker?.trim() &&
        after.marker !== before.marker &&
        before.subject?.trim() &&
        before.subject === after.subject
      )
        throw new LoginRetryRequired(current, after.marker);
      throw new AdminSessionChanged();
    }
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
    // 다른 탭이 이미 교체한 세션은 이전 로그인 응답으로 무효화하지 않는다.
    assertSessionRevision(revision);
    try {
      // 2xx 헤더로 쿠키가 바뀐 뒤 임대를 잃었다면 이전 계정 요청도 차단한다.
      assertHeld();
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

const passwordChangeKey = STORAGE_KEYS.ADMIN_PASSWORD_CHANGE;
// 서버에서 변경을 거절했음을 확인할 수 있는 응답만 예약을 되돌린다.
const passwordRejections = new Set([400, 401, 403, 409, 422]);

function reservePasswordChange(previous: string | null) {
  const epoch = localStorage.getItem(STORAGE_KEYS.ADMIN_SESSION_EPOCH) ?? '';
  const prefix = 'pending:' + epoch + ':';
  const current = localStorage.getItem(passwordChangeKey);
  if (current?.startsWith(prefix))
    throw new Error(
      '비밀번호 변경 결과를 확인할 수 없어요. 다시 로그인해 주세요.',
    );
  // 앞선 요청이 거절되어 예약 전의 값으로 돌아갔을 수도 있다.
  if (previous?.startsWith(prefix))
    throw new Error(
      '다른 요청과 겹쳤어요. 결과를 확인한 후 다시 시도해 주세요.',
    );
  if (current !== previous)
    throw new Error('이미 비밀번호가 변경됐어요. 다시 확인해 주세요.');

  const pending = prefix + createUuid();
  try {
    localStorage.setItem(passwordChangeKey, pending);
  } catch {
    throw new AuthCheckUnavailable();
  }

  return (response: Response) => {
    // 응답 유실이나 서버 오류로 결과가 불확실하면 예약을 유지한다.
    try {
      if (localStorage.getItem(passwordChangeKey) !== pending) return;
      if (response.ok) {
        localStorage.setItem(passwordChangeKey, createUuid());
      } else if (passwordRejections.has(response.status)) {
        if (previous === null) localStorage.removeItem(passwordChangeKey);
        else localStorage.setItem(passwordChangeKey, previous);
      }
    } catch {
      // 성공한 변경은 그대로 반환하고 예약을 복원하지 못한 401은 재시도하지 않는다.
      if (response.status === 401) throw new AuthCheckUnavailable();
    }
  };
}

export const changePassword = async (
  payload: ChangePasswordPayload,
  revision: number,
): Promise<void> => {
  // 비밀번호 변경은 갱신 쿠키만 교체한다. 초안 세션이나 접근 토큰 갱신 기록은 바꾸지 않는다.
  const previous = localStorage.getItem(passwordChangeKey);
  const owner = verifiedOwner();
  const attempt = () =>
    withAdminAuthLock(async (assertHeld) => {
      const token = await currentSessionToken(revision);
      assertSession(revision);
      if (!token || !owner || verifiedOwner() !== owner)
        throw new AdminSessionChanged();
      assertHeld(DEFAULT_TIMEOUT_MS);
      const snapshot = refreshSnapshot();
      const finish = reservePasswordChange(previous);
      const expired = await fetchAndReadWithTimeout(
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
          finish(response);
          if (response.status === 401) return true;
          if (!response.ok)
            await handleResponse(response, '비밀번호 변경에 실패했습니다.');
          return false;
        },
      );
      assertSessionRevision(revision);
      assertHeld();
      if (expired) {
        if (localStorage.getItem(passwordChangeKey) !== previous)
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

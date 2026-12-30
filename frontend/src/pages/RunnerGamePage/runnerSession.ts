import { createUuid } from '@/utils/createUuid';
import { DAY_MS, runnerDayStart } from '@/utils/runnerTime';

export const BEST_SCORE_KEY = 'bestScore';
export const BEST_SCORE_RUN_TOKEN_KEY = 'bestScoreRunToken';
export const SAVED_SCORE_KEY = 'runner_saved_score';
export const NICKNAME_KEY = 'runner_nickname';
const LEGACY_BEST_SCORE_KEY = 'runner_best_score';
const SESSION_ID_KEY = 'sessionId';
const SESSION_EXPIRES_KEY = 'sessionExpiresAt';
const RUN_TOKEN_TTL_MS = 60 * 60 * 1000;

/**
 * 저장소의 최고점을 읽는다. 읽기 전에 런 토큰 마감이 지난 미저장 기록을 정리하고(expireUnsavedBestScore),
 * 예전 키(runner_best_score)를 옮긴다. 정리를 여기서 해서 호출 순서와 무관하게 만료 기록이 HI로 올라오지 않는다.
 */
export function getInitialBestScore(): number {
  expireUnsavedBestScore();
  const newVal = parseInt(localStorage.getItem(BEST_SCORE_KEY) ?? '0', 10) || 0;
  const oldVal =
    parseInt(localStorage.getItem(LEGACY_BEST_SCORE_KEY) ?? '0', 10) || 0;
  const best = Math.max(newVal, oldVal);
  if (oldVal > 0) {
    localStorage.setItem(BEST_SCORE_KEY, String(best));
    localStorage.removeItem(LEGACY_BEST_SCORE_KEY);
  }
  return best;
}

function clearSession() {
  localStorage.removeItem(NICKNAME_KEY);
  localStorage.removeItem(SESSION_ID_KEY);
  localStorage.removeItem(SESSION_EXPIRES_KEY);
  localStorage.removeItem(BEST_SCORE_KEY);
  localStorage.removeItem(BEST_SCORE_RUN_TOKEN_KEY);
  localStorage.removeItem(SAVED_SCORE_KEY);
  localStorage.removeItem(LEGACY_BEST_SCORE_KEY);
}

/**
 * 세션(닉네임·sessionId·최고점·런 토큰)은 KST 자정에 만료된다. 닉네임이 없어도 마찬가지다.
 * 점수 저장은 하루 단위라, 어제 최고점이 남아 있으면 그보다 낮은 오늘 점수가 신기록이 아니어서 제출되지 않는다.
 */
export function expireSession() {
  const expiresAtStr = localStorage.getItem(SESSION_EXPIRES_KEY);
  if (expiresAtStr) {
    if (Date.now() >= parseInt(expiresAtStr, 10)) clearSession();
    return;
  }
  // 만료 시각 없이 남은 기록은 언제 것인지 알 수 없어 지운다 (예전 버전에서 닉네임 없이 쌓인 최고점 등)
  const hasRecord = [NICKNAME_KEY, BEST_SCORE_KEY, LEGACY_BEST_SCORE_KEY].some(
    (key) => localStorage.getItem(key) !== null,
  );
  if (hasRecord) clearSession();
}

/**
 * 런 토큰 마감(발급 후 1시간)이 지났고 BE에 저장되지 않은 최고점을 버린다. BE가 990-3으로 거절할 기록이라,
 * 남겨 두면 그보다 낮은 다음 판이 신기록이 아니어서 제출되지 않는다.
 * 그보다 낮은 점수가 저장돼 있으면 최고점을 그 점수로 되돌린다(랭킹에 있는 기록보다 낮은 판이 신기록으로 보이지 않게).
 * 이미 저장된 기록은 다시 보내지 않으므로 그대로 두고, 토큰 없는 기록은 BE 1단계에서 받으므로 남긴다.
 */
export function expireUnsavedBestScore() {
  const expiresAt = getRunTokenExpiresAt(
    localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY),
  );
  if (expiresAt === null || Date.now() < expiresAt) return;
  const best = parseInt(localStorage.getItem(BEST_SCORE_KEY) ?? '0', 10) || 0;
  const saved = parseInt(localStorage.getItem(SAVED_SCORE_KEY) ?? '0', 10) || 0;
  if (best <= saved) return;
  if (saved > 0) localStorage.setItem(BEST_SCORE_KEY, String(saved));
  else localStorage.removeItem(BEST_SCORE_KEY);
  localStorage.removeItem(BEST_SCORE_RUN_TOKEN_KEY);
}

export function getStoredNickname(): string {
  expireSession();
  return localStorage.getItem(NICKNAME_KEY) ?? '';
}

export function isCurrentRunnerSession(day: number, sessionId: string) {
  return (
    runnerDayStart() === day &&
    localStorage.getItem(SESSION_ID_KEY) === sessionId
  );
}

export function refreshSessionExpiry() {
  localStorage.setItem(SESSION_EXPIRES_KEY, String(runnerDayStart() + DAY_MS));
}

// 자정을 넘겨 열린 화면에서만 닉네임을 이어 쓴다. 다른 탭에서 이미 연 오늘의 세션은 보존한다.
export function readRunnerSession(continuing = false) {
  const previousName = continuing ? localStorage.getItem(NICKNAME_KEY) : null;
  const nickname = getStoredNickname() || previousName || '';
  if (nickname) localStorage.setItem(NICKNAME_KEY, nickname);
  const sessionId = getOrCreateSessionId();
  refreshSessionExpiry();
  const bestScore = getInitialBestScore();
  return {
    day: runnerDayStart(),
    sessionId,
    nickname,
    bestScore,
    token:
      bestScore > 0 ? localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY) : null,
    savedScore: parseInt(localStorage.getItem(SAVED_SCORE_KEY) ?? '0', 10) || 0,
  };
}

/**
 * BE 저장에 성공한 점수를 남긴다. 성공 콜백은 페이지를 떠난 뒤에도 불리므로 두 가지를 막는다.
 * 응답이 자정을 넘겨 오면 새 세션에 어제 점수를 쓰지 않고(sessionId 비교),
 * 응답이 역순으로 오면 더 높은 저장 점수를 낮은 점수로 덮지 않는다.
 */
export function markScoreSaved(score: number, sessionId: string) {
  if (localStorage.getItem(SESSION_ID_KEY) !== sessionId) return;
  const saved = parseInt(localStorage.getItem(SAVED_SCORE_KEY) ?? '0', 10) || 0;
  if (score > saved) localStorage.setItem(SAVED_SCORE_KEY, String(score));
}

/**
 * BE가 거절한 최고점을 저장소에서 지운다. localStorage는 탭끼리 공유하므로,
 * 그사이 다른 탭이 다른 기록을 써 뒀으면 그 기록과 토큰은 남긴다.
 */
export function removeStoredBestScore(score: number) {
  if (localStorage.getItem(BEST_SCORE_KEY) !== String(score)) return;
  localStorage.removeItem(BEST_SCORE_KEY);
  localStorage.removeItem(BEST_SCORE_RUN_TOKEN_KEY);
}

/**
 * 런 토큰("{발급 epoch ms}.{서명}")으로 그 기록을 제출할 수 있는 마감 시각을 구한다.
 * BE는 발급(게임 시작) 후 1시간이 지난 토큰을 990-3으로 거절한다. 서명은 BE만 검증할 수 있어 발급 시각만 읽는다.
 */
export function getRunTokenExpiresAt(runToken: string | null): number | null {
  if (!runToken) return null;
  const issuedAt = Number(runToken.split('.')[0]);
  if (!Number.isSafeInteger(issuedAt) || issuedAt <= 0) return null;
  return issuedAt + RUN_TOKEN_TTL_MS;
}

export function getOrCreateSessionId(): string {
  const stored = localStorage.getItem(SESSION_ID_KEY);
  if (stored) return stored;
  const id = createUuid();
  localStorage.setItem(SESSION_ID_KEY, id);
  return id;
}

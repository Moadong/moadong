export const BEST_SCORE_KEY = 'bestScore';
export const BEST_SCORE_RUN_TOKEN_KEY = 'bestScoreRunToken';
export const SAVED_SCORE_KEY = 'runner_saved_score';
export const NICKNAME_KEY = 'runner_nickname';
const LEGACY_BEST_SCORE_KEY = 'runner_best_score';
const SESSION_ID_KEY = 'sessionId';
const SESSION_EXPIRES_KEY = 'sessionExpiresAt';

export function getInitialBestScore(): number {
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
 * 랭킹이 하루 단위라, 어제 최고점이 남아 있으면 그보다 낮은 오늘 점수가 신기록이 아니어서 제출되지 않는다.
 */
export function expireSession() {
  const expiresAtStr = localStorage.getItem(SESSION_EXPIRES_KEY);
  if (expiresAtStr) {
    if (Date.now() > parseInt(expiresAtStr, 10)) clearSession();
    return;
  }
  // 만료 시각 없이 남은 기록은 언제 것인지 알 수 없어 지운다 (예전 버전에서 닉네임 없이 쌓인 최고점 등)
  const hasRecord = [NICKNAME_KEY, BEST_SCORE_KEY, LEGACY_BEST_SCORE_KEY].some(
    (key) => localStorage.getItem(key) !== null,
  );
  if (hasRecord) clearSession();
}

export function getStoredNickname(): string {
  expireSession();
  return localStorage.getItem(NICKNAME_KEY) ?? '';
}

export function refreshSessionExpiry() {
  const KST_OFFSET = 9 * 60 * 60 * 1000;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const nowKST = Date.now() + KST_OFFSET;
  const msUntilMidnight = MS_PER_DAY - (nowKST % MS_PER_DAY);
  localStorage.setItem(
    SESSION_EXPIRES_KEY,
    String(Date.now() + msUntilMidnight),
  );
}

export function getOrCreateSessionId(): string {
  const stored = localStorage.getItem(SESSION_ID_KEY);
  if (stored) return stored;
  const id = crypto.randomUUID();
  localStorage.setItem(SESSION_ID_KEY, id);
  return id;
}

import { STORAGE_KEYS } from '@/constants/storageKeys';
import { createUuid } from '@/utils/createUuid';
import {
  AdminSessionChanged,
  AuthCheckUnavailable,
  type LoginRetryRequired,
} from './authErrors';
import { verifyToken } from './verifyToken';

export { AdminSessionChanged, AuthCheckUnavailable } from './authErrors';

const key = STORAGE_KEYS.ACCESS_TOKEN;
const rotationKey = STORAGE_KEYS.ADMIN_TOKEN_ROTATION;
const epochKey = STORAGE_KEYS.ADMIN_SESSION_EPOCH;
let epoch = localStorage.getItem(epochKey);
let rotation = localStorage.getItem(rotationKey);
let token = localStorage.getItem(key);
const incompleteKey = STORAGE_KEYS.ADMIN_LOGIN_INCOMPLETE;
// 저장소 쓰기가 전부 실패해도 같은 세션의 요청은 이 탭에서 계속 막는다.
let failedEpoch: string | null | undefined;
let revision = 0;
let owner: string | undefined;
const listeners = new Set<() => void>();

// sub는 서로 다른 사용자를 걸러내는 용도다. 권한은 서버 응답으로만 확인한다.
function subject(value: string | null): string | undefined {
  const part = value?.split('.')[1];
  if (!part) return;
  try {
    const { sub } = JSON.parse(
      atob(part.replace(/-/g, '+').replace(/_/g, '/')),
    );
    return typeof sub === 'string' && sub ? sub : undefined;
  } catch {
    return undefined;
  }
}

// 로그인 재시도 안내에만 사용한다. sub는 현재 탭에서만 비교하고 오류나 인계 기록에 남기지 않는다.
export function loginRetrySnapshot() {
  return {
    epoch: localStorage.getItem(epochKey),
    marker: localStorage.getItem(rotationKey),
    subject: subject(localStorage.getItem(key)),
  };
}

type LoginRetrySnapshot = ReturnType<typeof loginRetrySnapshot>;

export function sameUserRotationMarker(
  before: LoginRetrySnapshot,
  after: LoginRetrySnapshot,
): string | undefined {
  if (before.epoch !== after.epoch) return;
  if (!after.marker?.trim() || after.marker === before.marker) return;
  // 구버전 탭은 계정이 바뀌어도 epoch를 갱신하지 않아 사용자도 비교한다.
  if (!before.subject?.trim() || before.subject !== after.subject) return;
  return after.marker;
}

export function isCurrentLoginRetry(error: LoginRetryRequired) {
  // 구버전 탭이 같은 토큰으로 다시 로그인하면 세션 번호는 그대로이고 마커만 사라진다.
  return (
    error.revision === sessionRevision() &&
    error.marker === localStorage.getItem(rotationKey)
  );
}

type RotationStatus = 'ready' | 'checking' | 'unavailable';
let status: RotationStatus = 'ready';
let candidate:
  | { value: string; marker: string; done: Promise<void> }
  | undefined;
const rotationListeners = new Set<() => void>();

export function subscribeRotation(listener: () => void) {
  rotationListeners.add(listener);
  return () => {
    rotationListeners.delete(listener);
  };
}
export const rotationStatus = () => status;
function setStatus(next: RotationStatus) {
  status = next;
  rotationListeners.forEach((notify) => notify());
}

function replaceSession(next: string | null, clubId?: string) {
  token = next;
  epoch = localStorage.getItem(epochKey);
  rotation = localStorage.getItem(rotationKey);
  owner = clubId;
  revision++;
  candidate = undefined;
  setStatus('ready');
  listeners.forEach((notify) => notify());
}

function writeOptional(name: string, value: string | null) {
  if (value === null) localStorage.removeItem(name);
  else localStorage.setItem(name, value);
}

function restoreIfUnchanged(
  name: string,
  written: string | null,
  before: string | null,
) {
  try {
    if (localStorage.getItem(name) === written) writeOptional(name, before);
  } catch {
    // 복원도 실패한 경우 불완전한 로컬 상태로 다음 제출을 보내지 않는다.
    setStatus('unavailable');
  }
}

function storeToken(next: string | null, marker: string | null) {
  const before = localStorage.getItem(rotationKey);
  try {
    writeOptional(rotationKey, marker);
    writeOptional(key, next);
  } catch {
    // 쿠키가 이미 교체됐을 수 있다. 이 탭이 남긴 마커만 되돌리고 재전송을 막는다.
    restoreIfUnchanged(rotationKey, marker, before);
    throw new AuthCheckUnavailable();
  }
}

export function startSession(next: string | null, clubId?: string) {
  // 명시적 로그인마다 별도 식별자를 쓴다. 이전 로그인과 첫 갱신 마커(null)가 같을 수 있다.
  const nextEpoch = next ? createUuid() : null;
  const oldEpoch = localStorage.getItem(epochKey);
  try {
    writeOptional(epochKey, nextEpoch);
    storeToken(next, null);
  } catch {
    restoreIfUnchanged(epochKey, nextEpoch, oldEpoch);
    throw new AuthCheckUnavailable();
  }
  if (next && clubId) {
    localStorage.removeItem(incompleteKey);
    failedEpoch = undefined;
  }
  replaceSession(next, clubId);
}

// 로그인 응답에서 이미 쿠키가 바뀌었을 수 있어 이전 세션으로 복원하지 않는다.
// 개별 키가 실패해도 나머지 인증 정보를 지우고, 명시적 재로그인 전 갱신을 막는다.
export function invalidateLogin() {
  for (const name of [
    key,
    rotationKey,
    epochKey,
    STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO,
    STORAGE_KEYS.ADMIN_CLUB_ID,
  ]) {
    try {
      localStorage.removeItem(name);
    } catch {
      /* 다른 키의 정리를 계속한다. */
    }
  }
  failedEpoch = localStorage.getItem(epochKey);
  try {
    localStorage.setItem(incompleteKey, '1');
  } catch {
    // 저장소 자체가 막혀도 이 탭에서는 계속 차단한다.
  }
  replaceSession(null);
}

function isRotation(next: string | null, marker: string | null) {
  const previous = subject(token);
  return (
    !!marker &&
    marker !== rotation &&
    !!owner &&
    !!previous &&
    previous === subject(next)
  );
}

export function sessionRevision() {
  // storage 이벤트보다 먼저 읽어도 검증 전의 토큰으로 전송하지 않는다.
  const current = localStorage.getItem(key);
  const currentEpoch = localStorage.getItem(epochKey);
  if (
    currentEpoch !== epoch ||
    (current !== token &&
      !isRotation(current, localStorage.getItem(rotationKey)))
  ) {
    epoch = currentEpoch;
    token = current;
    rotation = localStorage.getItem(rotationKey);
    owner = undefined;
    candidate = undefined;
    status = 'ready';
    const updated = ++revision;
    // React가 스냅샷을 읽는 도중 구독자를 호출하지 않는다. 이벤트가 먼저 처리되면 중복 알림을 생략한다.
    queueMicrotask(() => {
      if (revision !== updated) return;
      rotationListeners.forEach((notify) => notify());
      listeners.forEach((notify) => notify());
    });
  }
  return revision;
}

// 이미 처리된 저장 결과는 같은 세션의 일시적인 확인 실패 때문에 버리지 않는다.
// 새 요청을 보내는 경계에서는 반드시 currentSessionToken과 assertSession을 사용한다.
export function assertSessionRevision(expected: number) {
  if (sessionRevision() !== expected) throw new AdminSessionChanged();
}

export function assertSession(expected: number) {
  assertSessionRevision(expected);
  if (localStorage.getItem(incompleteKey)) throw new AuthCheckUnavailable();
  if (failedEpoch !== undefined) {
    // 다른 탭에서 로그인 저장을 끝냈다면 새 소유자를 다시 검증할 수 있다.
    if (!epoch || !token || epoch === failedEpoch)
      throw new AuthCheckUnavailable();
    failedEpoch = undefined;
  }
  if (status !== 'ready' || localStorage.getItem(key) !== token)
    throw new AuthCheckUnavailable();
}
// 비동기 검사 뒤 다른 로그인이 완료될 수 있으므로 세션을 바꾸는 호출과 같은 작업에서 검사한다.
export function assertSessionAndCheckStartingToken(
  expected: number,
  previous: string | null,
) {
  assertSession(expected);
  return token === previous;
}

export function verifiedOwner() {
  sessionRevision();
  return owner;
}

export function confirmOwner(expected: number, clubId: string) {
  assertSession(expected);
  if (owner && owner !== clubId) throw new AdminSessionChanged();
  owner = clubId;
}

export function rotateToken(expected: number, next: string) {
  assertSession(expected);

  const previous = subject(token);
  if (previous && previous !== subject(next)) throw new AdminSessionChanged();
  // 같은 접근 토큰이 발급돼도 갱신 쿠키는 교체되므로 새 마커를 남긴다.
  // 토큰이나 계정 식별자를 복제하지 않고 갱신과 명시적 로그인을 구분한다.
  const marker = createUuid();
  storeToken(next, marker);
  rotation = marker;
  token = next;
  return rotation;
}

// 검증은 탭별로 진행한다. 같은 사용자라도 서버가 소유자를 확인하기 전에는 전송하지 않는다.
function checkRotation(
  value: string,
  marker: string,
  clubId: string,
): Promise<void> {
  if (candidate?.marker === marker && candidate.value === value)
    return candidate.done;
  const expected = revision;
  const done = verifyToken(value, clubId)
    .then(
      (valid) => (valid ? ('ready' as const) : ('changed' as const)),
      (error) =>
        error instanceof AdminSessionChanged
          ? ('changed' as const)
          : ('unavailable' as const),
    )
    .then((result) => {
      // 더 최근의 검증이나 새 세션이 이미 대체했다면 건드리지 않는다.
      if (candidate?.done !== done) return;
      candidate = undefined;
      // 같은 토큰으로 로그인하면 마커만 사라지고 토큰 변경 이벤트는 오지 않는다.
      // 현재 저장값으로 다시 판단해 이전 검증이 checking에 남지 않도록 한다.
      if (
        expected !== revision ||
        localStorage.getItem(key) !== value ||
        localStorage.getItem(rotationKey) !== marker
      ) {
        return retryRotation();
      }
      if (result === 'changed') {
        replaceSession(value);
        return;
      }
      if (result === 'ready') {
        token = value;
        rotation = marker;
      }
      setStatus(result);
    });
  candidate = { value, marker, done };
  setStatus('checking');
  return done;
}

export function retryRotation() {
  const next = localStorage.getItem(key);
  const marker = localStorage.getItem(rotationKey);
  if (next && owner && marker && isRotation(next, marker)) {
    return checkRotation(next, marker, owner);
  }
  if (next !== token || status !== 'ready') replaceSession(next);
}

export async function currentSessionToken(expected: number) {
  if (sessionRevision() !== expected) throw new AdminSessionChanged();
  if (status === 'unavailable') throw new AuthCheckUnavailable();
  // 다른 탭이 잠금을 풀면 storage 이벤트보다 먼저 이 탭이 잠금을 얻을 수 있다.
  // 메모리와 저장소의 토큰이 다르면 진행 중인 소유자 검증을 공유한다.
  if (localStorage.getItem(key) !== token) await retryRotation();
  // 기다리는 사이 다음 갱신이 시작됐다면 이전 응답으로 전송을 결정하지 않는다.
  while (candidate && revision === expected && status === 'checking') {
    const pending = candidate;
    await pending.done;
    if (candidate === pending) break;
  }
  assertSession(expected);
  return token;
}

function onStorage(event: StorageEvent) {
  // 같은 토큰으로 로그인하면 accessToken 이벤트가 오지 않는다.
  if (event.key === epochKey) {
    const current = localStorage.getItem(epochKey);
    if (
      current !== epoch &&
      current === event.newValue &&
      localStorage.getItem(key) === token
    )
      replaceSession(token);
    return;
  }
  if (event.key !== key && event.key !== null) return;
  const next = localStorage.getItem(key);
  const marker = localStorage.getItem(rotationKey);
  if (localStorage.getItem(epochKey) !== epoch) {
    replaceSession(next);
    return;
  }
  if (
    next &&
    marker &&
    owner &&
    event.newValue === next &&
    isRotation(next, marker)
  ) {
    void checkRotation(next, marker, owner);
    return;
  }
  // 연속 갱신 중 뒤늦게 전달된 이전 이벤트와 이미 검증한 이벤트를 무시한다.
  if (
    marker &&
    next &&
    owner &&
    event.newValue !== null &&
    (isRotation(next, marker) || (token === next && marker === rotation))
  )
    return;
  replaceSession(next);
}

export function subscribeSession(notify: () => void) {
  listeners.add(notify);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(notify);
    if (!listeners.size) window.removeEventListener('storage', onStorage);
  };
}

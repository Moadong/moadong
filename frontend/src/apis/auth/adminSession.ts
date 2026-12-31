import { STORAGE_KEYS } from '@/constants/storageKeys';
import { createUuid } from '@/utils/createUuid';
import { AdminSessionChanged, AuthCheckUnavailable } from './authErrors';
import { verifyToken } from './verifyToken';

export { AdminSessionChanged, AuthCheckUnavailable } from './authErrors';

const key = STORAGE_KEYS.ACCESS_TOKEN;
const rotationKey = STORAGE_KEYS.ADMIN_TOKEN_ROTATION;
let rotation = localStorage.getItem(rotationKey);
let token = localStorage.getItem(key);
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
  rotation = localStorage.getItem(rotationKey);
  owner = clubId;
  revision++;
  candidate = undefined;
  setStatus('ready');
  listeners.forEach((notify) => notify());
}

export function startSession(next: string | null, clubId?: string) {
  localStorage.removeItem(rotationKey);
  if (next) localStorage.setItem(key, next);
  else localStorage.removeItem(key);
  replaceSession(next, clubId);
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
  if (
    current !== token &&
    !isRotation(current, localStorage.getItem(rotationKey))
  ) {
    token = current;
    rotation = localStorage.getItem(rotationKey);
    owner = undefined;
    revision++;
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
  if (next === token) return;
  // 토큰이나 계정 식별자를 복제하지 않고 갱신과 명시적 로그인을 구분한다.
  rotation = createUuid();
  localStorage.setItem(rotationKey, rotation);
  localStorage.setItem(key, next);
  token = next;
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
  if (event.key !== key && event.key !== null) return;
  const next = localStorage.getItem(key);
  const marker = localStorage.getItem(rotationKey);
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

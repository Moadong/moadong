import { STORAGE_KEYS } from '@/constants/storageKeys';

export class AdminSessionChanged extends Error {
  constructor() {
    super('계정이 변경됐어요. 편집하던 계정으로 다시 로그인해 주세요.');
  }
}

const key = STORAGE_KEYS.ACCESS_TOKEN;
let token = localStorage.getItem(key);
let revision = 0;
let owner: string | undefined;
const listeners = new Set<() => void>();

// 같은 계정의 검증된 갱신만 기존 편집 세션을 이어간다.
function replaceSession(next: string | null, clubId?: string) {
  token = next;
  owner = clubId;
  revision++;
  listeners.forEach((notify) => notify());
}

export function startSession(next: string | null, clubId?: string) {
  if (next) localStorage.setItem(key, next);
  else localStorage.removeItem(key);
  replaceSession(next, clubId);
}

export function sessionRevision() {
  // storage 이벤트보다 먼저 저장하거나 응답이 도착할 수 있다.
  const current = localStorage.getItem(key);
  if (current !== token) {
    token = current;
    owner = undefined;
    revision++;
  }
  return revision;
}

export function assertSession(expected: number) {
  if (sessionRevision() !== expected) throw new AdminSessionChanged();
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
  localStorage.setItem(key, next);
  token = next;
}

function onStorage(event: StorageEvent) {
  if (event.key !== key && event.key !== null) return;
  const next = localStorage.getItem(key);
  if (next !== token || event.oldValue !== event.newValue) replaceSession(next);
  else listeners.forEach((notify) => notify());
}

export function subscribeSession(notify: () => void) {
  listeners.add(notify);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(notify);
    if (!listeners.size) window.removeEventListener('storage', onStorage);
  };
}

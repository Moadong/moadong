import { STORAGE_KEYS } from '@/constants/storageKeys';
import { HttpError } from '@/errors';
import { inStudentApp } from './appSession';

const key = STORAGE_KEYS.STUDENT_LOGIN_ACCESS_TOKEN;
type Change = 'login' | 'logout' | 'expired' | 'external';
const listeners = new Set<(change: Change) => void>();
let expired = false;

export function subscribeStudentSession(listener: (change: Change) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(change: Change) {
  expired = change === 'expired';
  listeners.forEach((listener) => listener(change));
}

export const studentLoginToken = () =>
  inStudentApp()
    ? (window.__MOADONG_STUDENT_TOKEN__ ?? null)
    : localStorage.getItem(key);

export function setStudentSession(token: string | null) {
  if (token) localStorage.setItem(key, token);
  else localStorage.removeItem(key);
  notify(token ? 'login' : 'logout');
}

// sub는 계정이 달라진 요청을 차단하는 데만 사용한다. 인증은 서버가 담당한다.
export function studentSubject(token: string) {
  try {
    const part = token.split('.')[1];
    const { sub } = JSON.parse(
      atob(part.replace(/-/g, '+').replace(/_/g, '/')),
    );
    return typeof sub === 'string' && sub ? sub : undefined;
  } catch {
    return undefined;
  }
}

function sameStudent(before: string, after: string) {
  const subject = studentSubject(before);
  return !!subject && subject === studentSubject(after);
}

window.addEventListener('storage', ({ key: changed, oldValue, newValue }) => {
  if (changed !== key && changed !== null) return;
  if (oldValue && newValue && sameStudent(oldValue, newValue)) return;
  notify('external');
});

function sessionError() {
  return new HttpError(401, 'Unauthorized', 'STUDENT_OAUTH_EXPIRED');
}

// 갱신 거부 직후 병렬 요청과 후속 요청을 임의로 익명 신원으로 보내지 않는다.
export function readStudentLogin() {
  const token = studentLoginToken();
  if (token) expired = false;
  else if (expired) throw sessionError();
  return token;
}

export function currentStudentToken(previous: string) {
  const current = studentLoginToken();
  if (!current || (previous !== current && !sameStudent(previous, current))) {
    throw sessionError();
  }
  return current;
}

export function expireStudentSession(expected: string): never {
  if (studentLoginToken() === expected) {
    localStorage.removeItem(key);
    notify('expired');
  }
  throw sessionError();
}

export function rotateStudentToken(previous: string, next: string) {
  const current = currentStudentToken(previous);
  if (current !== previous) return current;
  if (!sameStudent(previous, next)) expireStudentSession(previous);
  if (inStudentApp()) window.__MOADONG_STUDENT_TOKEN__ = next;
  else localStorage.setItem(key, next);
  return next;
}

// 쿠키를 교체하는 응답은 로그인·갱신·로그아웃 순서가 뒤집히면 안 된다.
// Web Locks가 없는 웹뷰에서도 같은 탭의 요청은 순서대로 보낸다.
let queue = Promise.resolve();
export async function withStudentCookieLock<T>(
  run: () => Promise<T>,
): Promise<T> {
  if (navigator.locks)
    return navigator.locks.request('moadong-student-oauth', run);
  const result = queue.then(run);
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

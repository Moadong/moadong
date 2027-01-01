import { STORAGE_KEYS } from '@/constants/storageKeys';
import { createUuid } from '@/utils/createUuid';
import { AdminSessionChanged, AuthCheckUnavailable } from './authErrors';
import {
  fallbackWaitMs,
  handoffName,
  handoffStore,
  propagationWaitMs,
} from './handoffStore';

const key = STORAGE_KEYS.ADMIN_REFRESH_LEASE;
// 갱신과 소유자 확인의 개별 제한 시간(각 10초)에 여유를 둔다.
const leaseMs = 25000;
const leaseRetryMs = 100;
const leasePropagationMs = 30;

export type AssertHeld = (requiredMs?: number) => void;
type LockedTask<T> = (assertHeld: AssertHeld) => Promise<T>;
let queue = Promise.resolve();

// 구버전의 갱신과 같은 이름과 임대 키를 사용한다. 잠금 안에서 다른 인증 작업을 기다리지 않는다.
type SessionChange = { epoch: string | null; completed: number };
function sessionEpoch() {
  if (localStorage.getItem(STORAGE_KEYS.ADMIN_LOGIN_INCOMPLETE))
    return 'incomplete';
  // 로그인 식별자가 도입되기 전에 열린 세션도 로그아웃과 구별한다. 토큰 자체는 공유하지 않는다.
  return (
    localStorage.getItem(STORAGE_KEYS.ADMIN_SESSION_EPOCH) ??
    (localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) ? 'legacy' : null)
  );
}

// 쿠키가 먼저 전환되고 이 탭의 저장값과 storage 이벤트는 늦게 도착할 수 있다.
// 갱신과 별도로 세션 교체 기록을 남겨 새 쿠키로 이전 요청을 보내지 않는다.
export async function withAdminAuthLock<T>(
  run: LockedTask<T>,
  kind: 'account' | 'refresh' = 'account',
): Promise<T> {
  const initial = sessionEpoch();
  const started = Date.now();
  let changed = false;
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel(handoffName + '-session');
    channel.addEventListener('message', ({ data }) => {
      if (data?.epoch !== initial) changed = true;
    });
  } catch {
    // 알림이 없는 환경에서는 잠금 획득 후 저장된 기록으로 확인한다.
  }
  try {
    return await acquire(async (assertHeld) => {
      const last = await handoffStore<SessionChange>('session');
      // 갱신은 observeRefresh가 저장소 장애 시 전파 대기를 이미 수행한다.
      if (last === undefined && kind === 'account' && !changed)
        await new Promise((resolve) => setTimeout(resolve, fallbackWaitMs));
      const age = last ? Date.now() - last.completed : Infinity;
      if (
        changed ||
        initial !== sessionEpoch() ||
        (last &&
          age >= 0 &&
          age < leaseMs &&
          last.completed >= started - propagationWaitMs &&
          last.epoch !== initial)
      )
        throw new AdminSessionChanged();
      assertHeld();
      try {
        return await run(assertHeld);
      } finally {
        const epoch = sessionEpoch();
        if (initial !== epoch) {
          const record = { epoch, completed: Date.now() };
          try {
            channel?.postMessage(record);
          } catch {
            /* 완료 기록으로도 확인한다. */
          }
          await handoffStore('session', record);
        }
      }
    });
  } finally {
    channel?.close();
  }
}

async function acquire<T>(run: LockedTask<T>): Promise<T> {
  if (navigator.locks) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), leaseMs);
    try {
      return await navigator.locks.request(
        handoffName,
        { signal: controller.signal },
        async () => {
          // 대기 중인 요청만 취소한다. 획득 후에는 각 요청의 제한 시간을 적용한다.
          clearTimeout(timeout);
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          return run(() => {});
        },
      );
    } catch (error) {
      if (controller.signal.aborted) throw new AuthCheckUnavailable();
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  // 같은 탭에서는 임대 재시도 중인 로그아웃보다 뒤의 갱신이 앞서지 않게 한다.
  const deadline = performance.now() + leaseMs;
  const result = queue.then(() => runWithLease(run, deadline));
  queue = result.then(
    () => {},
    () => {},
  );
  return result;
}

async function runWithLease<T>(
  run: LockedTask<T>,
  deadline: number,
): Promise<T> {
  // 구형 웹뷰의 localStorage는 원자적인 잠금을 제공하지 않는다.
  // 동시에 기록한 탭끼리 양보할 수 있게 전파 후 임대권을 재확인한다.
  while (performance.now() < deadline) {
    const expires = Number(localStorage.getItem(key)?.split(':')[0]);
    const now = Date.now();
    if (expires && expires > now && expires <= now + leaseMs) {
      await new Promise((resolve) => setTimeout(resolve, leaseRetryMs));
      continue;
    }
    const lease = String(now + leaseMs) + ':' + createUuid();
    try {
      localStorage.setItem(key, lease);
    } catch {
      throw new AuthCheckUnavailable();
    }
    try {
      await new Promise((resolve) => setTimeout(resolve, leasePropagationMs));
      if (localStorage.getItem(key) !== lease) continue;
      if (performance.now() >= deadline || Date.now() >= now + leaseMs) break;
      return await run((requiredMs = 0) => {
        if (
          localStorage.getItem(key) !== lease ||
          Date.now() + requiredMs >= now + leaseMs
        )
          throw new AuthCheckUnavailable();
      });
    } finally {
      try {
        if (localStorage.getItem(key) === lease) localStorage.removeItem(key);
      } catch {
        // 임대 키는 만료된다. 정리 오류로 이미 완료한 갱신 결과를 버리지 않는다.
      }
    }
  }
  throw new AuthCheckUnavailable();
}

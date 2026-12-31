import { STORAGE_KEYS } from '@/constants/storageKeys';
import { createUuid } from '@/utils/createUuid';
import { AuthCheckUnavailable } from './authErrors';

const key = STORAGE_KEYS.ADMIN_REFRESH_LEASE;
// 갱신과 소유자 확인의 개별 제한 시간(각 10초)에 여유를 둔다.
const leaseMs = 25000;

export async function withRefreshLock<T>(run: () => Promise<T>): Promise<T> {
  if (navigator.locks)
    return navigator.locks.request('moadong-admin-refresh', async () => {
      // 다른 탭이 잠금을 놓아도 저장소 변경이 아직 보이지 않을 수 있어 다음 작업에서 확인한다.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      return run();
    });

  // 구형 웹뷰의 localStorage는 원자적인 잠금을 제공하지 않는다.
  // 중복 실행을 줄이되 응답 반영 시에도 반드시 원래 세션과 토큰을 대조한다.
  const deadline = Date.now() + leaseMs;
  while (true) {
    const expires = Number(localStorage.getItem(key)?.split(':')[0]);
    const now = Date.now();
    if (!expires || expires <= now || expires > now + leaseMs) break;
    if (now >= deadline) throw new AuthCheckUnavailable();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const lease = String(Date.now() + leaseMs) + ':' + createUuid();
  localStorage.setItem(key, lease);
  try {
    if (localStorage.getItem(key) !== lease) throw new AuthCheckUnavailable();
    return await run();
  } finally {
    if (localStorage.getItem(key) === lease) localStorage.removeItem(key);
  }
}

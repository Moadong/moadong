import { STORAGE_KEYS } from '@/constants/storageKeys';

const RELOAD_GUARD_MS = 60 * 1000;

// Vite는 event.payload에 넣은 에러를 그대로 다시 던지므로, 에러 바운더리가 받는 객체와 같다
const chunkLoadErrors = new WeakSet<object>();

/**
 * 에러 바운더리가 받은 에러가 지연 청크 로드 실패인지 판정한다.
 * React.lazy는 실패를 영구 저장해 바운더리 상태만 초기화하면 같은 에러를 다시 던지므로,
 * 이 경우 "다시 시도"는 새로고침해야 한다.
 */
export const isChunkLoadError = (error: unknown) =>
  typeof error === 'object' && error !== null && chunkLoadErrors.has(error);

/**
 * 배포 직후 옛 탭에서 지연 청크를 받으려 하면 옛 해시 파일이 없어 로드가 실패한다.
 * React.lazy는 실패를 영구 저장해 "다시 시도"로도 회복되지 않으므로 한 번 새로고침해
 * 새 버전을 받게 한다.
 *
 * - preventDefault는 부르지 않는다. 부르면 import가 undefined로 끝나 lazy에서
 *   TypeError로 바뀌고, 에러 바운더리·Sentry에 원래 원인이 남지 않는다.
 * - 60초 안에 이미 새로고침했으면 다시 하지 않는다. 새 버전에서도 실패하면
 *   무한 새로고침 대신 에러 화면을 보여 준다.
 * - sessionStorage를 못 쓰면 가드를 걸 수 없으므로 새로고침하지 않는다.
 * - 자동 새로고침을 건너뛴 경우에도 에러를 기록해, 에러 화면의 "다시 시도"가
 *   사용자 손으로 새로고침하게 한다(isChunkLoadError).
 */
export const registerStaleChunkReload = (
  reload: () => void = () => window.location.reload(),
) => {
  window.addEventListener('vite:preloadError', (event) => {
    const { payload } = event as Event & { payload?: unknown };
    if (typeof payload === 'object' && payload !== null) {
      chunkLoadErrors.add(payload);
    }
    try {
      const lastReloadedAt = Number(
        sessionStorage.getItem(STORAGE_KEYS.STALE_CHUNK_RELOADED_AT) ?? 0,
      );
      if (Date.now() - lastReloadedAt < RELOAD_GUARD_MS) return;
      sessionStorage.setItem(
        STORAGE_KEYS.STALE_CHUNK_RELOADED_AT,
        String(Date.now()),
      );
    } catch {
      return;
    }
    reload();
  });
};

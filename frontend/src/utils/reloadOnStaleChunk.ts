import { STORAGE_KEYS } from '@/constants/storageKeys';

const RELOAD_GUARD_MS = 60 * 1000;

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
 */
export const registerStaleChunkReload = (
  reload: () => void = () => window.location.reload(),
) => {
  window.addEventListener('vite:preloadError', () => {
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

import { STORAGE_KEYS } from '@/constants/storageKeys';
import { registerStaleChunkReload } from './reloadOnStaleChunk';

const firePreloadError = () => {
  const event = new Event('vite:preloadError', { cancelable: true });
  window.dispatchEvent(event);
  return event;
};

describe('registerStaleChunkReload', () => {
  let reload: jest.Mock;
  let listener: EventListener | undefined;

  beforeEach(() => {
    sessionStorage.clear();
    reload = jest.fn();
    const add = jest.spyOn(window, 'addEventListener');
    registerStaleChunkReload(reload);
    listener = add.mock.calls.find(
      ([type]) => type === 'vite:preloadError',
    )?.[1] as EventListener;
    add.mockRestore();
  });

  afterEach(() => {
    if (listener) window.removeEventListener('vite:preloadError', listener);
    jest.restoreAllMocks();
  });

  it('청크 로드가 실패하면 한 번 새로고침하고 시각을 남긴다', () => {
    firePreloadError();

    expect(reload).toHaveBeenCalledTimes(1);
    expect(
      sessionStorage.getItem(STORAGE_KEYS.STALE_CHUNK_RELOADED_AT),
    ).not.toBeNull();
  });

  it('기본 동작을 막지 않아 원래 에러가 그대로 전파된다', () => {
    const event = firePreloadError();

    expect(event.defaultPrevented).toBe(false);
  });

  it('60초 안에 이미 새로고침했으면 다시 새로고침하지 않는다', () => {
    sessionStorage.setItem(
      STORAGE_KEYS.STALE_CHUNK_RELOADED_AT,
      String(Date.now() - 30 * 1000),
    );

    firePreloadError();

    expect(reload).not.toHaveBeenCalled();
  });

  it('60초가 지났으면 다시 새로고침한다', () => {
    sessionStorage.setItem(
      STORAGE_KEYS.STALE_CHUNK_RELOADED_AT,
      String(Date.now() - 61 * 1000),
    );

    firePreloadError();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('sessionStorage를 못 쓰면 새로고침하지 않는다', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    firePreloadError();

    expect(reload).not.toHaveBeenCalled();
  });
});

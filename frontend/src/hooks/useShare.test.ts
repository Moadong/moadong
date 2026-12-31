import { renderHook } from '@testing-library/react';
import type { ShareMethod } from '@/hooks/useShare';

const payload = { title: '동아리', text: '텍스트', url: 'https://u' };

const setup = ({
  isRN = false,
  isMobile = true,
  requestShareResult = true,
}: {
  isRN?: boolean;
  isMobile?: boolean;
  requestShareResult?: boolean;
} = {}) => {
  jest.resetModules();
  jest.doMock('@/utils/isInAppWebView', () => ({
    __esModule: true,
    default: () => isRN,
  }));
  jest.doMock('@/hooks/useDevice', () => ({
    __esModule: true,
    default: () => ({ isMobile }),
  }));
  const requestShare = jest.fn().mockReturnValue(requestShareResult);
  jest.doMock('@/utils/webviewBridge', () => ({ requestShare }));
  const useShare = require('@/hooks/useShare').default;
  const handleShare = renderHook(() => useShare()).result.current
    .handleShare as (p: typeof payload) => Promise<ShareMethod>;
  return { handleShare, requestShare };
};

const setNavigator = ({
  share,
  writeText,
}: {
  share?: jest.Mock;
  writeText: jest.Mock;
}) => {
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: share,
  });
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
};

describe('useShare handleShare - 반환하는 공유 채널', () => {
  beforeEach(() => {
    jest.spyOn(window, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('RN 웹뷰에서 requestShare가 성공하면 rn_webview_share', async () => {
    setNavigator({ writeText: jest.fn() });
    const { handleShare, requestShare } = setup({
      isRN: true,
      requestShareResult: true,
    });

    await expect(handleShare(payload)).resolves.toBe('rn_webview_share');
    expect(requestShare).toHaveBeenCalledWith({
      title: payload.title,
      text: payload.text,
      url: payload.url,
    });
  });

  it('RN 웹뷰에서 requestShare가 실패하면 clipboard', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator({ share: jest.fn(), writeText });
    const { handleShare } = setup({
      isRN: true,
      requestShareResult: false,
    });

    await expect(handleShare(payload)).resolves.toBe('clipboard');
    expect(writeText).toHaveBeenCalledWith(payload.text);
  });

  it('모바일 브라우저에서 navigator.share가 성공하면 web_share', async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    setNavigator({ share, writeText: jest.fn() });
    const { handleShare } = setup();

    await expect(handleShare(payload)).resolves.toBe('web_share');
  });

  it('사용자가 공유 시트를 취소해도(AbortError) web_share', async () => {
    const abort = Object.assign(new Error('cancel'), { name: 'AbortError' });
    const writeText = jest.fn();
    setNavigator({ share: jest.fn().mockRejectedValue(abort), writeText });
    const { handleShare } = setup();

    await expect(handleShare(payload)).resolves.toBe('web_share');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('navigator.share가 AbortError 외로 실패하면 clipboard로 대체', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator({
      share: jest.fn().mockRejectedValue(new Error('fail')),
      writeText,
    });
    const { handleShare } = setup();

    await expect(handleShare(payload)).resolves.toBe('clipboard');
    expect(writeText).toHaveBeenCalledWith(payload.text);
  });

  it('데스크톱에서는 clipboard', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator({ share: jest.fn(), writeText });
    const { handleShare } = setup({ isMobile: false });

    await expect(handleShare(payload)).resolves.toBe('clipboard');
  });

  it('데스크톱에서 클립보드 복사가 실패해도 clipboard를 반환하고 실패를 알린다', async () => {
    const writeText = jest.fn().mockRejectedValue(new Error('denied'));
    setNavigator({ share: jest.fn(), writeText });
    const { handleShare } = setup({ isMobile: false });

    await expect(handleShare(payload)).resolves.toBe('clipboard');
    expect(window.alert).toHaveBeenCalledWith('공유하기에 실패했습니다.');
  });
});

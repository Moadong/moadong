// 소개 페이지 앱 다운로드의 동작별 처리(트래킹·새 탭·이동)를 검증한다
import { renderHook } from '@testing-library/react';
import { APP_STORE_LINKS } from '@/utils/appStoreLink';
import useAppDownload from './useAppDownload';

const trackEvent = jest.fn();
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => trackEvent,
}));

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

describe('useAppDownload', () => {
  beforeEach(() => {
    trackEvent.mockClear();
    Object.defineProperty(window.navigator, 'userAgent', {
      value: IPHONE_UA,
      configurable: true,
    });
  });

  it('qr은 트래킹만 하고 스토어를 열지 않는다', () => {
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    const { result } = renderHook(() => useAppDownload('hero'));

    result.current('qr');

    expect(trackEvent).toHaveBeenCalledWith(
      'App Download Introduce Clicked',
      expect.objectContaining({ location: 'hero', action: 'qr' }),
    );
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('open은 기기에 맞는 스토어를 새 탭으로 연다', () => {
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    const { result } = renderHook(() => useAppDownload('footer'));

    result.current('open');

    expect(open).toHaveBeenCalledWith(
      APP_STORE_LINKS.iphone,
      '_blank',
      'noopener,noreferrer',
    );
    open.mockRestore();
  });
});

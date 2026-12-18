import {
  APP_STORE_LINKS,
  detectPlatform,
  getAndroidStoreLink,
  getAppStoreLink,
} from './appStoreLink';

describe('appStoreLink 유틸 함수 테스트', () => {
  const originalNavigator = global.navigator;

  afterEach(() => {
    Object.defineProperty(global, 'navigator', {
      value: originalNavigator,
      writable: true,
      configurable: true,
    });
  });

  describe('detectPlatform', () => {
    it('iOS 기기를 감지한다 (iPhone)', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15',
        },
        writable: true,
        configurable: true,
      });

      expect(detectPlatform()).toBe('iOS');
    });

    it('iOS 기기를 감지한다 (iPad)', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (iPad; CPU OS 14_0 like Mac OS X) AppleWebKit/605.1.15',
        },
        writable: true,
        configurable: true,
      });

      expect(detectPlatform()).toBe('iOS');
    });

    it('iOS 기기를 감지한다 (Macintosh)', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
        writable: true,
        configurable: true,
      });

      expect(detectPlatform()).toBe('iOS');
    });

    it('Android 기기를 감지한다', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (Linux; Android 10; SM-G973F) AppleWebKit/537.36',
        },
        writable: true,
        configurable: true,
      });

      expect(detectPlatform()).toBe('Android');
    });

    it('기타 플랫폼을 감지한다 (Windows)', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        writable: true,
        configurable: true,
      });

      expect(detectPlatform()).toBe('Other');
    });

    it('기타 플랫폼을 감지한다 (Linux)', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
        },
        writable: true,
        configurable: true,
      });

      expect(detectPlatform()).toBe('Other');
    });
  });

  describe('getAppStoreLink', () => {
    it('iPhone에서 HTTPS App Store 링크를 반환한다', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15',
        },
        writable: true,
        configurable: true,
      });

      expect(getAppStoreLink('main_popup')).toBe(APP_STORE_LINKS.iphone);
    });

    it('iPad에서 itms-apps 딥링크를 반환한다', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (iPad; CPU OS 14_0 like Mac OS X) AppleWebKit/605.1.15',
        },
        writable: true,
        configurable: true,
      });

      expect(getAppStoreLink('main_popup')).toBe(APP_STORE_LINKS.apple);
    });

    it('Mac에서 itms-apps 딥링크를 반환한다', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
        writable: true,
        configurable: true,
      });

      expect(getAppStoreLink('main_popup')).toBe(APP_STORE_LINKS.apple);
    });

    it('Android 기기에서 진입점을 실은 Play Store 링크를 반환한다', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (Linux; Android 10; SM-G973F) AppleWebKit/537.36',
        },
        writable: true,
        configurable: true,
      });

      expect(getAppStoreLink('main_popup')).toBe(
        getAndroidStoreLink('main_popup'),
      );
    });

    it('기타 플랫폼에서는 Play Store 링크를 반환한다', () => {
      Object.defineProperty(global, 'navigator', {
        value: {
          userAgent:
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        writable: true,
        configurable: true,
      });

      expect(getAppStoreLink('introduce')).toBe(
        getAndroidStoreLink('introduce'),
      );
    });
  });

  describe('APP_STORE_LINKS 상수', () => {
    it('iPhone 앱 스토어 링크가 HTTPS 형식이다', () => {
      expect(APP_STORE_LINKS.iphone).toContain('https://apps.apple.com');
      expect(APP_STORE_LINKS.iphone).toContain('6755062085');
    });

    it('Apple 기기용 딥링크가 itms-apps 형식이다', () => {
      expect(APP_STORE_LINKS.apple).toContain('itms-apps://');
      expect(APP_STORE_LINKS.apple).toContain('6755062085');
    });

    it('Android Play Store 링크가 올바른 형식이다', () => {
      expect(APP_STORE_LINKS.android).toContain('play.google.com');
      expect(APP_STORE_LINKS.android).toContain('com.moadong.moadong');
    });
  });

  describe('getAndroidStoreLink', () => {
    it('Play Console이 읽는 referrer에 utm_source와 진입점(utm_campaign)을 싣는다', () => {
      const url = new URL(getAndroidStoreLink('main_banner'));

      expect(url.searchParams.get('id')).toBe('com.moadong.moadong');
      expect(url.searchParams.get('pcampaignid')).toBe('web_share');
      const referrer = new URLSearchParams(url.searchParams.get('referrer')!);
      expect(referrer.get('utm_source')).toBe('moadong_web');
      expect(referrer.get('utm_campaign')).toBe('main_banner');
    });

    it('referrer 값을 인코딩해 스토어 링크의 다른 파라미터와 섞이지 않게 한다', () => {
      expect(getAndroidStoreLink('kakao_inapp')).toContain(
        '&referrer=utm_source%3Dmoadong_web%26utm_campaign%3Dkakao_inapp',
      );
    });
  });
});

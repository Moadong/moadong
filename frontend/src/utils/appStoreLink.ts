export const APP_STORE_LINKS = {
  iphone: 'https://apps.apple.com/app/id6755062085',
  apple: 'itms-apps://itunes.apple.com/app/6755062085',
  android:
    'https://play.google.com/store/apps/details?id=com.moadong.moadong&pcampaignid=web_share',
} as const;

/** 스토어로 보내는 진입점. Play Console에서 utm_campaign으로 설치 경로를 나눠 보는 값이다 */
export type AppStoreEntry =
  | 'main_banner'
  | 'main_popup'
  | 'introduce'
  | 'subscriptions'
  | 'kakao_inapp';

/** Play 스토어 링크에 진입점을 referrer(UTM)로 싣는다 */
export const getAndroidStoreLink = (entry: AppStoreEntry): string => {
  const referrer = new URLSearchParams({
    utm_source: 'moadong_web',
    utm_campaign: entry,
  }).toString();
  return `${APP_STORE_LINKS.android}&referrer=${encodeURIComponent(referrer)}`;
};

export type Platform = 'iOS' | 'Android' | 'Other';

export const getAppStoreLink = (entry: AppStoreEntry): string => {
  const userAgent = navigator.userAgent.toLowerCase();

  // iPhone은 웹뷰 대응을 위해 HTTPS 링크 사용
  if (/iphone/.test(userAgent)) {
    return APP_STORE_LINKS.iphone;
  }
  // iPad, iPod, Mac은 itms-apps 딥링크 사용
  if (/ipad|ipod|macintosh/.test(userAgent)) {
    return APP_STORE_LINKS.apple;
  }
  return getAndroidStoreLink(entry);
};

export const detectPlatform = (): Platform => {
  const userAgent = navigator.userAgent.toLowerCase();

  if (/iphone|ipad|ipod|macintosh/.test(userAgent)) {
    return 'iOS';
  }
  if (/android/.test(userAgent)) {
    return 'Android';
  }
  return 'Other';
};

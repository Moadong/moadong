import type { SyntheticEvent } from 'react';

// 같은 Cloudflare 존의 호스트. 변환은 이미지가 있는 호스트 자신의 /cdn-cgi/image/로 요청한다
const CDN_HOSTS = ['cdn.moadong.com', 'banner.moadong.com'];

/**
 * 용도별 요청 크기. 표시 칸이 가장 커지는 화면 기준 CSS px × DPR로 잡는다.
 * 출력 면적이 2,560,000px(1600×1600)을 넘으면 Cloudflare가 AVIF 대신 WebP로 내려서
 * 원본보다 커질 수 있으니 모든 크기를 그 아래로 둔다.
 * 단 banner와 modal은 예외다. banner는 요청 상자(2360×2360)만 상한을 넘고 실제 출력은 가로로 넓어
 * (예: 2360×632) AVIF 상한 아래다. modal은 사진 비율마다 AVIF로 나가는 긴 변이
 * 달라서(1:1 1600, 4:3 약 1847, 16:9 약 2133) 정사각형에 가까운 큰 사진은 WebP로 나가는 것을 감수한다.
 *
 * - crop: 칸 비율이 화면과 무관하게 고정인 곳. CSS object-fit: cover와 같은 가운데 기준으로
 *   미리 자르고, 원본이 더 작으면 키우지 않는다.
 * - scale-down: 칸 비율이 화면마다 달라지는 곳. 비율을 유지한 채 줄이기만 하고 자르기는 CSS에 맡긴다.
 */
export const CDN_IMAGE_SIZES = {
  // 4:5 고정. 태블릿 3열 232×290 ×2, 폰 165×207 ×3
  grid: { width: 480, height: 600, fit: 'crop' },
  // 400×220 ~ 700×220로 비율이 바뀐다. 태블릿 700 ×2, 폰 500 ×3, 높이 220 ×3
  cover: { width: 1500, height: 1500, fit: 'scale-down' },
  // 1:1 고정. 64 ×2, 태블릿 이하 57 ×3
  logo: { width: 192, height: 192, fit: 'crop' },
  // 1:1 고정. 40 ×2, 28 ×3
  thumbnail: { width: 88, height: 88, fit: 'crop' },
  // 비율이 사진마다 다르다. 4:3 사진이 AVIF로 나가는 최대 긴 변(약 1847)을 내림한 값.
  // 큰 맥북(1728×1117 ×2)에서 4:3 사진이 약 1700화소로 그려져 충분하다
  modal: { width: 1840, height: 1840, fit: 'scale-down' },
  // 메인 배너(banner.moadong.com). 데스크톱 최대 1180 CSS px × DPR 2. 모바일 원본(1500px 이하)은
  // 2360보다 작아 크기는 그대로 두고 포맷만 바뀐다. 폰은 최대 약 430 CSS px × DPR 3 = 1290px이면 되므로
  // 한 용도로 데스크톱·모바일 웹·앱 웹뷰를 모두 맡는다.
  // 배너는 가로로 넓어(예: 2360×632) 출력 면적이 AVIF 상한 아래다
  banner: { width: 2360, height: 2360, fit: 'scale-down' },
} as const;

export type CdnImageUsage = keyof typeof CDN_IMAGE_SIZES;

/**
 * cdn.moadong.com·banner.moadong.com 이미지를 Cloudflare Image Transformations URL로 바꾼다.
 * 다른 호스트(dev의 cdn.yourun.shop, 번들 에셋, blob 등)는 변환할 수 없으니 그대로 돌려준다.
 *
 * onerror=redirect: 변환이 실패하면(변환 오류, 월 한도 초과 등) Cloudflare가 원본으로 307 리다이렉트한다.
 * CSS 배경처럼 onError를 받을 수 없는 곳도 이걸로 원본이 보인다.
 */
const cdnImage = (url: string, usage: CdnImageUsage): string => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  // 쿼리가 있으면 원본 경로를 보존할 수 없으니 건드리지 않는다
  if (!CDN_HOSTS.includes(parsed.hostname) || parsed.search) return url;

  const { width, height, fit } = CDN_IMAGE_SIZES[usage];
  return `https://${parsed.hostname}/cdn-cgi/image/format=auto,width=${width},height=${height},fit=${fit},onerror=redirect${parsed.pathname}`;
};

/**
 * 존에서 변환 자체가 꺼지면 변환 URL이 실패해 onerror=redirect도 동작하지 않는다.
 * <img>의 onError에서 원본 URL로 한 번만 바꾼다.
 * 폴백 여부는 요소에 표시를 남기지 않고 지금 src로 판단한다. React가 같은 <img>를 재사용하며
 * src만 바꿔도 새 이미지가 다시 폴백할 수 있고, 이미 원본이면(원본도 실패) 더 바꾸지 않는다.
 */
export const fallbackToOriginal =
  (originalUrl: string) => (event: SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    if (img.getAttribute('src') === originalUrl) return;
    img.src = originalUrl;
  };

export default cdnImage;

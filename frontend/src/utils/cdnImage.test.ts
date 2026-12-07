import type { SyntheticEvent } from 'react';
import cdnImage, {
  CDN_IMAGE_SIZES,
  CdnImageUsage,
  fallbackToOriginal,
} from './cdnImage';

const FEED =
  'https://cdn.moadong.com/6873c0bb9033815c43911964/feed/qOr54TrgWQ.webp';

describe('cdnImage', () => {
  it('cdn.moadong.com 이미지는 용도별 크기의 경로형 변환 URL로 바꾼다', () => {
    expect(cdnImage(FEED, 'grid')).toBe(
      'https://cdn.moadong.com/cdn-cgi/image/format=auto,width=480,height=600,fit=crop,onerror=redirect/6873c0bb9033815c43911964/feed/qOr54TrgWQ.webp',
    );
    expect(cdnImage(FEED, 'thumbnail')).toBe(
      'https://cdn.moadong.com/cdn-cgi/image/format=auto,width=88,height=88,fit=crop,onerror=redirect/6873c0bb9033815c43911964/feed/qOr54TrgWQ.webp',
    );
  });

  it('칸 비율이 화면마다 바뀌는 커버는 자르지 않고 비율을 유지해 줄인다', () => {
    expect(
      cdnImage(
        'https://cdn.moadong.com/6873c0bb9033815c43911964/cover/DybuJqvG3F.webp',
        'cover',
      ),
    ).toBe(
      'https://cdn.moadong.com/cdn-cgi/image/format=auto,width=1500,height=1500,fit=scale-down,onerror=redirect/6873c0bb9033815c43911964/cover/DybuJqvG3F.webp',
    );
  });

  it('파일 이름의 공백은 인코딩된 경로로 넘긴다', () => {
    expect(
      cdnImage(
        'https://cdn.moadong.com/67e54ae51cfd27718dd40be8/feed/1741570733929 - know U.webp',
        'grid',
      ),
    ).toBe(
      'https://cdn.moadong.com/cdn-cgi/image/format=auto,width=480,height=600,fit=crop,onerror=redirect/67e54ae51cfd27718dd40be8/feed/1741570733929%20-%20know%20U.webp',
    );
  });

  it('같은 입력과 용도에는 항상 같은 URL을 돌려준다', () => {
    expect(cdnImage(FEED, 'cover')).toBe(cdnImage(FEED, 'cover'));
  });

  it.each([
    ['dev CDN', 'https://cdn.yourun.shop/abc/feed/x.webp'],
    [
      '이름이 비슷한 다른 호스트',
      'https://cdn.moadong.com.evil.com/abc/x.webp',
    ],
    ['하위 도메인이 다른 호스트', 'https://xcdn.moadong.com/abc/x.webp'],
    [
      '이름이 비슷한 다른 배너 호스트',
      'https://banner.moadong.com.evil.com/web/banner-desktop-3.png',
    ],
    ['하위 도메인이 다른 배너 호스트', 'https://xbanner.moadong.com/web/x.png'],
    ['쿼리가 붙은 배너 URL', 'https://banner.moadong.com/web/x.png?v=2'],
    ['쿼리가 붙은 URL', `${FEED}?v=2`],
    ['번들 에셋 경로', '/assets/default_cover_image.png'],
    ['blob URL', 'blob:https://www.moadong.com/1234-5678'],
    ['data URL', 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E'],
    ['빈 문자열', ''],
  ])('%s: 그대로 돌려준다', (_, url) => {
    expect(cdnImage(url, 'grid')).toBe(url);
  });

  it('모달은 원본 비율을 유지한 채 긴 변 1840px 이하로 줄인다', () => {
    expect(cdnImage(FEED, 'modal')).toBe(
      'https://cdn.moadong.com/cdn-cgi/image/format=auto,width=1840,height=1840,fit=scale-down,onerror=redirect/6873c0bb9033815c43911964/feed/qOr54TrgWQ.webp',
    );
  });

  it('banner.moadong.com 이미지는 배너 호스트 자신의 변환 URL로 바꾼다', () => {
    expect(
      cdnImage('https://banner.moadong.com/web/banner-desktop-3.png', 'banner'),
    ).toBe(
      'https://banner.moadong.com/cdn-cgi/image/format=auto,width=2360,height=2360,fit=scale-down,onerror=redirect/web/banner-desktop-3.png',
    );
    expect(
      cdnImage(
        'https://banner.moadong.com/mobile/banner-mobile-3.png',
        'banner',
      ),
    ).toBe(
      'https://banner.moadong.com/cdn-cgi/image/format=auto,width=2360,height=2360,fit=scale-down,onerror=redirect/mobile/banner-mobile-3.png',
    );
  });

  it('모달·배너를 뺀 모든 용도의 출력 면적은 AVIF 상한(2,560,000px) 이하다', () => {
    (Object.keys(CDN_IMAGE_SIZES) as CdnImageUsage[])
      // 모달·배너는 상자가 아니라 실제 비율로 면적이 정해진다(배너는 가로로 넓어 약 2360×632)
      .filter((usage) => usage !== 'modal' && usage !== 'banner')
      .forEach((usage) => {
        const { width, height } = CDN_IMAGE_SIZES[usage];
        expect(width * height).toBeLessThanOrEqual(2_560_000);
      });
    // 배너의 실제 출력 면적(요청 상자가 아니라 가로로 넓은 2360×632 기준)도 상한 아래다
    expect(2360 * 632).toBeLessThanOrEqual(2_560_000);
  });
});

describe('fallbackToOriginal', () => {
  const ORIGINAL_A = 'https://cdn.moadong.com/club/feed/a.webp';
  const ORIGINAL_B = 'https://cdn.moadong.com/club/feed/b.webp';
  const fireError = (img: HTMLImageElement, originalUrl: string) =>
    fallbackToOriginal(originalUrl)({
      currentTarget: img,
    } as unknown as SyntheticEvent<HTMLImageElement>);

  it('변환 이미지가 실패하면 원본 주소로 바꾼다', () => {
    const img = document.createElement('img');
    img.src = cdnImage(ORIGINAL_A, 'grid');

    fireError(img, ORIGINAL_A);

    expect(img.getAttribute('src')).toBe(ORIGINAL_A);
  });

  it('원본도 실패하면 다시 바꾸지 않는다', () => {
    const img = document.createElement('img');
    img.src = ORIGINAL_A;
    const setSrc = jest.spyOn(img, 'src', 'set');

    fireError(img, ORIGINAL_A);

    expect(setSrc).not.toHaveBeenCalled();
  });

  it('같은 요소가 다른 이미지를 받으면 그 이미지도 원본으로 바꾼다', () => {
    // 라우트 이동처럼 React가 <img>를 재사용하면서 src만 바꾸는 경우
    const img = document.createElement('img');
    img.src = cdnImage(ORIGINAL_A, 'grid');
    fireError(img, ORIGINAL_A);

    img.src = cdnImage(ORIGINAL_B, 'grid');
    fireError(img, ORIGINAL_B);

    expect(img.getAttribute('src')).toBe(ORIGINAL_B);
  });
});

// Chromatic이 스냅샷을 찍을 환경 묶음. 모드 하나가 스냅샷 한 장이고 기준선도 모드마다 따로 쌓인다.
// viewport 값은 preview.tsx에 BREAKPOINT로 만든 뷰포트 이름이다.
export const allModes = {
  mobile: { viewport: 'mini_mobile' },
  desktop: { viewport: 'laptop' },
  webview: { viewport: 'mini_mobile', webview: 'on' },
  'webview tablet': { viewport: 'tablet', webview: 'on' },
} as const;

// 공통 컴포넌트의 미디어 쿼리는 거의 다 max-width라서 375px(모든 쿼리 적용)과 1280px(laptop만 적용) 두 장으로 본다.
// 1281px 이상의 기본 스타일과 중간 폭(mobile·tablet 경계)은 찍지 않는다.
export const responsiveModes = {
  mobile: allModes.mobile,
  desktop: allModes.desktop,
};

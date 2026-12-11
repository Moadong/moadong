// Chromatic이 스냅샷을 찍을 환경 묶음. 모드 하나가 스냅샷 한 장이고 기준선도 모드마다 따로 쌓인다.
// viewport 값은 preview.tsx에 BREAKPOINT로 만든 뷰포트 이름이다.
export const allModes = {
  mobile: { viewport: 'mini_mobile' },
  desktop: { viewport: 'laptop' },
  webview: { viewport: 'mini_mobile', webview: 'on' },
  'webview tablet': { viewport: 'tablet', webview: 'on' },
} as const;

// 공통 컴포넌트의 미디어 쿼리는 거의 다 max-width라서 가장 좁은 폭과 넓은 폭 두 장이면 분기를 다 탄다.
export const responsiveModes = {
  mobile: allModes.mobile,
  desktop: allModes.desktop,
};

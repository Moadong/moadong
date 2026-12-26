const PRODUCTION_HOSTNAME = 'www.moadong.com';
const LOCALHOST_HOSTNAME = 'localhost';

// 빌드 MODE는 Vercel 프리뷰도 production이라 실제 접속한 도메인으로 구분한다.
// 실사용자는 moadong.com·moadong.vercel.app 모두 www로 redirect되어 여기에 도착한다.
export function getSentryEnvironment(hostname: string) {
  if (hostname === PRODUCTION_HOSTNAME) return 'production';
  if (hostname === LOCALHOST_HOSTNAME) return 'development';
  return 'preview';
}

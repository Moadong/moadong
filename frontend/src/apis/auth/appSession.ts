import { createUuid } from '@/utils/createUuid';

declare global {
  interface Window {
    __MOADONG_APP_SESSION__?: boolean;
  }
}

export const inStudentApp = () =>
  !!window.__MOADONG_APP_SESSION__ ||
  navigator.userAgent.includes('MoadongSession/1');

let pending: Promise<string> | undefined;
export function requestAppToken(refresh: boolean) {
  if (pending) return pending;
  pending = new Promise<string>((resolve, reject) => {
    const requestId = createUuid();
    const finish = (token?: string) => {
      window.clearTimeout(timer);
      window.removeEventListener('moadong:session', receive);
      if (token) resolve(token);
      else reject(new Error('앱 로그인 정보를 확인할 수 없어요.'));
    };
    const receive = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.requestId === requestId) finish(detail.token);
    };
    const timer = window.setTimeout(finish, 12000);
    window.addEventListener('moadong:session', receive);
    if (!window.ReactNativeWebView) return finish();
    window.ReactNativeWebView.postMessage(
      JSON.stringify({ type: 'STUDENT_SESSION', requestId, refresh }),
    );
  }).finally(() => {
    pending = undefined;
  });
  return pending;
}

export function logoutApp() {
  window.ReactNativeWebView?.postMessage(
    JSON.stringify({ type: 'STUDENT_LOGOUT' }),
  );
}

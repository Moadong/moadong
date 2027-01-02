import { useSyncExternalStore } from 'react';
import { inStudentApp } from '@/apis/auth/appSession';
import {
  studentLoginToken,
  subscribeStudentSession,
} from '@/apis/auth/studentSession';
import isInAppWebView from '@/utils/isInAppWebView';

// 로그인 필수 앱은 토큰이 주입되기 전에도 계정 메뉴를 쓴다. 구버전 익명 앱은 제외한다.
export default function useStudentAccount() {
  const token = useSyncExternalStore(
    subscribeStudentSession,
    studentLoginToken,
  );
  return inStudentApp() || (!isInAppWebView() && !!token);
}

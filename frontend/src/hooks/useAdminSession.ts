import { createContext, useContext, useState } from 'react';
import { sessionRevision } from '@/apis/auth/adminSession';

// 지연 로딩된 화면도 라우트가 인증한 세션을 사용한다.
// 공개 상세처럼 관리자 라우트 밖에서 열리는 기능은 마운트 시점에 고정한다.
export const ResumeSessionContext = createContext<
  ((revision: number) => void) | null
>(null);
export const AdminSessionContext = createContext<number | null>(null);
export function useAdminSession() {
  const authenticated = useContext(AdminSessionContext);
  const [initial] = useState(sessionRevision);
  return authenticated ?? initial;
}

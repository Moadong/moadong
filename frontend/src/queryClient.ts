import * as Sentry from '@sentry/react';
import { QueryCache, QueryClient } from '@tanstack/react-query';
import {
  AdminSessionChanged,
  AuthCheckUnavailable,
  rotationStatus,
  sessionRevision,
  subscribeRotation,
  subscribeSession,
} from '@/apis/auth/adminSession';
import { subscribeStudentSession } from '@/apis/auth/studentSession';
import { queryKeys } from '@/constants/queryKeys';
import { HttpError } from '@/errors';

// 다른 탭 갱신의 확인 실패는 재확인 안내에서 직접 처리한다.
function isHandledSessionError(error: unknown) {
  return (
    error instanceof AdminSessionChanged ||
    (error instanceof AuthCheckUnavailable &&
      rotationStatus() === 'unavailable')
  );
}

export const queryClient = new QueryClient({
  // 쿼리 에러는 기본적으로 바운더리로 전파되지 않으므로(throwOnError: false),
  // 전역 캐시 레벨에서 Sentry로 리포팅한다. 사용자에게 안내되는 4xx는 노이즈라 제외.
  queryCache: new QueryCache({
    onError: (error) => {
      if (isHandledSessionError(error)) return;
      if (error instanceof HttpError && error.isClientError()) return;
      Sentry.captureException(error);
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      // 4xx는 재시도해도 결과가 같으므로 제외하고, 5xx·네트워크 오류만 최대 2회 재시도.
      retry: (failureCount, error) => {
        if (isHandledSessionError(error)) return false;
        if (error instanceof HttpError && error.isClientError()) return false;
        return failureCount < 2;
      },
      // 지수 백오프(1s → 2s, 최대 10s)로 장애 중인 서버 부하 가중을 완화.
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10_000),
    },
    mutations: {
      retry: 0,
    },
  },
});

const adminRoots = new Set<string>([
  queryKeys.googleCalendar.all[0],
  queryKeys.notionCalendar.all[0],
  queryKeys.customCalendarEvents.all[0],
  queryKeys.hiddenCalendarEvents.all[0],
  queryKeys.application.all[0],
  queryKeys.applicants.all[0],
  'statistics',
  'auth',
]);

function isAdminQuery(queryKey: readonly unknown[]) {
  return (
    adminRoots.has(String(queryKey[0])) &&
    !queryKeys.publicApplication.all.every((part, i) => queryKey[i] === part)
  );
}

// 재확인으로 복구된 동일 세션에서 인증 확인 때문에 중단된 활성 조회만 다시 실행한다.
let interruptedRevision: number | undefined;
subscribeRotation(() => {
  const status = rotationStatus();
  if (status === 'unavailable') interruptedRevision = sessionRevision();
  if (status !== 'ready' || interruptedRevision === undefined) return;
  const expected = interruptedRevision;
  interruptedRevision = undefined;
  if (expected !== sessionRevision()) return;
  void queryClient.refetchQueries(
    {
      type: 'active',
      predicate: ({ queryKey, state }) =>
        isAdminQuery(queryKey) && state.error instanceof AuthCheckUnavailable,
    },
    { cancelRefetch: false },
  );
});

// removeQueries는 진행 중인 조회와 재시도도 취소한다. 공개 상세와 학생 캐시는 유지한다.
subscribeSession(() => {
  queryClient.removeQueries({
    predicate: ({ queryKey }) => isAdminQuery(queryKey),
  });
});

// 프로필과 우체통 키에는 학생 ID가 없으므로, 계정이 바뀔 때만 비운다.
subscribeStudentSession(() => {
  queryClient.removeQueries({ queryKey: queryKeys.studentProfile.all });
  queryClient.removeQueries({ queryKey: queryKeys.feedback.all });
});

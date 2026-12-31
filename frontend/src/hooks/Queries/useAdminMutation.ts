import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import {
  assertSession,
  assertSessionRevision,
  currentSessionToken,
  sessionRevision,
} from '@/apis/auth/adminSession';
import { useAdminSession } from '@/hooks/useAdminSession';

// 오프라인 대기 후 재개할 때도 편집을 시작한 세션으로만 실행한다.
export function useAdminMutation<Data, Variables = void, Context = unknown>(
  options: UseMutationOptions<Data, Error, Variables, Context> & {
    mutationFn: (variables: Variables) => Promise<Data>;
  },
) {
  const { onMutate } = options;
  const revision = useAdminSession();
  return useMutation<Data, Error, Variables, Context>({
    ...options,
    // 복구 전 대기하던 작업이 새 렌더의 mutationFn으로 교체되지 않도록 분리한다.
    mutationKey: ['admin', revision, ...(options.mutationKey ?? [])],
    // 이전 계정의 낙관적 변경 복구나 목록 갱신이 새 캐시를 덮지 않게 한다.
    onMutate:
      onMutate &&
      (async (...args) => {
        await currentSessionToken(revision);
        assertSession(revision);
        return onMutate(...args);
      }),
    onSuccess: (...args) => {
      if (revision === sessionRevision()) return options.onSuccess?.(...args);
    },
    onError: (...args) => {
      if (revision === sessionRevision()) return options.onError?.(...args);
    },
    onSettled: (...args) => {
      if (revision === sessionRevision()) return options.onSettled?.(...args);
    },
    mutationFn: async (variables) => {
      await currentSessionToken(revision);
      assertSession(revision);
      const result = await options.mutationFn(variables);
      assertSessionRevision(revision);
      return result;
    },
  });
}

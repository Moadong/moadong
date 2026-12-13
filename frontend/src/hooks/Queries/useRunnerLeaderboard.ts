import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getRunnerLeaderboard,
  getRunnerYesterdayChampions,
  patchRunnerNickname,
  postRunnerRun,
  postRunnerScore,
} from '@/apis/runner';
import { queryKeys } from '@/constants/queryKeys';
import { ApiError } from '@/errors';

export const useRunnerLeaderboard = () => {
  return useQuery({
    queryKey: queryKeys.runner.leaderboard(),
    queryFn: getRunnerLeaderboard,
    staleTime: 0,
  });
};

export const useRunnerYesterdayChampions = () => {
  return useQuery({
    queryKey: queryKeys.runner.yesterday(),
    queryFn: getRunnerYesterdayChampions,
    staleTime: 60 * 60 * 1000, // 어제 데이터는 변하지 않으므로 1시간 캐시
  });
};

// 점수 제출을 BE가 런 토큰 검증으로 거절한 경우. 같은 토큰으로 다시 보내도 같은 결과라 재시도하지 않는다.
// 990-3: 토큰이 무효이거나 발급 후 1시간이 지남, 990-4: 경과 시간으로 낼 수 없는 점수
export const RUNNER_SCORE_REJECTION_CODES = ['990-3', '990-4'] as const;
export type RunnerScoreRejectionCode =
  (typeof RUNNER_SCORE_REJECTION_CODES)[number];

export const getRunnerScoreRejectionCode = (
  error: unknown,
): RunnerScoreRejectionCode | null => {
  if (!(error instanceof ApiError)) return null;
  return (
    RUNNER_SCORE_REJECTION_CODES.find((code) => code === error.errorCode) ??
    null
  );
};

export const usePostRunnerRun = () => {
  return useMutation({ mutationFn: postRunnerRun });
};

export const usePostRunnerScore = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postRunnerScore,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.runner.leaderboard(),
      });
    },
  });
};

export const usePatchRunnerNickname = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: patchRunnerNickname,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.runner.leaderboard(),
      });
    },
  });
};

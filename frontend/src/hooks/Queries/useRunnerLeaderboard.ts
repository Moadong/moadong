import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getRunnerLastWeekChampions,
  getRunnerLeaderboard,
  patchRunnerNickname,
  postRunnerRun,
  postRunnerScore,
} from '@/apis/runner';
import { queryKeys } from '@/constants/queryKeys';
import { ApiError } from '@/errors';
import type { RunnerScoreRequest } from '@/types/game';

export const useRunnerLeaderboard = () => {
  return useQuery({
    queryKey: queryKeys.runner.leaderboard(),
    queryFn: getRunnerLeaderboard,
    staleTime: 0,
  });
};

export const useRunnerLastWeekChampions = () => {
  return useQuery({
    queryKey: queryKeys.runner.lastWeek(),
    queryFn: getRunnerLastWeekChampions,
    staleTime: 60 * 60 * 1000, // 지난 주 데이터는 주중에 변하지 않으므로 1시간 캐시 (월요일 리셋 직후 최대 1시간 이전 주 데이터가 보일 수 있음)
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

// onSaved는 mutate 호출별 콜백이 아니라 훅 옵션이라, 응답 전에 페이지를 떠나도(언마운트) 불린다
export const usePostRunnerScore = ({
  onSaved,
}: { onSaved?: (request: RunnerScoreRequest) => void } = {}) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postRunnerScore,
    onSuccess: (_data, request) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.runner.leaderboard(),
      });
      onSaved?.(request);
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

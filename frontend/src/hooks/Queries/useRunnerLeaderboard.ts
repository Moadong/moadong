import {
  onlineManager,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import {
  getRunnerLastWeekChampions,
  getRunnerLeaderboard,
  patchRunnerNickname,
  postRunnerRun,
  postRunnerScore,
} from '@/apis/runner';
import { queryKeys } from '@/constants/queryKeys';
import { ApiError } from '@/errors';
import { isCurrentRunnerSession } from '@/pages/RunnerGamePage/runnerSession';
import type {
  RunnerNicknamePatchRequest,
  RunnerScoreRequest,
} from '@/types/game';
import { runnerWeekStart } from '@/utils/runnerTime';

export const useRunnerLeaderboard = (week: number) => {
  return useQuery({
    queryKey: queryKeys.runner.leaderboard(week),
    refetchOnWindowFocus: false,
    queryFn: getRunnerLeaderboard,
    staleTime: 0,
  });
};

export const useRunnerLastWeekChampions = (week: number) => {
  return useQuery({
    queryKey: queryKeys.runner.lastWeek(week),
    refetchOnWindowFocus: false,
    queryFn: getRunnerLastWeekChampions,
    staleTime: 60 * 60 * 1000,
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
  // 시작 시점에만 의미가 있는 토큰을 재연결 대기열에 넣지 않는다.
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!onlineManager.isOnline())
        throw new Error('오프라인에서는 런 토큰을 발급할 수 없습니다.');
      return postRunnerRun();
    },
  });
};

type SessionMutation<T> = { day: number; request: T };

// 오프라인에서 보류된 mutation은 재연결 시 실행된다. 제출 시점의 날짜는 서버에 보내지 않는다.
function checkSession({
  day,
  request,
}: SessionMutation<{ sessionId: string }>) {
  if (!isCurrentRunnerSession(day, request.sessionId))
    throw new Error('만료된 러너 세션입니다.');
}

async function refreshRankings(client: QueryClient, day: number) {
  const crossedWeek = runnerWeekStart(day) !== runnerWeekStart();
  const queryKey = crossedWeek
    ? queryKeys.runner.all
    : queryKeys.runner.leaderboards;
  // 월요일 첫 조회가 진행 중이면 저장 전 응답을 재사용하지 않도록 취소한다.
  if (crossedWeek) await client.cancelQueries({ queryKey });
  await client.invalidateQueries({ queryKey });
}

// 페이지를 떠나도 저장 성공을 반영할 수 있도록 훅 옵션으로 둔다.
export const usePostRunnerScore = ({
  onSaved,
}: { onSaved?: (request: RunnerScoreRequest) => void } = {}) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: SessionMutation<RunnerScoreRequest>) => {
      checkSession(variables);
      return postRunnerScore(variables.request);
    },
    onSuccess: (_data, { day, request }) => {
      void refreshRankings(queryClient, day);
      if (isCurrentRunnerSession(day, request.sessionId)) onSaved?.(request);
    },
  });
};

export const usePatchRunnerNickname = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: SessionMutation<RunnerNicknamePatchRequest>) => {
      checkSession(variables);
      return patchRunnerNickname(variables.request);
    },
    onSuccess: (_data, { day }) => {
      void refreshRankings(queryClient, day);
    },
  });
};

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getRunnerLeaderboard,
  getRunnerYesterdayChampions,
  patchRunnerNickname,
  postRunnerRun,
  postRunnerScore,
} from '@/apis/runner';
import { queryKeys } from '@/constants/queryKeys';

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

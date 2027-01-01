import {
  useRunnerLastWeekChampions,
  useRunnerLeaderboard,
} from '@/hooks/Queries/useRunnerLeaderboard';
import { useRunnerRankingRefresh } from '@/hooks/useRunnerRankingRefresh';
import { runnerWeekStart } from '@/utils/runnerTime';

export function useRunnerRankings(day: number) {
  const week = runnerWeekStart(day);
  const leaderboard = useRunnerLeaderboard(week);
  const champions = useRunnerLastWeekChampions(week);
  useRunnerRankingRefresh(week, leaderboard.refetch, champions.refetch);

  return { leaderboard, champions };
}

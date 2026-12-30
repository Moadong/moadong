import API_BASE_URL from '@/constants/api';
import {
  RunnerLeaderboardEntry,
  RunnerNicknamePatchRequest,
  RunnerRunResponse,
  RunnerScoreRequest,
} from '@/types/game';
import { handleResponse } from './utils/apiHelpers';
import { fetchWithTimeout } from './utils/fetchWithTimeout';

export const postRunnerRun = async (): Promise<RunnerRunResponse> => {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/runner/runs`, {
    method: 'POST',
  });
  const data = await handleResponse<RunnerRunResponse>(
    response,
    '게임 시작 토큰 발급에 실패했습니다.',
  );
  if (!data) throw new Error('게임 시작 토큰 발급에 실패했습니다.');
  return data;
};

export const postRunnerScore = async (
  data: RunnerScoreRequest,
): Promise<void> => {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/runner/scores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  await handleResponse(response, '점수 저장에 실패했습니다.');
};

export const patchRunnerNickname = async (
  data: RunnerNicknamePatchRequest,
): Promise<void> => {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/runner/scores/nickname`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    },
  );
  await handleResponse(response, '닉네임 변경에 실패했습니다.');
};

export const getRunnerLeaderboard = async (): Promise<
  RunnerLeaderboardEntry[]
> => {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/runner/leaderboard/this-week`,
  );
  const data = await handleResponse<RunnerLeaderboardEntry[]>(
    response,
    '랭킹을 불러오는데 실패했습니다.',
  );
  if (!data) throw new Error('랭킹을 불러오는데 실패했습니다.');
  return data;
};

export const getRunnerLastWeekChampions = async (): Promise<
  RunnerLeaderboardEntry[]
> => {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/runner/leaderboard/last-week`,
  );
  const data = await handleResponse<RunnerLeaderboardEntry[]>(
    response,
    '지난 주 챔피언을 불러오는데 실패했습니다.',
  );
  if (!data) throw new Error('지난 주 챔피언을 불러오는데 실패했습니다.');
  return data;
};

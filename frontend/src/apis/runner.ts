import API_BASE_URL from '@/constants/api';
import { RunnerLeaderboardEntry, RunnerScoreRequest } from '@/types/game';
import { handleResponse } from './utils/apiHelpers';
import { fetchWithTimeout } from './utils/fetchWithTimeout';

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

// TODO: 백엔드 연동 후 아래 목업 데이터 제거하고 실제 API 호출로 교체
// 오늘의 랭킹 (매일 자정 리셋)
const MOCK_LEADERBOARD: RunnerLeaderboardEntry[] = [
  { rank: 1, nickname: '오늘의왕', score: 312 },
  { rank: 2, nickname: '점프마스터', score: 274 },
  { rank: 3, nickname: '카드슬레이어', score: 231 },
  { rank: 4, nickname: '고양이킬러', score: 198 },
  { rank: 5, nickname: '픽셀런너', score: 165 },
  { rank: 6, nickname: '모아동팬', score: 134 },
  { rank: 7, nickname: '런런런', score: 98 },
  { rank: 8, nickname: 'newbie', score: 52 },
  { rank: 9, nickname: '달리기왕', score: 41 },
  { rank: 10, nickname: '초보런너', score: 23 },
];

export const getRunnerLeaderboard = async (): Promise<
  RunnerLeaderboardEntry[]
> => {
  return MOCK_LEADERBOARD;
  // 백엔드 연동 시 아래 코드로 교체:
  // const response = await fetchWithTimeout(`${API_BASE_URL}/api/runner/leaderboard`);
  // const data = await handleResponse<RunnerLeaderboardEntry[]>(
  //   response,
  //   '랭킹을 불러오는데 실패했습니다.',
  // );
  // if (!data) throw new Error('랭킹을 불러오는데 실패했습니다.');
  // return data;
};

// 어제의 챔피언 (전날 최종 상위 3명)
const MOCK_YESTERDAY_CHAMPIONS: RunnerLeaderboardEntry[] = [
  { rank: 1, nickname: '모아동', score: 892 },
  { rank: 2, nickname: '픽셀러너', score: 743 },
  { rank: 3, nickname: '장애물킬러', score: 611 },
];

export const getRunnerYesterdayChampions = async (): Promise<
  RunnerLeaderboardEntry[]
> => {
  return MOCK_YESTERDAY_CHAMPIONS;
  // 백엔드 연동 시 아래 코드로 교체:
  // const response = await fetchWithTimeout(`${API_BASE_URL}/api/runner/leaderboard/yesterday`);
  // const data = await handleResponse<RunnerLeaderboardEntry[]>(
  //   response,
  //   '어제 챔피언을 불러오는데 실패했습니다.',
  // );
  // if (!data) throw new Error('어제 챔피언을 불러오는데 실패했습니다.');
  // return data;
};

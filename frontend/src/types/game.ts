export interface RunnerLeaderboardEntry {
  rank: number;
  nickname: string;
  score: number;
}

export interface RunnerScoreRequest {
  nickname: string;
  score: number;
  sessionId: string;
  /** BE 1단계는 선택값이다. 토큰 발급에 실패한 판이면 생략한다 */
  runToken?: string;
}

export interface RunnerRunResponse {
  runToken: string;
}

export interface RunnerNicknamePatchRequest {
  oldNickname: string;
  newNickname: string;
  sessionId: string;
}

export interface GameRankingEntry {
  rank: number;
  clubName: string;
  clickCount: number;
}

export interface GameRankingResponse {
  clubs: GameRankingEntry[];
  resetAt: string; // ISO 8601
}

export interface RunnerLeaderboardEntry {
  rank: number;
  nickname: string;
  score: number;
}

export interface RunnerScoreRequest {
  nickname: string;
  score: number;
  sessionId: string;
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

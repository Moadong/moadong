package moadong.runner.payload.response;

public record RunnerLeaderboardEntry(
        int rank,
        String nickname,
        int score
) {}

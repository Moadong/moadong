package moadong.runner.service;

import lombok.RequiredArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.runner.entity.RunnerScore;
import moadong.runner.payload.request.RunnerScoreSaveRequest;
import moadong.runner.payload.response.RunnerLeaderboardEntry;
import moadong.runner.repository.RunnerScoreRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;

@Service
@RequiredArgsConstructor
public class RunnerService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final RunnerScoreRepository runnerScoreRepository;

    public void saveScore(RunnerScoreSaveRequest request) {
        LocalDate today = LocalDate.now(KST);
        Optional<RunnerScore> existing = runnerScoreRepository.findByNicknameAndDate(request.nickname(), today);

        if (existing.isPresent()) {
            if (!existing.get().getSessionId().equals(request.sessionId())) {
                throw new RestApiException(ErrorCode.RUNNER_NICKNAME_ALREADY_TAKEN);
            }
            if (request.score() <= existing.get().getScore()) {
                return;
            }
            runnerScoreRepository.save(RunnerScore.builder()
                    .id(existing.get().getId())
                    .nickname(request.nickname())
                    .sessionId(request.sessionId())
                    .score(request.score())
                    .date(today)
                    .build());
        } else {
            runnerScoreRepository.save(RunnerScore.builder()
                    .nickname(request.nickname())
                    .sessionId(request.sessionId())
                    .score(request.score())
                    .date(today)
                    .build());
        }
    }

    public List<RunnerLeaderboardEntry> getLeaderboard(LocalDate date, int limit) {
        List<RunnerScore> scores = runnerScoreRepository.findByDateOrderByScoreDesc(date, PageRequest.of(0, limit));
        return IntStream.range(0, scores.size())
                .mapToObj(i -> new RunnerLeaderboardEntry(i + 1, scores.get(i).getNickname(), scores.get(i).getScore()))
                .toList();
    }
}

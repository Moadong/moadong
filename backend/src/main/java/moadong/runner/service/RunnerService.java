package moadong.runner.service;

import lombok.RequiredArgsConstructor;
import moadong.runner.entity.RunnerScore;
import moadong.runner.payload.request.RunnerScoreSaveRequest;
import moadong.runner.payload.response.RunnerLeaderboardEntry;
import moadong.runner.repository.RunnerScoreRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.stream.IntStream;

@Service
@RequiredArgsConstructor
public class RunnerService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final RunnerScoreRepository runnerScoreRepository;
    private final MongoTemplate mongoTemplate;

    public void saveScore(RunnerScoreSaveRequest request) {
        LocalDate today = LocalDate.now(KST);
        Query query = Query.query(
                Criteria.where("nickname").is(request.nickname())
                        .and("date").is(today)
        );
        Update update = new Update()
                .setOnInsert("nickname", request.nickname())
                .setOnInsert("date", today)
                .max("score", request.score());
        mongoTemplate.upsert(query, update, RunnerScore.class);
    }

    public List<RunnerLeaderboardEntry> getLeaderboard(LocalDate date, int limit) {
        List<RunnerScore> scores = runnerScoreRepository.findByDateOrderByScoreDesc(date, PageRequest.of(0, limit));
        return IntStream.range(0, scores.size())
                .mapToObj(i -> new RunnerLeaderboardEntry(i + 1, scores.get(i).getNickname(), scores.get(i).getScore()))
                .toList();
    }
}

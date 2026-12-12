package moadong.runner.service;

import lombok.RequiredArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.runner.entity.RunnerScore;
import moadong.runner.payload.request.RunnerNicknameUpdateRequest;
import moadong.runner.payload.request.RunnerScoreSaveRequest;
import moadong.runner.payload.response.RunnerLeaderboardEntry;
import moadong.runner.repository.RunnerScoreRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
                        .and("sessionId").is(request.sessionId())
        );
        Update update = new Update().max("score", request.score());
        try {
            mongoTemplate.upsert(query, update, RunnerScore.class);
        } catch (DuplicateKeyException e) {
            throw new RestApiException(ErrorCode.RUNNER_NICKNAME_ALREADY_TAKEN);
        }
    }

    @Transactional
    public void updateNickname(RunnerNicknameUpdateRequest request) {
        if (request.oldNickname().equals(request.newNickname())) {
            return;
        }

        Query ownerQuery = Query.query(
                Criteria.where("nickname").is(request.oldNickname())
                        .and("sessionId").is(request.sessionId())
        );
        List<RunnerScore> userScores = mongoTemplate.find(ownerQuery, RunnerScore.class);
        if (userScores.isEmpty()) {
            throw new RestApiException(ErrorCode.RUNNER_SCORE_NOT_FOUND);
        }

        List<LocalDate> dates = userScores.stream().map(RunnerScore::getDate).toList();
        Query conflictQuery = Query.query(
                Criteria.where("nickname").is(request.newNickname())
                        .and("date").in(dates)
                        .and("sessionId").ne(request.sessionId())
        );
        if (mongoTemplate.exists(conflictQuery, RunnerScore.class)) {
            throw new RestApiException(ErrorCode.RUNNER_NICKNAME_ALREADY_TAKEN);
        }

        try {
            mongoTemplate.updateMulti(ownerQuery, new Update().set("nickname", request.newNickname()), RunnerScore.class);
        } catch (DuplicateKeyException e) {
            throw new RestApiException(ErrorCode.RUNNER_NICKNAME_ALREADY_TAKEN);
        }
    }

    public List<RunnerLeaderboardEntry> getLeaderboard(LocalDate date, int limit) {
        List<RunnerScore> scores = runnerScoreRepository.findByDateOrderByScoreDesc(date, PageRequest.of(0, limit));
        return IntStream.range(0, scores.size())
                .mapToObj(i -> new RunnerLeaderboardEntry(i + 1, scores.get(i).getNickname(), scores.get(i).getScore()))
                .toList();
    }
}

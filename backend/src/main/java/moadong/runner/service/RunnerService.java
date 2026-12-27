package moadong.runner.service;

import io.micrometer.core.instrument.MeterRegistry;
import lombok.RequiredArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.runner.entity.RunnerScore;
import moadong.runner.payload.request.RunnerNicknameUpdateRequest;
import moadong.runner.payload.request.RunnerScoreSaveRequest;
import moadong.runner.payload.response.RunnerLeaderboardEntry;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.stream.IntStream;

@Service
@RequiredArgsConstructor
public class RunnerService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    // runToken을 보내는 프론트는 초당 60스텝 고정이고 10스텝마다 1m를 올리므로(SCORE_INTERVAL) 실제 시간 기준 초당 6m다.
    // 토큰을 보내지 않는 기존 프론트는 프레임마다 한 스텝이라 고주사율 화면에서 더 빨리 오른다. 2단계 전에 새 프론트 배포가 먼저다.
    // 토큰 발급 요청이 게임 시작보다 늦게 도착하는 만큼과 반올림을 감안해 10%와 30m를 더 허용한다.
    static final double METERS_PER_SECOND = 6.0;
    static final double RATE_SLACK = 1.1;
    static final int SCORE_SLACK = 30;
    // 토큰은 공짜로 다시 받을 수 있어 수명을 줄여도 위조 비용은 그대로다. 한 토큰을 오래 돌려 쓰는 범위만 좁힌다.
    // 어제 쌓은 최고점을 다음 날 제출하는 것도 이 제한이 막는다. 점수는 저장 시점 날짜로 기록되며, 해당 날짜가 속한 주의 랭킹에 반영된다.
    // 일요일 자정을 걸치면 다음 주 랭킹으로 넘어간다.
    static final long MAX_RUN_TOKEN_AGE_MS = 60L * 60 * 1000;
    static final String SAVES_METRIC = "runner.score.saves";

    private final MongoTemplate mongoTemplate;
    private final RunnerRunTokenProvider runTokenProvider;
    private final MeterRegistry meterRegistry;

    public String startRun() {
        return runTokenProvider.issue();
    }

    public void saveScore(RunnerScoreSaveRequest request) {
        // 배포 1단계: runToken을 보내지 않는 기존 프론트가 남아 있는 동안은 토큰이 없으면 검증 없이 받는다.
        // 2단계(토큰을 보내는 프론트 배포 후 충분히 지나서): 이 조건을 지워 항상 validatePlausible을 부른다.
        // 그러면 토큰이 없을 때 issuedAt(null)이 empty라 990-3으로 거부된다.
        boolean hasToken = request.runToken() != null && !request.runToken().isBlank();
        if (hasToken) {
            validatePlausible(request.score(), request.runToken());
        }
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
        // 2단계 전환 판단용: token=absent 비율이 거의 0이 되면 토큰을 필수로 바꾼다.
        meterRegistry.counter(SAVES_METRIC, "token", hasToken ? "present" : "absent").increment();
    }

    // 점수는 클라이언트가 계산하므로 서버가 검증할 수 있는 건 토큰 발급 이후 흐른 시간뿐이다.
    // 이 시간 동안 낼 수 없는 점수는 거부한다.
    private void validatePlausible(int score, String runToken) {
        long issuedAt = runTokenProvider.issuedAt(runToken)
                .orElseThrow(() -> new RestApiException(ErrorCode.RUNNER_RUN_TOKEN_INVALID));
        long elapsedMs = Math.max(0, runTokenProvider.nowMillis() - issuedAt);
        if (elapsedMs > MAX_RUN_TOKEN_AGE_MS) {
            throw new RestApiException(ErrorCode.RUNNER_RUN_TOKEN_INVALID);
        }
        if (score > maxPlausibleScore(elapsedMs)) {
            throw new RestApiException(ErrorCode.RUNNER_SCORE_NOT_PLAUSIBLE);
        }
    }

    static long maxPlausibleScore(long elapsedMs) {
        return (long) Math.floor(elapsedMs / 1000.0 * METERS_PER_SECOND * RATE_SLACK) + SCORE_SLACK;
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

    public List<RunnerLeaderboardEntry> getThisWeekLeaderboard(int limit) {
        return getWeeklyLeaderboard(weekStartMonday(LocalDate.now(KST)), limit);
    }

    public List<RunnerLeaderboardEntry> getLastWeekLeaderboard(int limit) {
        return getWeeklyLeaderboard(weekStartMonday(LocalDate.now(KST)).minusWeeks(1), limit);
    }

    @Deprecated
    public List<RunnerLeaderboardEntry> getDailyLeaderboard(LocalDate date, int limit) {
        Aggregation aggregation = Aggregation.newAggregation(
                Aggregation.match(Criteria.where("date").is(date)),
                Aggregation.group("nickname").max("score").as("score"),
                Aggregation.sort(Sort.Direction.DESC, "score"),
                Aggregation.limit(limit),
                Aggregation.project("score").and("_id").as("nickname")
        );
        AggregationResults<NicknameScore> results =
                mongoTemplate.aggregate(aggregation, RunnerScore.class, NicknameScore.class);
        List<NicknameScore> scores = results.getMappedResults();
        return IntStream.range(0, scores.size())
                .mapToObj(i -> new RunnerLeaderboardEntry(i + 1, scores.get(i).nickname(), scores.get(i).score()))
                .toList();
    }

    List<RunnerLeaderboardEntry> getWeeklyLeaderboard(LocalDate weekStart, int limit) {
        LocalDate weekEnd = weekStart.plusDays(6);
        Aggregation aggregation = Aggregation.newAggregation(
                Aggregation.match(Criteria.where("date").gte(weekStart).lte(weekEnd)),
                Aggregation.group("nickname").max("score").as("score"),
                Aggregation.sort(Sort.Direction.DESC, "score"),
                Aggregation.limit(limit),
                Aggregation.project("score").and("_id").as("nickname")
        );
        AggregationResults<NicknameScore> results =
                mongoTemplate.aggregate(aggregation, RunnerScore.class, NicknameScore.class);
        List<NicknameScore> scores = results.getMappedResults();
        return IntStream.range(0, scores.size())
                .mapToObj(i -> new RunnerLeaderboardEntry(i + 1, scores.get(i).nickname(), scores.get(i).score()))
                .toList();
    }

    static LocalDate weekStartMonday(LocalDate date) {
        return date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    private record NicknameScore(String nickname, int score) {
        NicknameScore {
            if (nickname == null) nickname = "";
        }
    }
}

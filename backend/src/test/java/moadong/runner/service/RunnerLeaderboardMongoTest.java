package moadong.runner.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.stream.IntStream;
import moadong.runner.controller.RunnerController;
import moadong.runner.entity.RunnerScore;
import moadong.util.annotations.TestTypeConstants;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.MockedStatic;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.utility.DockerImageName;

@Tag(TestTypeConstants.INTEGRATION_TEST)
class RunnerLeaderboardMongoTest {
    private static final MongoDBContainer MONGO = new MongoDBContainer(DockerImageName.parse("mongo:7"));
    private static final String DAILY_TOP_3 = "zed:100 yun:90 bora:80";
    private static final String WEEKLY_TOP_3 = "zed:100 yun:90 ara:80";
    private static final String TOP_10_TAIL = "erin:60 finn:50 gina:40 hana:30 가람:20";
    private static final String DAILY_TOP_10 = DAILY_TOP_3 + " coco:80 ara:70 " + TOP_10_TAIL;
    private static final String WEEKLY_TOP_10 = WEEKLY_TOP_3 + " bora:80 coco:80 " + TOP_10_TAIL;
    private static final LocalDate MONDAY = LocalDate.of(2026, 12, 28);
    private static MongoClient client;
    private static MockMvc mvc;

    @BeforeAll
    static void start() {
        MONGO.start();
        assertThat(MONGO.getHost()).isIn("localhost", "127.0.0.1", "::1");
        client = MongoClients.create(MONGO.getReplicaSetUrl());
        MongoTemplate mongo = new MongoTemplate(client, "runner_test");
        RunnerService service = new RunnerService(mongo, mock(RunnerRunTokenProvider.class), new SimpleMeterRegistry());
        mvc = MockMvcBuilders.standaloneSetup(new RunnerController(service)).build();

        // 연말을 걸친 한 주와 양쪽 경계 밖의 점수를 함께 둔다.
        mongo.insertAll(List.of(
                score(-1, "before", 999),
                score(0, "alpha", 80),
                score(1, "alpha", 60),
                score(5, "beta", 70),
                score(6, "gamma", 50),
                score(6, "delta", 40),
                score(7, "after", 1000)));
        mongo.insertAll(IntStream.rangeClosed(1, 11)
                .mapToObj(i -> score(21, "player" + i, i)).toList());
        // 같은 기록을 서로 다른 주에 정순과 역순으로 넣어 삽입 순서 의존성을 검사한다.
        mongo.insertAll(tiedScores(28));
        List<RunnerScore> reversed = tiedScores(35);
        Collections.reverse(reversed);
        mongo.insertAll(reversed);
    }

    private static List<RunnerScore> tiedScores(int day) {
        return new ArrayList<>(List.of(
                score(day, "zed", 100), score(day, "yun", 90),
                score(day, "coco", 80), score(day, "bora", 80),
                score(day, "ara", 70), score(day, "erin", 60),
                score(day, "finn", 50), score(day, "gina", 40),
                score(day, "hana", 30), score(day, "나래", 20), score(day, "가람", 20),
                // 주간 집계에서는 ara가 최고점 80으로 공동 점수 그룹의 맨 앞에 온다.
                score(day + 1, "ara", 80), score(day + 2, "ara", 10)));
    }

    private static RunnerScore score(int offset, String nickname, int value) {
        return RunnerScore.builder().date(MONDAY.plusDays(offset)).nickname(nickname)
                .sessionId("session-" + offset).score(value).build();
    }

    @AfterAll
    static void stop() {
        if (client != null) client.close();
        MONGO.stop();
    }

    @ParameterizedTest
    @CsvSource({
            "6, /leaderboard, 'gamma:50 delta:40'",
            "6, /leaderboard/yesterday, beta:70",
            "6, /leaderboard/this-week, 'alpha:80 beta:70 gamma:50 delta:40'",
            "7, /leaderboard, after:1000",
            "7, /leaderboard/yesterday, 'gamma:50 delta:40'",
            "7, /leaderboard/this-week, after:1000",
            "7, /leaderboard/last-week, 'alpha:80 beta:70 gamma:50'",
            "14, /leaderboard/this-week, ''"
    })
    void 일간과_주간_조회가_각각_해당_기간의_순위를_반환한다(int day, String path, String expected) throws Exception {
        leaderboard(day, path).andExpect(content().json(response(expected), true));
    }

    @ParameterizedTest
    @CsvSource({"/leaderboard, 21, 10", "/leaderboard/this-week, 21, 10",
            "/leaderboard/yesterday, 22, 3", "/leaderboard/last-week, 28, 3"})
    void 기간별_상위_인원만_내림차순으로_반환한다(String path, int day, int limit) throws Exception {
        leaderboard(day, path)
                .andExpect(jsonPath("$.data.length()").value(limit))
                .andExpect(jsonPath("$.data[0].score").value(11))
                .andExpect(jsonPath("$.data[%d].score", limit - 1).value(12 - limit));
    }

    @ParameterizedTest
    @CsvSource({
            "/leaderboard, 0, '" + DAILY_TOP_10 + "'",
            "/leaderboard/yesterday, 1, '" + DAILY_TOP_3 + "'",
            "/leaderboard/this-week, 6, '" + WEEKLY_TOP_10 + "'",
            "/leaderboard/last-week, 7, '" + WEEKLY_TOP_3 + "'"
    })
    void 최고점이_같으면_삽입_순서와_무관하게_닉네임순으로_3위와_10위를_결정한다(
            String path, int offset, String expected) throws Exception {
        for (int monday : List.of(28, 35)) {
            leaderboard(monday + offset, path).andExpect(content().json(response(expected), true));
        }
    }

    private static ResultActions leaderboard(int day, String path) throws Exception {
        LocalDate today = MONDAY.plusDays(day);
        try (MockedStatic<LocalDate> dates = mockStatic(LocalDate.class, CALLS_REAL_METHODS)) {
            dates.when(() -> LocalDate.now(ZoneId.of("Asia/Seoul"))).thenReturn(today);
            return mvc.perform(get("/api/runner" + path).accept(MediaType.APPLICATION_JSON))
                    .andExpect(status().isOk());
        }
    }

    private static String response(String expected) {
        var entries = new ArrayList<String>();
        if (!expected.isEmpty()) {
            for (String entry : expected.split(" ")) {
                String[] parts = entry.split(":");
                entries.add("""
                        {"rank":%d,"nickname":"%s","score":%s}
                        """.formatted(entries.size() + 1, parts[0], parts[1]));
            }
        }
        return """
                {"statuscode":"200","message":"ok","data":[%s]}
                """.formatted(String.join(",", entries));
    }
}

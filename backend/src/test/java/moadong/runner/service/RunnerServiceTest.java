package moadong.runner.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.runner.entity.RunnerScore;
import moadong.runner.payload.request.RunnerScoreSaveRequest;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

@UnitTest
class RunnerServiceTest {

    private static final String SECRET = "test-jwt-secret";

    private MutableClock clock;
    private RunnerRunTokenProvider tokenProvider;
    private MongoTemplate mongoTemplate;
    private SimpleMeterRegistry meterRegistry;
    private RunnerService service;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(Instant.parse("2026-12-13T00:00:00Z"));
        tokenProvider = new RunnerRunTokenProvider(SECRET, clock);
        mongoTemplate = mock(MongoTemplate.class);
        meterRegistry = new SimpleMeterRegistry();
        service = new RunnerService(mongoTemplate, tokenProvider, meterRegistry);
    }

    private RunnerScoreSaveRequest request(int score, String runToken) {
        return new RunnerScoreSaveRequest("닉네임", score, "session-1", runToken);
    }

    private RestApiException rejected(int score, String runToken) {
        Throwable thrown = org.assertj.core.api.Assertions.catchThrowable(
                () -> service.saveScore(request(score, runToken)));
        assertThat(thrown).isInstanceOf(RestApiException.class);
        return (RestApiException) thrown;
    }

    @Nested
    @DisplayName("점수 저장")
    class SaveScore {

        @Test
        @DisplayName("토큰을 받자마자 99999를 보내면 거부하고 저장하지 않는다")
        void rejectsForgedMaxScore() {
            String token = service.startRun();
            clock.advance(Duration.ofSeconds(1));

            assertThat(rejected(99999, token).getErrorCode()).isEqualTo(ErrorCode.RUNNER_SCORE_NOT_PLAUSIBLE);
            verify(mongoTemplate, never()).upsert(any(Query.class), any(Update.class), eq(RunnerScore.class));
        }

        @Test
        @DisplayName("실제 플레이 시간에 맞는 점수(1436m를 4분에)는 저장한다")
        void acceptsRealisticScore() {
            String token = service.startRun();
            clock.advance(Duration.ofMinutes(4));

            service.saveScore(request(1436, token));

            verify(mongoTemplate).upsert(any(Query.class), any(Update.class), eq(RunnerScore.class));
        }

        @Test
        @DisplayName("상한은 경과 초 × 6m × 1.1 + 30이고, 경계값까지 받고 1 넘으면 거부한다")
        void boundary() {
            String token = service.startRun();
            clock.advance(Duration.ofSeconds(240));
            long max = RunnerService.maxPlausibleScore(240_000);
            assertThat(max).isEqualTo(1614); // floor(240 * 6.6) + 30

            service.saveScore(request((int) max, token));
            assertThat(rejected((int) max + 1, token).getErrorCode())
                    .isEqualTo(ErrorCode.RUNNER_SCORE_NOT_PLAUSIBLE);
        }

        @Test
        @DisplayName("위조·손상된 토큰은 거부한다")
        void rejectsInvalidToken() {
            String token = service.startRun();
            clock.advance(Duration.ofHours(5));
            String backdated = (Long.parseLong(token.substring(0, token.indexOf('.'))) - 3_600_000)
                    + token.substring(token.indexOf('.'));

            assertThat(rejected(100, backdated).getErrorCode()).isEqualTo(ErrorCode.RUNNER_RUN_TOKEN_INVALID);
            assertThat(rejected(100, "garbage").getErrorCode()).isEqualTo(ErrorCode.RUNNER_RUN_TOKEN_INVALID);
            verify(mongoTemplate, never()).upsert(any(Query.class), any(Update.class), eq(RunnerScore.class));
        }

        @Test
        @DisplayName("배포 1단계: 토큰을 보내지 않는 기존 프론트의 점수는 검증 없이 저장한다")
        void savesWithoutTokenDuringRollout() {
            service.saveScore(request(1436, null));
            service.saveScore(request(1436, " "));

            verify(mongoTemplate, org.mockito.Mockito.times(2))
                    .upsert(any(Query.class), any(Update.class), eq(RunnerScore.class));
        }

        @Test
        @DisplayName("서버 간 시계 오차로 발급 시각이 미래여도 경과 0초로 보고 30m까지는 받는다")
        void futureTokenClampsToZero() {
            String token = service.startRun();
            clock.advance(Duration.ofSeconds(-1));

            service.saveScore(request(30, token));
            assertThat(rejected(31, token).getErrorCode()).isEqualTo(ErrorCode.RUNNER_SCORE_NOT_PLAUSIBLE);
        }

        @Test
        @DisplayName("KST 자정을 걸친 판(23:58 발급, 00:03 제출)은 1시간 안이면 저장한다")
        void acceptsRunCrossingKstMidnight() {
            clock.advance(Duration.ofHours(14).plusMinutes(58)); // 2026-12-13 23:58 KST
            String token = service.startRun();
            clock.advance(Duration.ofMinutes(5)); // 2026-12-14 00:03 KST

            service.saveScore(request(100, token));
            verify(mongoTemplate).upsert(any(Query.class), any(Update.class), eq(RunnerScore.class));
        }

        @Test
        @DisplayName("발급 후 1시간이 지난 토큰은 같은 날이어도 거부한다")
        void rejectsTokenOlderThanOneHour() {
            String token = service.startRun();
            clock.advance(Duration.ofMinutes(60));
            service.saveScore(request(100, token));

            clock.advance(Duration.ofMillis(1));
            assertThat(rejected(100, token).getErrorCode()).isEqualTo(ErrorCode.RUNNER_RUN_TOKEN_INVALID);
        }

        @Test
        @DisplayName("저장 건수를 토큰 유무로 나눠 센다. 거부된 요청은 세지 않는다")
        void countsSavesByTokenPresence() {
            String token = service.startRun();
            clock.advance(Duration.ofMinutes(4));

            service.saveScore(request(1436, token));
            service.saveScore(request(1436, null));
            service.saveScore(request(1436, " "));
            rejected(99999, token);

            assertThat(meterRegistry.counter(RunnerService.SAVES_METRIC, "token", "present").count()).isEqualTo(1.0);
            assertThat(meterRegistry.counter(RunnerService.SAVES_METRIC, "token", "absent").count()).isEqualTo(2.0);
        }
    }

    @Nested
    @DisplayName("토큰")
    class Token {

        @Test
        @DisplayName("발급한 토큰에서 발급 시각을 되찾는다")
        void roundTrip() {
            String token = tokenProvider.issue();

            assertThat(tokenProvider.issuedAt(token)).hasValue(clock.millis());
        }

        @Test
        @DisplayName("다른 비밀키로 서명한 토큰은 받지 않는다")
        void differentSecret() {
            String foreign = new RunnerRunTokenProvider("other-secret", clock).issue();

            assertThat(tokenProvider.issuedAt(foreign)).isEmpty();
        }

        @Test
        @DisplayName("형식이 틀린 토큰은 예외 없이 empty")
        void malformed() {
            for (String token : new String[]{"", ".", "1.", ".abc", "abc.def", "1.2.3", "1.!!!", "99999999999999999999.a"}) {
                assertThat(tokenProvider.issuedAt(token)).as(token).isEmpty();
            }
        }

        @Test
        @DisplayName("발급 시각을 +나 앞자리 0으로 바꾼 토큰은 서명이 같아도 받지 않는다")
        void nonCanonicalTimestamp() {
            String token = tokenProvider.issue();
            String signature = token.substring(token.indexOf('.'));
            String issuedAt = token.substring(0, token.indexOf('.'));

            assertThat(tokenProvider.issuedAt("+" + issuedAt + signature)).isEmpty();
            assertThat(tokenProvider.issuedAt("0" + issuedAt + signature)).isEmpty();
        }

        @Test
        @DisplayName("JWT 비밀키가 없으면 검증은 실패하고 발급은 예외")
        void noSecret() {
            RunnerRunTokenProvider noKey = new RunnerRunTokenProvider(null, clock);

            assertThat(noKey.issuedAt(tokenProvider.issue())).isEmpty();
            assertThatThrownBy(noKey::issue).isInstanceOf(IllegalStateException.class);
        }
    }

    @Nested
    @DisplayName("주간 경계 계산")
    class WeekStartMonday {

        @ParameterizedTest(name = "{0} → {1}")
        @DisplayName("월요일은 자기 자신, 나머지 요일은 직전 월요일을 반환한다")
        @CsvSource({
                "2026-12-28, 2026-12-28", // 월요일 → 자기 자신
                "2026-12-29, 2026-12-28", // 화요일
                "2026-12-30, 2026-12-28", // 수요일
                "2026-12-31, 2026-12-28", // 목요일
                "2027-01-01, 2026-12-28", // 금요일 (연말을 걸친 주)
                "2027-01-02, 2026-12-28", // 토요일
                "2027-01-03, 2026-12-28", // 일요일
        })
        void returnsCorrectMonday(LocalDate input, LocalDate expectedMonday) {
            assertThat(RunnerService.weekStartMonday(input)).isEqualTo(expectedMonday);
        }

        @Test
        @DisplayName("일요일은 같은 주의 월요일(6일 전)을 반환한다")
        void sundayReturnsSameWeekMonday() {
            LocalDate sunday = LocalDate.of(2026, 12, 27); // 일요일
            LocalDate expected = LocalDate.of(2026, 12, 21); // 월요일
            assertThat(RunnerService.weekStartMonday(sunday)).isEqualTo(expected);
        }
    }

    private static final class MutableClock extends Clock {
        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("UTC");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}

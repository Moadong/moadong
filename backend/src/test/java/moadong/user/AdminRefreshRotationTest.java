package moadong.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doCallRealMethod;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import jakarta.servlet.http.Cookie;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.IntStream;
import moadong.club.entity.Club;
import moadong.club.repository.ClubRepository;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.User;
import moadong.user.payload.request.UserLoginRequest;
import moadong.user.payload.request.UserUpdateRequest;
import moadong.user.repository.UserRepository;
import moadong.user.service.UserCommandService;
import moadong.util.annotations.IntegrationTest;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

@IntegrationTest
@AutoConfigureMockMvc
class AdminRefreshRotationTest {
    @SpyBean private UserRepository users;
    @Autowired private ClubRepository clubs;
    @Autowired private MongoTemplate mongo;
    @Autowired private PasswordEncoder encoder;
    @Autowired private UserCommandService service;
    @Autowired private MockMvc mvc;
    @SpyBean private JwtProvider jwt;

    private final String userId = "test" + new ObjectId().toHexString().substring(12);
    private final String initialPassword = "old-" + userId;
    private User admin;
    private RefreshToken first;
    private RefreshToken second;

    @BeforeEach
    void setUp() {
        first = jwt.generateRefreshToken(userId);
        second = jwt.generateRefreshToken(userId);
        var user = User.builder().userId(userId).password(encoder.encode(initialPassword))
                .clubId(new ObjectId().toHexString()).build();
        user.addRefreshToken(first);
        user.addRefreshToken(second);
        admin = users.insert(user);
    }

    @AfterEach
    void cleanUp() {
        if (admin != null) users.deleteById(admin.getId());
    }

    private MockHttpServletResponse refresh(String value) throws Exception {
        return mvc.perform(post("/auth/user/refresh").cookie(new Cookie("refreshToken", value)))
                .andReturn().getResponse();
    }

    private List<RefreshToken> stored() {
        return users.findById(admin.getId()).orElseThrow().getRefreshTokens();
    }

    // 모든 요청이 기존 세션을 확인한 뒤에만 발급을 계속한다. 실제 DB 쓰기는 직렬화하지 않는다.
    private List<MockHttpServletResponse> race(List<String> tokens) throws Exception {
        var ready = new CyclicBarrier(tokens.size());
        doAnswer(call -> {
            ready.await(15, TimeUnit.SECONDS);
            return call.callRealMethod();
        }).when(jwt).generateRefreshToken(userId);
        var pool = Executors.newFixedThreadPool(tokens.size());
        try {
            var jobs = tokens.stream().map(token -> pool.submit(() -> refresh(token))).toList();
            var results = new ArrayList<MockHttpServletResponse>();
            for (var job : jobs) results.add(job.get(25, TimeUnit.SECONDS));
            return results;
        } finally {
            pool.shutdownNow();
            doCallRealMethod().when(jwt).generateRefreshToken(userId);
        }
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void 같은_쿠키의_경합은_한_응답만_교체하고_그_쿠키로_다시_갱신한다(int count) throws Exception {
        var results = race(IntStream.range(0, count).mapToObj(i -> first.getToken()).toList());
        assertSingleRotation(results, List.of(409));
    }

    @Test
    void 요청_시작만_맞춰도_같은_쿠키는_한번만_교체된다() throws Exception {
        var start = new CyclicBarrier(2);
        var pool = Executors.newFixedThreadPool(2);
        try {
            var jobs = IntStream.range(0, 2).mapToObj(i -> pool.submit(() -> {
                start.await(15, TimeUnit.SECONDS);
                return refresh(first.getToken());
            })).toList();
            var results = new ArrayList<MockHttpServletResponse>();
            for (var job : jobs) results.add(job.get(25, TimeUnit.SECONDS));

            // 첫 조회 전에 교체가 끝났으면 401, 조회한 뒤에 교체됐으면 409다.
            assertSingleRotation(results, List.of(401, 409));
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void 조회_이후_지연된_갱신은_먼저_성공한_교체를_덮어쓰지_않는다() throws Exception {
        var checked = new CountDownLatch(1);
        var resume = new CountDownLatch(1);
        var holdFirst = new AtomicBoolean(true);
        doAnswer(call -> {
            if (holdFirst.getAndSet(false)) {
                checked.countDown();
                assertThat(resume.await(20, TimeUnit.SECONDS)).isTrue();
            }
            return call.callRealMethod();
        }).when(jwt).generateRefreshToken(userId);

        var pool = Executors.newSingleThreadExecutor();
        try {
            var delayed = pool.submit(() -> refresh(first.getToken()));
            assertThat(checked.await(15, TimeUnit.SECONDS)).isTrue();
            var winner = refresh(first.getToken());
            assertThat(winner.getStatus()).isEqualTo(200);
            resume.countDown();
            assertSingleRotation(List.of(winner, delayed.get(15, TimeUnit.SECONDS)), List.of(409));
        } finally {
            resume.countDown();
            pool.shutdownNow();
            doCallRealMethod().when(jwt).generateRefreshToken(userId);
        }
    }

    private void assertSingleRotation(List<MockHttpServletResponse> results, List<Integer> failureStatuses)
            throws Exception {
        assertThat(results.stream().filter(r -> r.getStatus() == 200).count()).isOne();
        for (var result : results) {
            if (result.getStatus() == 200) continue;
            assertThat(result.getStatus()).isIn(failureStatuses);
            assertThat(result.getHeader("Set-Cookie")).isNull();
            String code = result.getStatus() == 401 ? "701-1" : "701-3";
            assertThat(result.getContentAsString()).contains(code).doesNotContain("accessToken");
        }
        String winner = results.stream().filter(r -> r.getStatus() == 200).findFirst().orElseThrow()
                .getCookie("refreshToken").getValue();
        assertThat(stored()).hasSize(2);
        assertThat(stored().stream().anyMatch(t -> t.getToken().equals(second.getToken()))).isTrue();
        var stale = refresh(first.getToken());
        assertThat(stale.getStatus()).isEqualTo(401);
        assertThat(stale.getHeader("Set-Cookie")).isNull();
        assertThat(refresh(winner).getStatus()).isEqualTo(200);
    }

    @Test
    void 서로_다른_기기의_동시_갱신은_양쪽_쿠키를_유지한다() throws Exception {
        var results = race(List.of(first.getToken(), second.getToken()));
        for (var response : results) {
            assertThat(response.getStatus()).isEqualTo(200);
            String token = response.getCookie("refreshToken").getValue();
            assertThat(stored().stream().anyMatch(t -> t.getToken().equals(token))).isTrue();
        }
    }

    @Test
    void 기존_중복_항목은_한번만_교체하고_발급기의_만료시각을_저장한다() throws Exception {
        admin.addRefreshToken(first);
        users.save(admin);
        var response = refresh(first.getToken());
        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(stored()).hasSize(2);
        String issued = response.getCookie("refreshToken").getValue();
        var replacement = stored().stream().filter(t -> issued.equals(t.getToken())).findFirst().orElseThrow();
        assertThat(replacement.getExpiresAt()).isAfter(new Date());
        assertThat(refresh(first.getToken()).getStatus()).isEqualTo(401);
    }

    @Test
    void 조회_후_로그아웃된_토큰을_복구하지_않는다() throws Exception {
        doAnswer(call -> {
            service.logoutUser(first.getToken());
            return call.callRealMethod();
        }).when(jwt).generateRefreshToken(userId);
        var result = refresh(first.getToken());
        assertThat(result.getStatus()).isEqualTo(409);
        assertThat(result.getHeader("Set-Cookie")).isNull();
        assertThat(stored()).hasSize(1);
        assertThat(refresh(first.getToken()).getStatus()).isEqualTo(401);
    }

    @Test
    void 한_기기를_갱신하는_동안_다른_기기의_로그아웃과_동의가_유지된다() throws Exception {
        doAnswer(call -> {
            service.logoutUser(second.getToken());
            service.allowPersonalInformation(userId);
            return call.callRealMethod();
        }).when(jwt).generateRefreshToken(userId);
        assertThat(refresh(first.getToken()).getStatus()).isEqualTo(200);
        assertThat(stored()).hasSize(1);
        assertThat(users.findById(admin.getId()).orElseThrow().getAllowedPersonalInformation()).isTrue();
        assertThat(refresh(second.getToken()).getStatus()).isEqualTo(401);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 비밀번호_변경이나_초기화_후_늦은_갱신이_기존_세션을_복원하지_않는다(boolean reset) throws Exception {
        var changed = new MockHttpServletResponse();
        var once = new AtomicBoolean();
        doAnswer(call -> {
            if (once.compareAndSet(false, true)) {
                if (reset) service.reset(userId);
                else service.update(userId, new UserUpdateRequest("new-" + userId), changed);
            }
            return call.callRealMethod();
        }).when(jwt).generateRefreshToken(userId);
        var result = refresh(first.getToken());
        assertThat(result.getStatus()).isEqualTo(409);
        assertThat(result.getHeader("Set-Cookie")).isNull();
        assertThat(refresh(first.getToken()).getStatus()).isEqualTo(401);
        assertThat(refresh(second.getToken()).getStatus()).isEqualTo(401);
        assertThat(stored()).hasSize(reset ? 0 : 1);
        if (!reset) assertThat(refresh(changed.getCookie("refreshToken").getValue()).getStatus()).isEqualTo(200);
    }

    @Test
    void 로그인은_기존_세션을_보존하고_비밀번호_교체_이전_인증은_거부한다() throws Exception {
        var club = Club.forRegistration(admin.getClubId(), admin.getId());
        clubs.insert(club);
        try {
            var response = new MockHttpServletResponse();
            service.loginUser(new UserLoginRequest(userId, initialPassword), response);
            assertThat(stored()).hasSize(3);
            assertThat(refresh(response.getCookie("refreshToken").getValue()).getStatus()).isEqualTo(200);
            doAnswer(call -> {
                service.reset(userId);
                return call.callRealMethod();
            }).when(jwt).generateRefreshToken(userId);
            var rejected = new MockHttpServletResponse();
            assertThatThrownBy(() -> service.loginUser(new UserLoginRequest(userId, initialPassword), rejected))
                    .isInstanceOf(RestApiException.class);
            assertThat(rejected.getHeader("Set-Cookie")).isNull();
            assertThat(stored()).isEmpty();
        } finally {
            clubs.deleteById(admin.getClubId());
        }
    }

    @Test
    void 빈_배열과_기존_null_목록도_로그인_시_초기화된다() {
        mongo.updateFirst(Query.query(Criteria.where("id").is(admin.getId())),
                Update.update("refreshTokens", null), User.class);
        assertThat(users.appendSession(admin.getId(), admin.getPassword(), first)).isOne();
        service.logoutUser(first.getToken());
        assertThat(users.appendSession(admin.getId(), admin.getPassword(), second)).isOne();
        assertThat(stored()).hasSize(1);
    }

    @Test
    void 잘못된_쿠키는_세션을_바꾸지_않는다() throws Exception {
        for (String token : List.of("invalid", jwt.generateAccessToken(userId),
                jwt.generateAccessTokenWithoutExpiration(userId), jwt.generateRefreshToken("other").getToken())) {
            var response = refresh(token);
            assertThat(response.getStatus()).isEqualTo(401);
            assertThat(response.getHeader("Set-Cookie")).isNull();
        }
        assertThat(stored()).hasSize(2);
    }

    @Test
    void 응답이_유실돼도_이전_쿠키나_다른_기기_쿠키가_덮어써지지_않는다() throws Exception {
        assertThat(refresh(first.getToken()).getStatus()).isEqualTo(200);
        var retry = refresh(first.getToken());
        assertThat(retry.getStatus()).isEqualTo(401);
        assertThat(retry.getHeader("Set-Cookie")).isNull();
        assertThat(refresh(second.getToken()).getStatus()).isEqualTo(200);
    }

    @Test
    void 교체_결과를_확인할_수_없으면_쿠키를_발급하지_않는다() throws Exception {
        doThrow(new DataAccessResourceFailureException("test"))
                .when(users).rotateSession(eq(admin.getId()), eq(first.getToken()), any());
        var response = refresh(first.getToken());
        assertThat(response.getStatus()).isEqualTo(503);
        assertThat(response.getContentAsString()).contains("701-4").doesNotContain("accessToken");
        assertThat(response.getHeader("Set-Cookie")).isNull();
    }

    private MockHttpServletResponse logout(String value) throws Exception {
        return mvc.perform(get("/auth/user/logout").cookie(new Cookie("refreshToken", value)))
                .andReturn().getResponse();
    }

    @Test
    void 갱신_후_이전_쿠키로_로그아웃하면_새_쿠키를_지우지_않고_재시도할_수_있다() throws Exception {
        var issued = refresh(first.getToken());
        assertThat(issued.getStatus()).isEqualTo(200);
        String current = issued.getCookie("refreshToken").getValue();

        var stale = logout(first.getToken());
        assertThat(stale.getStatus()).isEqualTo(401);
        assertThat(stale.getHeader("Set-Cookie")).isNull();
        assertThat(stored()).hasSize(2);

        var retry = logout(current);
        assertThat(retry.getStatus()).isEqualTo(200);
        assertThat(retry.getCookie("refreshToken").getMaxAge()).isZero();
        assertThat(refresh(current).getStatus()).isEqualTo(401);
        assertThat(refresh(second.getToken()).getStatus()).isEqualTo(200);
    }

    @Test
    void 로그아웃은_서명된_소유자의_중복_세션만_제거한다() throws Exception {
        admin.addRefreshToken(first);
        users.save(admin);
        var other = User.builder().userId("other" + userId).clubId(new ObjectId().toHexString())
                .password(admin.getPassword()).build();
        other.addRefreshToken(first);
        users.insert(other);
        try {
            assertThat(logout(first.getToken()).getStatus()).isEqualTo(200);
            assertThat(stored()).hasSize(1);
            assertThat(users.findById(other.getId()).orElseThrow().getRefreshTokens()).hasSize(1);
            assertThat(logout(first.getToken()).getStatus()).isEqualTo(401);
            assertThat(users.findById(other.getId()).orElseThrow().getRefreshTokens()).hasSize(1);
        } finally {
            users.deleteById(other.getId());
        }
    }

    @Test
    void 등록된_값이라도_관리자_갱신_쿠키가_아니면_로그아웃할_수_없다() throws Exception {
        for (String value : List.of("invalid", jwt.generateAccessToken(userId),
                jwt.generateAccessTokenWithoutExpiration(userId), jwt.generateRefreshToken("other").getToken())) {
            admin.addRefreshToken(new RefreshToken(value, new Date()));
            users.save(admin);
            var result = logout(value);
            assertThat(result.getStatus()).isEqualTo(401);
            assertThat(result.getHeader("Set-Cookie")).isNull();
            assertThat(stored()).hasSize(admin.getRefreshTokens().size());
        }
    }

    @Test
    void 기존_null_원소와_누락된_토큰은_정상_세션의_갱신과_로그아웃을_막지_않는다() throws Exception {
        admin.getRefreshTokens().add(0, null);
        admin.getRefreshTokens().add(1, new RefreshToken(null, null));
        users.save(admin);
        var issued = refresh(first.getToken());
        assertThat(issued.getStatus()).isEqualTo(200);
        assertThat(refresh(first.getToken()).getStatus()).isEqualTo(401);
        assertThat(logout(issued.getCookie("refreshToken").getValue()).getStatus()).isEqualTo(200);
        assertThat(refresh(second.getToken()).getStatus()).isEqualTo(200);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 갱신_성공_후_비밀번호가_바뀌면_늦게_도착한_갱신_쿠키는_사용할_수_없다(boolean reset) throws Exception {
        var issued = refresh(first.getToken());
        assertThat(issued.getStatus()).isEqualTo(200);
        var changed = new MockHttpServletResponse();
        if (reset) service.reset(userId);
        else service.update(userId, new UserUpdateRequest("new-" + userId), changed);

        for (String token : List.of(first.getToken(), second.getToken(), issued.getCookie("refreshToken").getValue())) {
            var stale = refresh(token);
            assertThat(stale.getStatus()).isEqualTo(401);
            assertThat(stale.getHeader("Set-Cookie")).isNull();
        }
        assertThat(stored()).hasSize(reset ? 0 : 1);
        if (!reset) assertThat(refresh(changed.getCookie("refreshToken").getValue()).getStatus()).isEqualTo(200);
    }

    @Test
    void DB_교체_직후_응답이_끊기면_재발급하거나_이전_세션을_복구하지_않는다() throws Exception {
        doAnswer(call -> {
            RefreshToken next = call.getArgument(2);
            var write = mongo.updateFirst(Query.query(Criteria.where("id").is(admin.getId())
                            .and("refreshTokens.token").is(first.getToken())),
                    Update.update("refreshTokens.$", next), User.class);
            assertThat(write.getModifiedCount()).isOne();
            throw new DataAccessResourceFailureException("result unavailable");
        }).when(users).rotateSession(eq(admin.getId()), eq(first.getToken()), any());
        var response = refresh(first.getToken());
        assertThat(response.getStatus()).isEqualTo(503);
        assertThat(response.getHeader("Set-Cookie")).isNull();
        assertThat(response.getContentAsString()).doesNotContain("accessToken");
        assertThat(stored()).hasSize(2);
        assertThat(refresh(first.getToken()).getStatus()).isEqualTo(401);
        assertThat(refresh(second.getToken()).getStatus()).isEqualTo(200);
    }

    @Test
    void 로그아웃_조회_이후_갱신이_먼저_끝나면_409로_응답하고_쿠키는_유지한다() throws Exception {
        var issued = refresh(first.getToken());
        assertThat(issued.getStatus()).isEqualTo(200);
        // 조회 결과만 갱신 직전으로 고정한다. 삭제 조건은 교체가 끝난 실제 MongoDB에서 평가한다.
        doReturn(Optional.of(admin)).when(users).findSessionOwner(userId, first.getToken());
        var result = logout(first.getToken());
        assertThat(result.getStatus()).isEqualTo(409);
        assertThat(result.getContentAsString()).contains("701-3");
        assertThat(result.getHeader("Set-Cookie")).isNull();
        assertThat(stored()).hasSize(2);
        assertThat(logout(issued.getCookie("refreshToken").getValue()).getStatus()).isEqualTo(200);
        assertThat(refresh(second.getToken()).getStatus()).isEqualTo(200);
    }

    @Test
    void 로그아웃_삭제_결과를_확인하지_못하면_쿠키를_지우지_않는다() throws Exception {
        doThrow(new DataAccessResourceFailureException("test"))
                .when(users).revokeSession(admin.getId(), first.getToken());
        var result = logout(first.getToken());
        assertThat(result.getStatus()).isEqualTo(503);
        assertThat(result.getContentAsString()).contains("701-4");
        assertThat(result.getHeader("Set-Cookie")).isNull();
        assertThat(stored()).hasSize(2);
    }

    @Test
    void 비밀번호_변경_조회_후_초기화가_먼저_끝나면_기존_암호와_세션을_되살리지_않는다() {
        var response = new MockHttpServletResponse();
        doAnswer(call -> {
            service.reset(userId);
            return call.callRealMethod();
        }).when(jwt).generateRefreshToken(userId);

        assertThatThrownBy(() -> service.update(userId, new UserUpdateRequest("new-" + userId), response))
                .isInstanceOfSatisfying(RestApiException.class, error ->
                        assertThat(error.getErrorCode()).isEqualTo(ErrorCode.CONCURRENCY_CONFLICT));
        assertThat(response.getHeader("Set-Cookie")).isNull();
        var current = users.findById(admin.getId()).orElseThrow();
        assertThat(encoder.matches(initialPassword, current.getPassword())).isFalse();
        assertThat(encoder.matches("new-" + userId, current.getPassword())).isFalse();
        assertThat(current.getRefreshTokens()).isEmpty();
    }

    @Test
    void 세션_필드가_없으면_갱신과_로그아웃은_거절하고_새_로그인은_허용한다() throws Exception {
        mongo.updateFirst(Query.query(Criteria.where("id").is(admin.getId())),
                new Update().unset("refreshTokens"), User.class);
        for (var result : List.of(refresh(first.getToken()), logout(first.getToken()))) {
            assertThat(result.getStatus()).isEqualTo(401);
            assertThat(result.getHeader("Set-Cookie")).isNull();
        }
        assertThat(users.appendSession(admin.getId(), admin.getPassword(), second)).isOne();
        assertThat(refresh(second.getToken()).getStatus()).isEqualTo(200);
    }
}

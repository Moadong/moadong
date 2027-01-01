package moadong.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;
import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.RSAKey;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import java.security.KeyPair;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.*;
import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.fcm.service.FcmTokenRegistrationGuard;
import moadong.fcm.service.StudentFcmTokenService;
import moadong.feedback.entity.Feedback;
import moadong.feedback.entity.Letter;
import moadong.feedback.enums.LetterCategory;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider.StudentBearer;
import moadong.global.util.JwtProvider;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.user.service.AppleNotificationService;
import moadong.user.service.AppleNotificationVerifier;
import moadong.user.service.StudentDeletionCleanupScheduler;
import moadong.user.service.StudentOAuthService;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.context.WebApplicationContext;

@IntegrationTest
@TestPropertySource(properties = {"apple.login.client-id=test.web", "apple.login.primary-app-id=test.primary"})
class AppleNotificationTest {
    private static final String URL = "/auth/student/oauth/apple/notifications";
    private static final String ISSUER = "https://appleid.apple.com";
    private static final KeyPair KEY = Keys.keyPairFor(SignatureAlgorithm.RS256);

    @DynamicPropertySource
    static void appleKey(DynamicPropertyRegistry properties) {
        var key = Keys.keyPairFor(SignatureAlgorithm.ES256);
        properties.add("apple.login.team-id", () -> "team");
        properties.add("apple.login.key-id", () -> "key");
        properties.add("apple.login.private-key", () -> Base64.getEncoder().encodeToString(key.getPrivate().getEncoded()));
    }

    private final String subject = UUID.randomUUID().toString();
    private final String phone = "test-" + subject;
    @Autowired StudentUserRepository users;
    @Autowired StudentFcmTokenRepository devices;
    @Autowired StudentFcmTokenService subscriptions;
    @Autowired AppleNotificationService notifications;
    @SpyBean FcmTokenRegistrationGuard registration;
    @Autowired MongoTemplate mongo;
    @Autowired JwtProvider jwt;
    @Autowired StudentOAuthService oauth;
    @Autowired ObjectMapper json;
    @Autowired RestTemplate http;
    @MockBean StudentDeletionCleanupScheduler scheduler;
    private MockMvc mvc;
    private MockRestServiceServer apple;
    private ClientHttpRequestFactory original;
    private String id;
    private String access;
    private String refresh;

    @BeforeEach
    void setup(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        original = http.getRequestFactory();
        var key = new RSAKey.Builder((RSAPublicKey) KEY.getPublic()).keyID("test").build();
        apple = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
        apple.expect(ExpectedCount.manyTimes(), requestTo(ISSUER + "/auth/keys"))
                .andRespond(withSuccess("{\"keys\":[" + key.toJSONString() + "]}", MediaType.APPLICATION_JSON));
        var student = users.save(StudentUser.builder().provider(SocialProvider.APPLE).socialId(subject)
                .createdAt(Date.from(Instant.now().minusSeconds(900))).nickname("학생").build());
        id = student.getId();
        access = jwt.generateAccessToken(id);
        var token = jwt.generateRefreshToken(id);
        refresh = token.getToken();
        users.appendRefreshToken(id, token);
        devices.save(StudentFcmToken.builder().studentId(id).token(phone).clubIds(List.of("club")).build());
        users.save(StudentUser.builder().studentId(id).currentFcmToken(phone).build());
    }

    @AfterEach
    void cleanup() {
        http.setRequestFactory(original);
        mongo.remove(query(where("recipientStudentId").is(id)), Letter.class);
        mongo.remove(query(where("studentId").is(id)), Feedback.class);
        users.deleteById(id);
        users.findByStudentId(id).ifPresent(users::delete);
        devices.findByStudentId(id).ifPresent(devices::delete);
        mongo.remove(query(where("token").is(phone)), StudentDeletionCleanup.class);
    }

    private String signed(String audience, Object events) {
        return Jwts.builder().setHeaderParam("kid", "test").setIssuer(ISSUER).setAudience(audience)
                .setIssuedAt(new Date()).setId(UUID.randomUUID().toString()).claim("events", events)
                .signWith(KEY.getPrivate(), SignatureAlgorithm.RS256).compact();
    }

    private void send(String payload, int statusCode) throws Exception {
        mvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("payload", payload))))
                .andExpect(status().is(statusCode)).andExpect(header().doesNotExist("Set-Cookie"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"consent-revoked", "account-deleted"})
    void revocationStopsSessionsAndPushButKeepsStudentAndChoices(String type) throws Exception {
        var feedback = mongo.insert(Feedback.builder().studentId(id).content("문의").build());
        var letter = mongo.insert(Letter.builder().category(LetterCategory.REPLY).recipientStudentId(id)
                .feedbackId(feedback.getId()).body("답장").readStudentIds(Set.of(id)).build());
        var event = Map.of("type", type, "sub", subject, "event_time", Instant.now().minusSeconds(10).getEpochSecond());
        String payload = signed("test.primary", event);
        mvc.perform(get("/api/student/account").header("Authorization", "Bearer " + access)).andExpect(status().isOk());
        send(payload, 200);
        send(payload, 200);
        mvc.perform(get("/api/student/account").header("Authorization", "Bearer " + access)).andExpect(status().isUnauthorized());
        assertThat(users.findByRefreshTokens_Token(refresh)).isEmpty();
        assertThatThrownBy(() -> oauth.refreshSession(refresh)).isInstanceOf(RestApiException.class);
        assertThatThrownBy(() -> subscriptions.registerAccountDevice(new StudentBearer(id, null), "new-" + phone, null))
                .isInstanceOf(RestApiException.class);
        assertThat(users.findById(id).orElseThrow().getNickname()).isEqualTo("학생");
        assertThat(mongo.findById(feedback.getId(), Feedback.class).getContent()).isEqualTo("문의");
        var retained = mongo.findById(letter.getId(), Letter.class);
        assertThat(retained.getBody()).isEqualTo("답장");
        assertThat(retained.isReadBy(id)).isTrue();
        assertThat(devices.findByStudentId(id)).isEmpty();
        var binding = users.findByStudentId(id).orElseThrow();
        assertThat(binding.getCurrentFcmToken()).isNull();
        assertThat(binding.getDisconnectedClubIds()).containsExactly("club");
        assertThat(mongo.find(query(where("token").is(phone)), StudentDeletionCleanup.class))
                .singleElement().matches(StudentDeletionCleanup::topicsOnly);
    }

    @Test
    void invalidOrUnrelatedEventsLeaveSessionsAndPushAlone() throws Exception {
        var event = Map.of("type", "consent-revoked", "sub", subject, "event_time", System.currentTimeMillis());
        send(signed("another.app", event), 401);
        send("invalid", 401);
        send(signed("test.web", "{invalid"), 401);
        send(signed("test.web", Map.of("type", "account-deleted", "sub", subject, "event_time", Long.MAX_VALUE)), 401);
        send(Jwts.builder().setHeaderParam("kid", "test").setIssuer(ISSUER).setAudience("test.web")
                .setIssuedAt(new Date()).setId("bad-signature").claim("events", event)
                .signWith(Keys.keyPairFor(SignatureAlgorithm.RS256).getPrivate()).compact(), 401);
        send(Jwts.builder().setHeaderParam("kid", "test").setIssuer("https://other.test").setAudience("test.web")
                .setIssuedAt(new Date()).setId("bad-issuer").claim("events", event)
                .signWith(KEY.getPrivate()).compact(), 401);
        mvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isBadRequest());
        send(signed("test.web", Map.of("type", "account-deleted", "event_time", 1)), 401);
        for (String type : List.of("email-enabled", "email-disabled", "new-event")) {
            send(signed("test.web", Map.of("type", type, "sub", subject, "event_time", System.currentTimeMillis())), 200);
        }
        send(signed("test.web", Map.of("type", "account-deleted", "sub", "unknown", "event_time", System.currentTimeMillis())), 200);
        assertThat(users.findByRefreshTokens_Token(refresh)).isPresent();
        assertThat(devices.findByStudentId(id)).isPresent();
    }

    @Test
    void reauthorizationRestoresSubscriptionsWithoutRevivingOldTokens() throws Exception {
        long now = Instant.now().getEpochSecond();
        var event = Map.of("type", "consent-revoked", "sub", subject, "event_time", (now - 30) * 1000);
        var payload = signed("test.web", json.writeValueAsString(event));
        prepareLogin(now);
        send(payload, 200);
        assertThat(users.appendAppleRefreshToken(id, null, jwt.generateRefreshToken(id), now * 1000)).isZero();
        login();
        var token = users.findById(id).orElseThrow().getRefreshTokens().get(0);
        var renewed = oauth.refreshSession(token.getToken());
        send(payload, 200);
        send(signed("test.web", Map.of("type", "consent-revoked", "sub", subject, "event_time", now - 15)), 200);
        mvc.perform(get("/api/student/account").header("Authorization", "Bearer " + renewed.accessToken()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/student/account").header("Authorization", "Bearer " + access))
                .andExpect(status().isUnauthorized());
        assertThat(subscriptions.getSubscribedClubs(id).clubIds()).containsExactly("club");
        send(signed("test.web", Map.of("type", "account-deleted", "sub", subject, "event_time", now)), 200);
        mvc.perform(get("/api/student/account").header("Authorization", "Bearer " + renewed.accessToken()))
                .andExpect(status().isUnauthorized());
    }

    private void prepareLogin(long now) throws Exception {
        String identity = Jwts.builder().setHeaderParam("kid", "test").setIssuer(ISSUER).setAudience("test.web")
                .setSubject(subject).setIssuedAt(Date.from(Instant.ofEpochSecond(now - 5)))
                .setExpiration(Date.from(Instant.now().plusSeconds(300))).signWith(KEY.getPrivate()).compact();
        apple.expect(requestTo(ISSUER + "/auth/token")).andRespond(withSuccess(
                json.writeValueAsString(Map.of("id_token", identity)), MediaType.APPLICATION_JSON));
    }

    private void login() throws Exception {
        mvc.perform(post("/auth/student/oauth/apple/callback").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("code", "sample", "redirectUri", "https://www.moadong.com/login/callback"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.isNewUser").value(false));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void delayedFirstNotificationStillEndsOnlyThePreRevocationSession(boolean reregistered) throws Exception {
        long now = Instant.now().getEpochSecond();
        prepareLogin(now);
        login();
        var newer = users.findById(id).orElseThrow().getRefreshTokens().get(1);
        var renewed = oauth.refreshSession(newer.getToken());
        if (reregistered) {
            mvc.perform(put("/api/student/fcm-token").header("Authorization", "Bearer " + renewed.accessToken())
                    .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("fcmToken", phone))))
                    .andExpect(status().isOk());
        }
        send(signed("test.web", Map.of("type", "consent-revoked", "sub", subject, "event_time", now - 15)), 200);
        assertThat(devices.findByStudentId(id).isPresent()).isEqualTo(reregistered);
        assertThat(subscriptions.getSubscribedClubs(id).clubIds()).containsExactly("club");
        mvc.perform(get("/api/student/account").header("Authorization", "Bearer " + access))
                .andExpect(status().isUnauthorized());
        assertThat(users.findByRefreshTokens_Token(refresh)).isEmpty();
        mvc.perform(get("/api/student/account").header("Authorization", "Bearer " + renewed.accessToken()))
                .andExpect(status().isOk());
    }

    @Test
    void clearsReplyPushEvenWhenTheDeviceRecordIsMissing() throws Exception {
        devices.delete(devices.findByStudentId(id).orElseThrow());
        var binding = users.findByStudentId(id).orElseThrow();
        binding.disconnectDevice(List.of("club"));
        binding.updateCurrentFcmToken(phone);
        users.save(binding);
        send(signed("test.web", Map.of("type", "account-deleted", "sub", subject,
                "event_time", System.currentTimeMillis())), 200);
        assertThat(users.findByStudentId(id).orElseThrow().getCurrentFcmToken()).isNull();
        assertThat(subscriptions.getSubscribedClubs(id).clubIds()).containsExactly("club");
    }

    @Test
    void authorizationFromBeforeTheRevocationCannotStartAnotherSession() throws Exception {
        long now = Instant.now().getEpochSecond();
        prepareLogin(now);
        send(signed("test.web", Map.of("type", "consent-revoked", "sub", subject, "event_time", now)), 200);
        mvc.perform(post("/auth/student/oauth/apple/callback").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("code", "sample", "redirectUri", "https://www.moadong.com/login/callback"))))
                .andExpect(status().isUnauthorized()).andExpect(header().doesNotExist("Set-Cookie"));
        assertThat(users.findById(id).orElseThrow().getRefreshTokens()).isEmpty();
    }

    @Test
    void failedDetachRollsBackSessionChangeAndAllowsRedelivery() {
        var event = new AppleNotificationVerifier.Event("account-deleted", subject, System.currentTimeMillis());
        FcmTokenRegistrationGuard target = AopTestUtils.getUltimateTargetObject(registration);
        doThrow(new IllegalStateException("cleanup unavailable")).doCallRealMethod()
                .when(target).enqueueDisconnect(any());
        assertThatThrownBy(() -> notifications.handle(event)).isInstanceOf(IllegalStateException.class);
        assertThat(users.findByRefreshTokens_Token(refresh)).isPresent();
        assertThat(users.findByStudentId(id).orElseThrow().getCurrentFcmToken()).isEqualTo(phone);
        notifications.handle(event);
        assertThat(users.findByRefreshTokens_Token(refresh)).isEmpty();
        assertThat(devices.findByStudentId(id)).isEmpty();
    }
}

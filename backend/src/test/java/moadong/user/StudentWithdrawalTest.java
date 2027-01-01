package moadong.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.feedback.enums.FeedbackType;
import moadong.feedback.payload.request.FeedbackCreateRequest;
import moadong.feedback.service.FeedbackService;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.user.service.StudentAppLoginService;
import moadong.user.service.StudentDeletionCleanupScheduler;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.context.WebApplicationContext;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;

@IntegrationTest
class StudentWithdrawalTest {
    private static final String APP = "/api/student/account";
    private static final String WEB = "/auth/student/oauth/withdrawal";
    private static final String URI = "https://www.moadong.com/login/callback";
    private static final String VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    private static final String CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
    @Autowired StudentUserRepository users;
    @Autowired StudentFcmTokenRepository devices;
    @Autowired StudentAppLoginService login;
    @Autowired RestTemplate http;
    @Autowired FeedbackService feedback;
    @Autowired JwtProvider jwt;
    @Autowired ObjectMapper json;
    @MockBean S3Client storage;
    private MockMvc mvc;
    private MockRestServiceServer provider;
    private ClientHttpRequestFactory original;
    private StudentUser account;
    private String bearer;

    @BeforeEach
    void setup(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        original = http.getRequestFactory();
        provider = MockRestServiceServer.bindTo(http).build();
        account = users.insert(StudentUser.builder().provider(SocialProvider.GOOGLE)
                .nickname("학생").socialId(UUID.randomUUID().toString()).build());
        bearer = "Bearer " + jwt.generateAccessToken(account.getId());
    }

    @AfterEach
    void clean() {
        http.setRequestFactory(original);
        users.deleteById(account.getId());
    }

    private void google(String subject) {
        provider.expect(requestTo("https://oauth2.googleapis.com/token"))
                .andRespond(withSuccess("{\"access_token\":\"example\"}", MediaType.APPLICATION_JSON));
        provider.expect(requestTo("https://www.googleapis.com/oauth2/v2/userinfo"))
                .andRespond(withSuccess("{\"id\":\"" + subject + "\"}", MediaType.APPLICATION_JSON));
    }

    @Test
    void 정리_작업이_완료된_후에만_스케줄러에_제어권을_돌려준다(
            @Autowired StudentDeletionCleanupScheduler scheduler, @Autowired MongoTemplate mongo) {
        var job = mongo.insert(new StudentDeletionCleanup(account.getId(), null, Set.of(), Instant.EPOCH, Instant.EPOCH));
        when(storage.listObjectsV2(any(ListObjectsV2Request.class))).thenReturn(ListObjectsV2Response.builder().build());
        try {
            scheduler.cleanup();
            assertThat(mongo.findById(account.getId(), StudentDeletionCleanup.class)).isNull();
        } finally {
            mongo.remove(job);
        }
    }

    @Test
    void 이전_토큰이_유효하지_않으면_현재_인증만으로_새_기기를_등록한다() throws Exception {
        String phone = UUID.randomUUID().toString();
        var body = json.writeValueAsBytes(Map.of("fcmToken", phone, "previousAccessToken", "invalid"));
        try {
            mvc.perform(put("/api/student/fcm-token").header("Authorization", "Bearer invalid")
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isUnauthorized());
            mvc.perform(put("/api/student/fcm-token").header("Authorization", bearer)
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.previousDeviceMatched").value(false));
            assertThat(devices.findByToken(phone).orElseThrow().getStudentId()).isEqualTo(account.getId());
        } finally {
            devices.findByToken(phone).ifPresent(devices::delete);
            users.findByStudentId(account.getId()).ifPresent(users::delete);
        }
    }

    @Test
    void 웹은_최종_확인_전에는_삭제하지_않고_일회용_증명만_허용한다() throws Exception {
        var refresh = jwt.generateRefreshToken(account.getId());
        account.addRefreshToken(refresh);
        users.save(account);
        google(account.getSocialId());
        var result = mvc.perform(post(WEB + "/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("provider", "google", "code", "test", "redirectUri", URI))))
                .andExpect(status().isOk()).andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.data.accountId").value(account.getId()))
                .andExpect(jsonPath("$.data.nickname").value("학생"))
                .andReturn().getResponse();
        assertThat(users.existsById(account.getId())).isTrue();
        String proof = json.readTree(result.getContentAsByteArray()).at("/data/proof").asText();
        byte[] body = json.writeValueAsBytes(Map.of("proof", proof));
        mvc.perform(delete(WEB).cookie(new Cookie("refreshToken", refresh.getToken()))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(cookie().maxAge("refreshToken", 0));
        assertThat(users.existsById(account.getId())).isFalse();
        mvc.perform(delete(WEB).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/student/feedback/sent").header("Authorization", bearer))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/auth/student/oauth/refresh").cookie(new Cookie("refreshToken", refresh.getToken())))
                .andExpect(status().isUnauthorized());
        provider.verify();
    }

    @Test
    void 필터를_통과한_뒤_탈퇴했다면_피드백을_남기지_않는다() {
        users.deleteById(account.getId());
        var request = new FeedbackCreateRequest(FeedbackType.BUG, "탈퇴 중이던 계정에서 보낸 피드백", java.util.List.of());
        assertThatThrownBy(() -> feedback.createFeedback(account.getId(), request))
                .isInstanceOf(RestApiException.class);
    }

    @Test
    void 로그인과_탈퇴가_겹치면_늦은_토큰_저장이_계정을_다시_만들지_않는다() {
        String id = account.getId();
        var token = jwt.generateRefreshToken(id);
        assertThat(users.appendRefreshToken(id, token)).isEqualTo(1);
        assertThat(users.findByRefreshTokens_Token(token.getToken())).isPresent();
        users.deleteById(id);
        assertThat(users.appendRefreshToken(id, token)).isZero();
        assertThat(users.existsById(id)).isFalse();
    }

    @Test
    void 미가입_계정을_생성하지_않는다() throws Exception {
        String missing = UUID.randomUUID().toString();
        google(missing);
        mvc.perform(post(WEB + "/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("provider", "google", "code", "test", "redirectUri", URI))))
                .andExpect(status().isUnauthorized());
        assertThat(users.findByProviderAndSocialId(SocialProvider.GOOGLE, missing)).isEmpty();
        provider.verify();
    }

    @Test
    void 만료된_탈퇴_티켓은_로그인_갱신을_유발하는_401을_반환하지_않는다() throws Exception {
        byte[] body = json.writeValueAsBytes(Map.of("ticket", UUID.randomUUID().toString(), "verifier", VERIFIER));
        mvc.perform(delete(APP).header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
        mvc.perform(get(APP).header("Authorization", bearer)).andExpect(status().isOk());
    }

    @Test
    void 앱은_같은_계정만_허용하고_다른_계정_인증으로는_삭제하지_않는다() throws Exception {
        mvc.perform(get(APP)).andExpect(status().isUnauthorized());
        mvc.perform(get(APP).header("Authorization", bearer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provider").value("google"));
        google("different");
        google(account.getSocialId());
        for (int statusCode : new int[]{400, 200}) {
            String ticket = login.complete(login.start("google", CHALLENGE), "test", URI);
            byte[] body = json.writeValueAsBytes(Map.of("ticket", ticket, "verifier", VERIFIER));
            mvc.perform(delete(APP).header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().is(statusCode)).andExpect(header().doesNotExist("Set-Cookie"));
            assertThat(users.existsById(account.getId())).isEqualTo(statusCode != 200);
        }
        provider.verify();
    }
}

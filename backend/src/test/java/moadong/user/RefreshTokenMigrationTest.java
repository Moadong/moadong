package moadong.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import moadong.global.config.properties.JwtProperties;
import moadong.global.util.JwtProvider;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.StudentUser;
import moadong.user.entity.User;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.user.repository.UserRepository;
import moadong.util.annotations.IntegrationTest;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@IntegrationTest
class RefreshTokenMigrationTest {
    @Autowired private StudentUserRepository students;
    @Autowired private UserRepository admins;
    @Autowired private JwtProperties properties;
    @Autowired private JwtProvider jwt;
    @Autowired private ObjectMapper json;
    private MockMvc mvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void 학생은_기존_쿠키로_프로필을_복구하고_POST_로그아웃_후에는_재발급할_수_없다() throws Exception {
        String id = new ObjectId().toHexString();
        var student = StudentUser.builder().id(id).provider(SocialProvider.KAKAO)
                .socialId(UUID.randomUUID().toString()).nickname("학생").build();
        var legacy = legacyToken(id);
        student.addRefreshToken(legacy);
        students.insert(student);
        try {
            String url = "/auth/student/oauth/refresh";
            var response = mvc.perform(post(url).cookie(new Cookie("refreshToken", legacy.getToken())))
                    .andExpect(status().isOk()).andReturn().getResponse();
            String access = json.readTree(response.getContentAsByteArray()).at("/data/accessToken").asText();
            mvc.perform(get("/api/student/profile").header("Authorization", "Bearer " + access))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.nickname").value("학생"));
            Cookie rotated = response.getCookie("refreshToken");
            assertThat(rotated).isNotNull();
            assertThat(students.findByRefreshTokens_Token(legacy.getToken())).isEmpty();
            assertThat(students.findByRefreshTokens_Token(rotated.getValue())).isPresent();

            mvc.perform(post("/auth/student/oauth/logout").cookie(rotated))
                    .andExpect(status().isOk()).andExpect(cookie().maxAge("refreshToken", 0));
            mvc.perform(post(url).cookie(rotated)).andExpect(status().isUnauthorized());
            assertThat(students.findById(id).orElseThrow().getRefreshTokens()).isEmpty();
        } finally {
            students.deleteById(id);
        }
    }

    @Test
    void 관리자도_기존_갱신_쿠키로_새_액세스_토큰을_받는다() throws Exception {
        String userId = "test" + new ObjectId().toHexString().substring(12);
        var legacy = legacyToken(userId);
        var admin = User.builder().userId(userId).clubId(new ObjectId().toHexString()).build();
        admin.addRefreshToken(legacy);
        admins.insert(admin);
        try {
            var response = mvc.perform(post("/auth/user/refresh").cookie(new Cookie("refreshToken", legacy.getToken())))
                    .andExpect(status().isOk()).andReturn().getResponse();
            String access = json.readTree(response.getContentAsByteArray()).at("/data/accessToken").asText();
            assertThat(jwt.extractAdminBearerSubject(access)).isEqualTo(userId);
            var rotated = response.getCookie("refreshToken");
            assertThat(rotated).isNotNull();
            var sessions = admins.findById(admin.getId()).orElseThrow().getRefreshTokens();
            assertThat(sessions).hasSize(1);
            String stored = sessions.get(0).getToken();
            assertThat(legacy.getToken().equals(stored)).isFalse();
            assertThat(rotated.getValue().equals(stored)).isTrue();
        } finally {
            admins.deleteById(admin.getId());
        }
    }

    @Test
    void 관리자는_type이_없는_기존_쿠키로도_현재_기기만_로그아웃한다() throws Exception {
        String userId = "test" + new ObjectId().toHexString().substring(12);
        var legacy = legacyToken(userId);
        var admin = User.builder().userId(userId).clubId(new ObjectId().toHexString()).build();
        // 과거 갱신 로직은 JWT 만료 시각 대신 교체 시각을 저장했다.
        admin.addRefreshToken(new RefreshToken(legacy.getToken(), new Date(0)));
        var otherDevice = jwt.generateRefreshToken(userId);
        admin.addRefreshToken(otherDevice);
        admins.insert(admin);
        try {
            var cookie = new Cookie("refreshToken", legacy.getToken());
            mvc.perform(get("/auth/user/logout").cookie(cookie))
                    .andExpect(status().isOk()).andExpect(cookie().maxAge("refreshToken", 0));
            mvc.perform(post("/auth/user/refresh").cookie(cookie)).andExpect(status().isUnauthorized());
            var sessions = admins.findById(admin.getId()).orElseThrow().getRefreshTokens();
            assertThat(sessions).hasSize(1);
            assertThat(otherDevice.getToken().equals(sessions.get(0).getToken())).isTrue();
        } finally {
            admins.deleteById(admin.getId());
        }
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 만료된_관리자_JWT는_DB에_남아도_갱신과_로그아웃을_거부한다(boolean legacy) throws Exception {
        String userId = "test" + new ObjectId().toHexString().substring(12);
        var now = Instant.now();
        var expired = signedRefreshToken(userId, legacy, now.minusSeconds(600), now.minusSeconds(300));
        var valid = signedRefreshToken(userId, legacy, now.minusSeconds(600), now.plusSeconds(300));
        var admin = User.builder().userId(userId).clubId(new ObjectId().toHexString()).build();
        // DB 만료 시각이 미래여도 서명된 JWT의 만료를 우선한다.
        admin.addRefreshToken(new RefreshToken(expired.getToken(), valid.getExpiresAt()));
        admin.addRefreshToken(valid);
        admins.insert(admin);
        try {
            for (var request : List.of(post("/auth/user/refresh"), get("/auth/user/logout"))) {
                var result = mvc.perform(request.cookie(new Cookie("refreshToken", expired.getToken()))).andReturn();
                var response = result.getResponse();
                assertThat(response.getStatus()).as(result.getRequest().getRequestURI()).isEqualTo(401);
                assertThat(json.readTree(response.getContentAsByteArray()).path("statuscode").asText())
                        .isEqualTo("701-1");
                assertThat(response.getHeader("Set-Cookie")).isNull();
                assertThat(response.getContentAsString()).doesNotContain("accessToken");
                var sessions = admins.findById(admin.getId()).orElseThrow().getRefreshTokens();
                assertThat(sessions).hasSize(2);
                assertThat(sessions.stream().anyMatch(t -> expired.getToken().equals(t.getToken()))).isTrue();
                assertThat(sessions.stream().anyMatch(t -> valid.getToken().equals(t.getToken()))).isTrue();
            }
            mvc.perform(post("/auth/user/refresh").cookie(new Cookie("refreshToken", valid.getToken())))
                    .andExpect(status().isOk());
        } finally {
            admins.deleteById(admin.getId());
        }
    }

    private RefreshToken legacyToken(String subject) {
        var now = Instant.now();
        return signedRefreshToken(subject, true, now, now.plusSeconds(300));
    }

    private RefreshToken signedRefreshToken(String subject, boolean legacy, Instant issuedAt, Instant expiresAt) {
        Date expiry = Date.from(expiresAt);
        var builder = Jwts.builder().setSubject(subject).setIssuedAt(Date.from(issuedAt)).setExpiration(expiry);
        if (!legacy) builder.claim("type", "refresh").setId(UUID.randomUUID().toString());
        String token = builder
                .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(properties.secretKey())), SignatureAlgorithm.HS256)
                .compact();
        return new RefreshToken(token, expiry);
    }
}

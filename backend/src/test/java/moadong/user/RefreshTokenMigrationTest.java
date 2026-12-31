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
            assertThat(admins.findUserByRefreshTokens_Token(legacy.getToken())).isEmpty();
            assertThat(admins.findUserByRefreshTokens_Token(response.getCookie("refreshToken").getValue())).isPresent();
        } finally {
            admins.deleteById(admin.getId());
        }
    }

    private RefreshToken legacyToken(String subject) {
        Date expiry = Date.from(Instant.now().plusSeconds(300));
        String token = Jwts.builder().setSubject(subject).setIssuedAt(new Date()).setExpiration(expiry)
                .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(properties.secretKey())), SignatureAlgorithm.HS256)
                .compact();
        return new RefreshToken(token, expiry);
    }
}

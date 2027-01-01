package moadong.unit.user;

import moadong.user.repository.StudentUserRepository;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.io.Encoders;
import io.jsonwebtoken.security.Keys;
import java.security.Key;
import java.security.Principal;
import java.time.Instant;
import java.util.Date;
import moadong.fcm.controller.FcmV2Controller;
import moadong.fcm.service.StudentFcmTokenService;
import moadong.global.config.SecurityConfig;
import moadong.global.config.properties.JwtProperties;
import moadong.global.exception.GlobalExceptionHandler;
import moadong.global.util.JwtProvider;
import moadong.user.service.CustomUserDetailService;
import moadong.user.service.StudentJwtService;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.User;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

@UnitTest
@SpringJUnitWebConfig(BearerTokenTest.Config.class)
class BearerTokenTest {

    private static final Key KEY = Keys.secretKeyFor(SignatureAlgorithm.HS256);
    private static final String SUBJECT = "3f2a1b4c-5d6e-4f7a-8b9c-0d1e2f3a4b5c";
    private static final String STUDENT = "/api/student/test";
    private static final String ADMIN = "/api/admin/test";

    @Autowired private JwtProvider jwt;
    @Autowired private WebApplicationContext context;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void 새_액세스_토큰은_각_필터에서_인증된다() throws Exception {
        String token = jwt.generateAccessToken(SUBJECT);
        assertThat(typeOf(token)).isEqualTo("access");
        for (String path : new String[]{STUDENT, ADMIN}) {
            mvc.perform(get(path).header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk()).andExpect(content().string(SUBJECT));
        }
        subscribe(token).andExpect(status().isOk());
    }

    @Test
    void 만료_없는_기존_익명_토큰은_학생과_알림_구독에서만_허용한다() throws Exception {
        String token = jwt.generateAccessTokenWithoutExpiration(SUBJECT);
        mvc.perform(get(STUDENT).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(content().string(SUBJECT));
        subscribe(token).andExpect(status().isOk());
        mvc.perform(get(ADMIN).header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 새_갱신_토큰은_재발급에만_사용한다() throws Exception {
        String token = jwt.generateRefreshToken(SUBJECT).getToken();
        assertThat(typeOf(token)).isEqualTo("refresh");
        assertRefreshReadable(token);
        assertRejected(token);
    }

    @Test
    void 기존_만료형_토큰은_재발급_경로에서만_읽을_수_있다() throws Exception {
        String legacy = Jwts.builder().setSubject(SUBJECT)
                .setExpiration(Date.from(Instant.now().plusSeconds(300))).signWith(KEY).compact();
        assertRefreshReadable(legacy);
        assertRejected(legacy);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "other", "refresh", "access"})
    void type이_있으면_만료_없는_익명_토큰으로_취급하지_않는다(String type) throws Exception {
        assertRejected(Jwts.builder().setSubject(SUBJECT).claim("type", type).signWith(KEY).compact());
    }

    @Test
    void 빈_Bearer와_null_용도나_만료값은_익명_인증을_허용하지_않는다() throws Exception {
        assertRejected("");
        assertRejected(Jwts.builder().setPayload("{\"sub\":\"" + SUBJECT + "\",\"exp\":null}")
                .signWith(KEY).compact());
        assertRejected(Jwts.builder().setPayload("{\"sub\":\"" + SUBJECT + "\",\"type\":null}")
                .signWith(KEY).compact());
    }

    @Test
    void 잘못된_용도나_만료된_토큰과_다른_키로_서명한_토큰은_거부한다() throws Exception {
        Date future = Date.from(Instant.now().plusSeconds(300));
        assertRejected(Jwts.builder().setSubject(" ").claim("type", "access")
                .setExpiration(future).signWith(KEY).compact());
        assertRejected(Jwts.builder().setSubject(SUBJECT).claim("type", "other")
                .setExpiration(future).signWith(KEY).compact());
        assertRejected(Jwts.builder().setSubject(SUBJECT).claim("type", "access")
                .setExpiration(new Date(0)).signWith(KEY).compact());
        assertRejected(Jwts.builder().setSubject(SUBJECT).claim("type", "access")
                .setExpiration(future).signWith(Keys.secretKeyFor(SignatureAlgorithm.HS256)).compact());
    }

    @Test
    void 관리자의_조회된_계정이_다르면_인증이_설정되지_않아_보호된_경로에서_403이다() throws Exception {
        mvc.perform(get(ADMIN).header("Authorization", "Bearer " + jwt.generateAccessToken("mismatch")))
                .andExpect(status().isForbidden());
    }

    @Test
    void 삭제한_소셜_계정은_만료_전에도_학생_API와_구독을_사용하지_못한다() throws Exception {
        String token = jwt.generateAccessToken("removed-student");
        mvc.perform(get(STUDENT).header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());
        subscribe(token).andExpect(status().isUnauthorized());
    }

    private Object typeOf(String token) {
        return Jwts.parserBuilder().setSigningKey(KEY).build().parseClaimsJws(token).getBody().get("type");
    }

    private void assertRefreshReadable(String token) {
        assertThat(jwt.extractSubjectIfValid(token)).isEqualTo(SUBJECT);
        assertThat(jwt.validateToken(token, jwt.extractUsername(token))).isTrue();
    }

    private void assertRejected(String token) throws Exception {
        for (String path : new String[]{STUDENT, ADMIN}) {
            mvc.perform(get(path).header("Authorization", "Bearer " + token))
                    .andExpect(status().isUnauthorized());
        }
        subscribe(token).andExpect(status().isUnauthorized());
    }

    private ResultActions subscribe(String token) throws Exception {
        return mvc.perform(put("/api/v2/fcm/subscribe").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"clubIds\":[]}"));
    }

    @RestController
    static class PrincipalController {
        @GetMapping({STUDENT, ADMIN})
        String identity(Principal principal) {
            return principal.getName();
        }
    }

    @Configuration
    @EnableWebMvc
    @Import({SecurityConfig.class, PrincipalController.class, FcmV2Controller.class,
            StudentJwtService.class, GlobalExceptionHandler.class})
    static class Config {
        @Bean
        StudentUserRepository students() {
            return mock(StudentUserRepository.class);
        }

        @Bean
        JwtProvider jwtProvider() {
            return new JwtProvider(new JwtProperties(Encoders.BASE64.encode(KEY.getEncoded()),
                    new JwtProperties.AccessToken(new JwtProperties.Expiration(5, 0)),
                    new JwtProperties.RefreshToken(new JwtProperties.Expiration(0, 2))));
        }

        @Bean
        CustomUserDetailService users() {
            var service = mock(CustomUserDetailService.class);
            var user = User.withUsername(SUBJECT).password("unused").roles("DEVELOPER").build();
            when(service.loadUserByUsername(SUBJECT)).thenReturn(user);
            when(service.loadUserByUsername("mismatch")).thenReturn(user);
            return service;
        }

        @Bean
        StudentFcmTokenService subscriptions() {
            return mock(StudentFcmTokenService.class);
        }
    }
}

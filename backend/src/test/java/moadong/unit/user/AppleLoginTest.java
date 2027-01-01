package moadong.unit.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.anyLong;
import static org.mockito.Mockito.eq;
import static org.mockito.Mockito.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.nimbusds.jose.jwk.RSAKey;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import java.net.SocketTimeoutException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.interfaces.RSAPublicKey;
import java.util.Base64;
import java.util.Date;
import java.util.Optional;
import moadong.global.config.properties.JwtProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider;
import moadong.user.config.AppleLoginProperties;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.user.service.AppleIdTokenVerifier;
import moadong.user.service.StudentOAuthService;
import moadong.user.util.CookieMaker;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

@UnitTest
class AppleLoginTest {
    private static final String ISSUER = "https://appleid.apple.com";
    private static final String CLIENT = "test.example.web";
    private static final String REDIRECT = "https://example.test/login/callback";
    private static final KeyPair APPLE = Keys.keyPairFor(SignatureAlgorithm.RS256);
    private static final KeyPair CLIENT_KEY = Keys.keyPairFor(SignatureAlgorithm.ES256);
    private final StudentUserRepository users = mock(StudentUserRepository.class);
    private final JwtProvider jwt = mock(JwtProvider.class);
    private final JwtProperties properties = new JwtProperties(null, null,
            new JwtProperties.RefreshToken(new JwtProperties.Expiration(0, 2)));
    private final MockHttpServletRequest request = new MockHttpServletRequest();
    private final CookieMaker cookies = spy(new CookieMaker(properties, request));
    private final MockHttpServletResponse response = new MockHttpServletResponse();
    private final RestTemplate http = new RestTemplate();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
    private StudentOAuthService service;

    @BeforeEach
    void setup() {
        request.setServerName("zepelown.store");
        String pem = "-----BEGIN PRIVATE KEY-----\n"
                + Base64.getMimeEncoder().encodeToString(CLIENT_KEY.getPrivate().getEncoded())
                + "\n-----END PRIVATE KEY-----";
        var props = new AppleLoginProperties(CLIENT, "test-team", "test-key", pem);
        service = new StudentOAuthService(http, users, jwt, cookies, null, null, props,
                new AppleIdTokenVerifier(http, props));
    }

    private void reply(String scenario) {
        var publicKey = new RSAKey.Builder((RSAPublicKey) APPLE.getPublic()).keyID("test-apple").build();
        server.expect(requestTo(ISSUER + "/auth/keys"))
                .andRespond(withSuccess("{\"keys\":[" + publicKey.toJSONString() + "]}", MediaType.APPLICATION_JSON));
        replyWithToken(scenario);
    }

    private void replyWithToken(String scenario) {
        Date expires = new Date(System.currentTimeMillis() + (scenario.equals("expired") ? -300000 : 300000));
        var signer = scenario.equals("wrongKey") ? Keys.keyPairFor(SignatureAlgorithm.RS256) : APPLE;
        String audience = switch (scenario) {
            case "wrongAudience" -> "different.example.web";
            case "noAudience" -> null;
            default -> CLIENT;
        };
        String token = Jwts.builder().setHeaderParam("kid", "test-apple")
                .setIssuer(scenario.equals("wrongIssuer") ? "https://other.test" : ISSUER)
                .setAudience(audience)
                .setIssuedAt(new Date(System.currentTimeMillis() - 600000))
                .setExpiration(scenario.equals("noExpiry") ? null : expires)
                .setSubject(scenario.equals("noSubject") ? null : "student")
                .signWith(signer.getPrivate(), SignatureAlgorithm.RS256).compact();
        server.expect(requestTo(ISSUER + "/auth/token"))
                .andExpect(req -> {
                    String form = ((MockClientHttpRequest) req).getBodyAsString();
                    String secret = form.split("client_secret=")[1].split("&")[0];
                    var parsed = Jwts.parserBuilder().setSigningKey(CLIENT_KEY.getPublic()).build()
                            .parseClaimsJws(URLDecoder.decode(secret, StandardCharsets.UTF_8));
                    assertThat(parsed.getHeader().getAlgorithm()).isEqualTo("ES256");
                    assertThat(parsed.getHeader().getKeyId()).isEqualTo("test-key");
                    assertThat(parsed.getBody().getIssuer()).isEqualTo("test-team");
                    assertThat(parsed.getBody().getAudience()).isEqualTo(ISSUER);
                    assertThat(parsed.getBody().getSubject()).isEqualTo(CLIENT);
                })
                .andRespond(withSuccess("{\"id_token\":\"" + token + "\"}", MediaType.APPLICATION_JSON));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void issuesStudentSession(boolean newStudent) {
        reply("valid");
        var existing = StudentUser.builder().id("local-id").provider(SocialProvider.APPLE).socialId("student").build();
        when(users.findByProviderAndSocialId(SocialProvider.APPLE, "student"))
                .thenReturn(newStudent ? Optional.empty() : Optional.of(existing));
        if (newStudent) when(users.save(any(StudentUser.class))).thenReturn(existing);
        when(users.appendAppleRefreshToken(any(), isNull(), any(), anyLong())).thenReturn(1L);
        when(jwt.generateAccessToken(eq("local-id"), anyLong())).thenReturn("local-access");
        when(jwt.generateRefreshToken("local-id")).thenReturn(new RefreshToken("local-refresh", new Date()));
        var login = service.loginWithApple("test-code", REDIRECT, response);
        assertThat(login.isNewUser()).isEqualTo(newStudent);
        assertThat(login.accessToken()).isEqualTo("local-access");
        assertThat(response.getHeader("Set-Cookie"))
                .contains("refreshToken=local-refresh", "Path=/auth/student/oauth", "Max-Age=7200",
                        "HttpOnly", "Secure", "SameSite=None")
                .doesNotContain("Domain=");
        verify(users, times(newStudent ? 1 : 0)).save(any(StudentUser.class));
        verify(users).appendAppleRefreshToken(any(), isNull(), any(), anyLong());
        server.verify();
    }

    private void rejects(ErrorCode error) {
        var ex = assertThrows(RestApiException.class,
                () -> service.loginWithApple("test-code", REDIRECT, response));
        verifyNoInteractions(users, jwt, cookies);
        assertThat(ex.getErrorCode()).isEqualTo(error);
        server.verify();
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"wrongIssuer", "wrongAudience", "noAudience", "expired", "noExpiry", "wrongKey", "noSubject"})
    void rejectsInvalidIdentityBeforeLookup(String scenario) {
        reply(scenario);
        rejects(ErrorCode.SOCIAL_OAUTH_FAILED);
    }

    @Test
    void reportsTokenTimeoutAsGatewayFailure() {
        server.expect(requestTo(ISSUER + "/auth/token")).andRespond(withException(new SocketTimeoutException()));
        rejects(ErrorCode.SOCIAL_OAUTH_FAILED);
    }

    @Test
    void reportsTokenServerErrorAsGatewayFailure() {
        server.expect(requestTo(ISSUER + "/auth/token")).andRespond(withServerError());
        rejects(ErrorCode.SOCIAL_OAUTH_FAILED);
    }

    @Test
    @ExtendWith(OutputCaptureExtension.class)
    void logsKeyServerFailureSeparately(CapturedOutput output) {
        server.expect(requestTo(ISSUER + "/auth/keys")).andRespond(withServerError());
        replyWithToken("valid");
        rejects(ErrorCode.SOCIAL_OAUTH_FAILED);
        assertThat(output.getAll()).contains("Apple 공개키 조회 실패").doesNotContain("Apple ID 토큰 검증 실패");
    }

    @Test
    void rejectsInvalidCode() {
        server.expect(requestTo(ISSUER + "/auth/token")).andRespond(withBadRequest());
        rejects(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
    }

    @Test
    void rejectsMalformedToken() {
        server.expect(requestTo(ISSUER + "/auth/token"))
                .andRespond(withSuccess("{\"id_token\":\"malformed\"}", MediaType.APPLICATION_JSON));
        rejects(ErrorCode.SOCIAL_OAUTH_FAILED);
    }

    @Test
    void rejectsMissingIdToken() {
        server.expect(requestTo(ISSUER + "/auth/token")).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        rejects(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
    }
}

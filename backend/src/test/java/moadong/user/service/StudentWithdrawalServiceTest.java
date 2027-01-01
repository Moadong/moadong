package moadong.user.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import java.time.Instant;
import java.util.Base64;
import org.springframework.security.oauth2.jwt.Jwt;
import java.util.Optional;
import moadong.user.config.AppleLoginProperties;
import moadong.user.config.KakaoLoginProperties;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.Test;

@UnitTest
class StudentWithdrawalServiceTest {
    private final StudentUserRepository users = mock(StudentUserRepository.class);
    private final StudentAppLoginService app = mock(StudentAppLoginService.class);
    private final StudentOAuthService oauth = mock(StudentOAuthService.class);
    private final StudentAccountDeletionService deletion = mock(StudentAccountDeletionService.class);
    private final StudentWithdrawalService service = new StudentWithdrawalService(users, app, oauth, deletion, null);

    @Test
    void 다른_Apple_계정의_연결은_해제하지_않는다() {
        apple("other");
        assertThatThrownBy(() -> service.withdrawApp("id", "ticket", "verifier"))
                .isInstanceOf(RestApiException.class);
        verify(oauth, never()).revokeApple(any());
        verifyNoInteractions(deletion);
    }

    @Test
    void Apple_연결_해제에_실패하면_삭제하지_않는다() {
        apple("owner");
        doThrow(new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED)).when(oauth).revokeApple("access");
        assertThatThrownBy(() -> service.withdrawApp("id", "ticket", "verifier"))
                .isInstanceOf(RestApiException.class);
        verify(oauth).revokeApple("access");
        verifyNoInteractions(deletion);
    }

    @Test
    void Apple_인증에서_받은_접근_토큰을_폼으로_폐기한다() {
        var http = new RestTemplate();
        var server = MockRestServiceServer.bindTo(http).build();
        var key = Keys.keyPairFor(SignatureAlgorithm.ES256).getPrivate();
        var apple = new AppleLoginProperties("client", "team", "key",
                Base64.getEncoder().encodeToString(key.getEncoded()));
        var verifier = mock(AppleIdTokenVerifier.class);
        when(verifier.verifyIdToken("id-token")).thenReturn(Jwt
                .withTokenValue("id-token").header("alg", "RS256").subject("owner").issuedAt(Instant.now()).build());
        var service = new StudentOAuthService(http, users, null, null, null, null, apple, verifier);
        server.expect(requestTo("https://appleid.apple.com/auth/token"))
                .andRespond(withSuccess("""
                        {"id_token":"id-token","access_token":"apple-access"}
                        """, MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://appleid.apple.com/auth/revoke"))
                .andExpect(req -> assertThat(((MockClientHttpRequest) req).getBodyAsString())
                        .contains("client_id=client", "token=apple-access", "token_type_hint=access_token", "client_secret=")
                        .doesNotContain("id-token"))
                .andRespond(withSuccess());
        var identity = service.identify(SocialProvider.APPLE, "code", "uri");
        assertThat(identity.socialId()).isEqualTo("owner");
        service.revokeApple(identity.appleAccessToken());
        server.verify();
        verifyNoInteractions(users);
    }

    @Test
    void 카카오_숫자_식별자로_본인만_확인하고_회원가입은_하지_않는다() {
        var http = new RestTemplate();
        var server = MockRestServiceServer.bindTo(http).build();
        var service = new StudentOAuthService(http, users, null, null,
                new KakaoLoginProperties("client", "secret"), null, null, null);
        server.expect(requestTo("https://kauth.kakao.com/oauth/token"))
                .andRespond(withSuccess("{\"access_token\":\"example\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://kapi.kakao.com/v2/user/me"))
                .andRespond(withSuccess("{\"id\":12345678901}", MediaType.APPLICATION_JSON));
        assertThat(service.identify(SocialProvider.KAKAO, "code", "uri").socialId()).isEqualTo("12345678901");
        server.verify();
        verifyNoInteractions(users);
    }

    private void apple(String subject) {
        var owner = StudentUser.builder().id("id").provider(SocialProvider.APPLE).socialId("owner").build();
        when(users.findById("id")).thenReturn(Optional.of(owner));
        when(app.consumeTicket("ticket", "verifier")).thenReturn(new StudentAppLoginService.OAuthCode("apple", "code", "uri"));
        when(oauth.identify(SocialProvider.APPLE, "code", "uri"))
                .thenReturn(new StudentOAuthService.Identity(subject, "access"));
    }
}

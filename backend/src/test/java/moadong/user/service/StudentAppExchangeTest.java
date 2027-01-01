package moadong.user.service;

import java.time.Duration;
import moadong.global.exception.RestApiException;
import moadong.user.payload.response.StudentAppSession;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@IntegrationTest
class StudentAppExchangeTest {
    @Autowired StringRedisTemplate redis;
    static final String VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    static final String CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

    @ParameterizedTest
    @ValueSource(strings = {"apple", "google", "kakao"})
    void onlyTheInitiatingAppCanFinishOnce(String provider) {
        var oauth = mock(StudentOAuthService.class);
        var login = new StudentAppLoginService(redis, oauth);
        String state = login.start(provider, CHALLENGE);
        String ticket = login.complete(state, "code", "uri");
        var session = new StudentAppSession("a", "b", true);
        switch (provider) {
            case "apple" -> when(oauth.loginWithApple("code", "uri")).thenReturn(session);
            case "google" -> when(oauth.loginWithGoogle("code", "uri")).thenReturn(session);
            case "kakao" -> when(oauth.loginWithKakao("code", "uri")).thenReturn(session);
        }
        assertThatThrownBy(() -> login.exchange(ticket, "wrong")).isInstanceOf(RestApiException.class);
        assertThat(login.exchange(ticket, VERIFIER)).isSameAs(session);
        assertThatThrownBy(() -> login.exchange(ticket, VERIFIER)).isInstanceOf(RestApiException.class);
    }

    @Test
    void cancellingAnIssuedTicketPreventsExchange() {
        var login = new StudentAppLoginService(redis, mock(StudentOAuthService.class));
        String state = login.start("apple", CHALLENGE);
        String ticket = login.complete(state, "code", "uri");
        login.cancel(state, VERIFIER);
        assertThatThrownBy(() -> login.exchange(ticket, VERIFIER)).isInstanceOf(RestApiException.class);
    }

    @Test
    void expiredRequest() {
        var login = new StudentAppLoginService(redis, mock(StudentOAuthService.class));
        String state = login.start("apple", CHALLENGE);
        redis.expire("student:app-login:state:" + state, Duration.ZERO);
        assertThatThrownBy(() -> login.complete(state, "code", "uri")).isInstanceOf(RestApiException.class);
    }
}

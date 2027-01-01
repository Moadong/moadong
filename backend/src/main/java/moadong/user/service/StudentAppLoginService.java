package moadong.user.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.Base64;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.payload.response.StudentAppSession;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class StudentAppLoginService {
    private static final String PREFIX = "student:app-login:";
    private final StringRedisTemplate redis;
    private final StudentOAuthService oauth;

    public String start(String provider, String challenge) {
        String state = UUID.randomUUID().toString();
        redis.opsForValue().set(PREFIX + "state:" + state, provider + ":" + challenge, Duration.ofMinutes(5));
        redis.opsForValue().set(PREFIX + "active:" + state + ":" + challenge, "1", Duration.ofMinutes(6));
        return state;
    }

    public String complete(String state, String code, String redirectUri) {
        String registration = consume("state:" + state);
        String[] parts = registration.split(":", 2);
        if (!Boolean.TRUE.equals(redis.hasKey(PREFIX + "active:" + state + ":" + parts[1]))) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }
        String ticket = UUID.randomUUID().toString();
        // 앱으로 전달하는 티켓만으로는 교환할 수 없다. 제공사 코드는 짧게 보관하고 한 번만 꺼낸다.
        redis.opsForValue().set(PREFIX + "ticket:" + ticket + ":" + parts[1],
                state + "\n" + parts[0] + "\n" + redirectUri + "\n" + code, Duration.ofSeconds(60));
        return ticket;
    }

    record OAuthCode(String provider, String code, String redirectUri) {}

    OAuthCode consumeTicket(String ticket, String verifier) {
        String challenge = challenge(verifier);
        String[] payload = consume("ticket:" + ticket + ":" + challenge).split("\n", 2);
        consume("active:" + payload[0] + ":" + challenge);
        String[] data = payload[1].split("\n", 3);
        return new OAuthCode(data[0], data[2], data[1]);
    }

    public StudentAppSession exchange(String ticket, String verifier) {
        OAuthCode data = consumeTicket(ticket, verifier);
        return switch (data.provider()) {
            case "kakao" -> oauth.loginWithKakao(data.code(), data.redirectUri());
            case "google" -> oauth.loginWithGoogle(data.code(), data.redirectUri());
            case "apple" -> oauth.loginWithApple(data.code(), data.redirectUri());
            default -> throw new RestApiException(ErrorCode.TOKEN_INVALID);
        };
    }

    public void cancel(String state, String verifier) {
        if (Boolean.TRUE.equals(redis.delete(PREFIX + "active:" + state + ":" + challenge(verifier)))) {
            redis.delete(PREFIX + "state:" + state);
        }
    }

    private String consume(String key) {
        String value = redis.opsForValue().getAndDelete(PREFIX + key);
        if (value == null) throw new RestApiException(ErrorCode.TOKEN_INVALID);
        return value;
    }

    private String challenge(String verifier) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}

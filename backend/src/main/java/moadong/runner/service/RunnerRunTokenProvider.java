package moadong.runner.service;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Base64;
import java.util.OptionalLong;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import moadong.global.config.properties.JwtProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 러너 한 판의 시작 시각을 서버가 서명해 주는 토큰. 형식은 "{발급 epoch ms}.{HMAC-SHA256 base64url}".
 *
 * <p>점수는 브라우저가 계산하므로 서버가 확인할 수 있는 건 실제로 흐른 시간뿐이다. 발급 시각을 서버 시계로
 * 찍어 두고, 점수 저장 때 그 사이에 나올 수 없는 점수를 거른다. 상태를 저장하지 않아 인증 없는 발급
 * API가 Redis·DB를 채울 일이 없다.
 *
 * <p>서명 키는 JWT 비밀키에서 용도 라벨로 파생한다. 같은 키를 그대로 쓰지 않고, 형식도 JWT가 아니라서
 * 이 토큰이 로그인 토큰으로 받아들여질 수 없다.
 */
@Component
public class RunnerRunTokenProvider {

    private static final String ALGORITHM = "HmacSHA256";
    private static final String KEY_LABEL = "moadong-runner-run-token-v1";

    private final byte[] key; // JWT 비밀키가 없으면 null. 발급하면 500, 검증하면 실패로 끝난다.
    private final Clock clock;

    @Autowired
    public RunnerRunTokenProvider(JwtProperties jwtProperties) {
        this(jwtProperties.secretKey(), Clock.systemUTC());
    }

    RunnerRunTokenProvider(String secret, Clock clock) {
        this.key = secret == null || secret.isBlank()
                ? null
                : hmac(secret.getBytes(StandardCharsets.UTF_8), KEY_LABEL.getBytes(StandardCharsets.UTF_8));
        this.clock = clock;
    }

    public String issue() {
        if (key == null) {
            throw new IllegalStateException("jwt.secretKey가 없어 러너 토큰을 발급할 수 없습니다.");
        }
        long issuedAt = clock.millis();
        return issuedAt + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(sign(issuedAt));
    }

    /** 서명이 맞으면 발급 시각(epoch ms)을, 형식이 틀리거나 위조됐으면 empty를 돌려준다. */
    public OptionalLong issuedAt(String token) {
        if (key == null || token == null) {
            return OptionalLong.empty();
        }
        int dot = token.indexOf('.');
        if (dot <= 0 || dot != token.lastIndexOf('.')) {
            return OptionalLong.empty();
        }
        try {
            String issuedAtText = token.substring(0, dot);
            long issuedAt = Long.parseLong(issuedAtText);
            // "+123"·"0123"처럼 같은 서명에 겉모습만 다른 토큰이 생기지 않게 정규형만 받는다.
            if (!Long.toString(issuedAt).equals(issuedAtText)) {
                return OptionalLong.empty();
            }
            byte[] actual = Base64.getUrlDecoder().decode(token.substring(dot + 1));
            return MessageDigest.isEqual(sign(issuedAt), actual)
                    ? OptionalLong.of(issuedAt)
                    : OptionalLong.empty();
        } catch (IllegalArgumentException e) { // NumberFormatException 포함
            return OptionalLong.empty();
        }
    }

    public long nowMillis() {
        return clock.millis();
    }

    private byte[] sign(long issuedAt) {
        return hmac(key, Long.toString(issuedAt).getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] hmac(byte[] key, byte[] message) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(new SecretKeySpec(key, ALGORITHM));
            return mac.doFinal(message);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}

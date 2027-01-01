package moadong.user.service;

import com.nimbusds.jose.RemoteKeySourceException;
import java.time.Instant;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.config.AppleLoginProperties;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestTemplate;

@Slf4j
@Component
public class AppleIdTokenVerifier {
    private static final String ISSUER = "https://appleid.apple.com";

    private final NimbusJwtDecoder decoder;
    private final String clientId;

    public AppleIdTokenVerifier(RestTemplate restTemplate, AppleLoginProperties properties) {
        this.clientId = properties.clientId();
        this.decoder = NimbusJwtDecoder.withJwkSetUri(ISSUER + "/auth/keys")
                .restOperations(restTemplate)
                .jwsAlgorithm(SignatureAlgorithm.RS256)
                .build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(ISSUER));
    }

    public Jwt verifyIdToken(String idToken) {
        Jwt token = decode(idToken, false);
        // 로그인과 서버 알림의 수신자 및 필수 클레임은 서로 다르다.
        if (!StringUtils.hasText(clientId) || !List.of(clientId).equals(token.getAudience())
                || token.getExpiresAt() == null || !token.getExpiresAt().isAfter(Instant.now())
                || token.getIssuedAt() == null || token.getIssuedAt().isAfter(Instant.now().plusSeconds(60))
                || token.hasClaim("events") || !StringUtils.hasText(token.getSubject())) {
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
        }
        return token;
    }

    Jwt decode(String signedToken, boolean notification) {
        try {
            return decoder.decode(signedToken);
        } catch (JwtException e) {
            if (e.getCause() instanceof RemoteKeySourceException keyFailure) {
                Throwable cause = keyFailure.getCause() == null ? keyFailure : keyFailure.getCause();
                log.warn("Apple 공개키 조회 실패. type={}", cause.getClass().getSimpleName());
                if (notification) throw new RestApiException(ErrorCode.APPLE_KEYS_UNAVAILABLE);
            } else if (notification) {
                throw new RestApiException(ErrorCode.APPLE_NOTIFICATION_INVALID);
            } else {
                log.warn("Apple ID 토큰 검증 실패. type={}", e.getClass().getSimpleName());
            }
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
        }
    }
}

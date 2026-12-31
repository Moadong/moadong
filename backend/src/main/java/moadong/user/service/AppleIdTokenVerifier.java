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

    public String verifyAndGetSubject(String idToken) {
        Jwt token;
        try {
            token = decoder.decode(idToken);
        } catch (JwtException e) {
            if (e.getCause() instanceof RemoteKeySourceException keyFailure) {
                Throwable cause = keyFailure.getCause() == null ? keyFailure : keyFailure.getCause();
                log.warn("Apple 공개키 조회 실패. type={}", cause.getClass().getSimpleName());
            } else {
                log.warn("Apple ID 토큰 검증 실패. type={}", e.getClass().getSimpleName());
            }
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
        }

        // 이 웹 로그인 경로는 설정한 Services ID 하나만 신뢰한다.
        if (!StringUtils.hasText(clientId) || !List.of(clientId).equals(token.getAudience())
                || token.getExpiresAt() == null || !token.getExpiresAt().isAfter(Instant.now())
                || !StringUtils.hasText(token.getSubject())) {
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
        }
        return token.getSubject();
    }
}

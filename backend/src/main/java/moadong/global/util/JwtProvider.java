package moadong.global.util;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.jackson.io.JacksonDeserializer;
import io.jsonwebtoken.security.Keys;
import lombok.RequiredArgsConstructor;
import moadong.global.config.properties.JwtProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.RefreshToken;
import org.springframework.stereotype.Component;

import java.security.Key;
import java.util.Date;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class JwtProvider {

    private static final String TYPE = "type";
    private static final String ACCESS = "access";
    private static final String REFRESH = "refresh";

    private static final JacksonDeserializer<Map<String, ?>> JSON = new JacksonDeserializer<>();

    private final JwtProperties jwtProperties;

    private static final String APPLE_AUTH_TIME = "appleAuthenticatedAt";

    public String generateAccessToken(String username) {
        return generateAccessToken(username, null);
    }

    public String generateAccessToken(String username, Long appleAuthenticatedAt) {
        return Jwts.builder()
                .claim(APPLE_AUTH_TIME, appleAuthenticatedAt)
                .setSubject(username)
                .claim(TYPE, ACCESS)
                .setIssuedAt(new Date())
                .setExpiration(new Date(System.currentTimeMillis() + (long) jwtProperties.accessToken().expiration().min() * 1000 * 60))
                .signWith(SignatureAlgorithm.HS256, jwtProperties.secretKey())
                .compact();
    }

    public String generateAccessTokenWithoutExpiration(String subject) {
        return Jwts.builder()
                .setSubject(subject)
                .setIssuedAt(new Date())
                .signWith(SignatureAlgorithm.HS256, jwtProperties.secretKey())
                .compact();
    }

    public RefreshToken generateRefreshToken(String username) {
        Date expiresAt = new Date(System.currentTimeMillis() + (long) jwtProperties.refreshToken().expiration().hour() * 1000 * 60 * 60);
        String refreshToken = Jwts.builder()
                .setSubject(username)
                .claim(TYPE, REFRESH)
                .setId(java.util.UUID.randomUUID().toString())
                .setIssuedAt(new Date())
                .setExpiration(expiresAt)
                .signWith(SignatureAlgorithm.HS256, jwtProperties.secretKey())
                .compact();
        return new RefreshToken(refreshToken,expiresAt);
    }

    // 기존 만료형 쿠키에는 type이 없다. 두 형식 모두 사용자 문서의 등록 여부까지 확인해야 한다.
    public String extractAdminRefreshSubject(String token) {
        Claims claims = getClaims(token);
        if (claims.getExpiration() == null || claims.getSubject() == null || claims.getSubject().isBlank()
                || (claims.containsKey(TYPE) && !REFRESH.equals(claims.get(TYPE)))) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }
        return claims.getSubject();
    }

    public String extractAdminBearerSubject(String token) {
        return requireBearerSubject(getClaims(token), false);
    }

    public record StudentBearer(String subject, Long appleAuthenticatedAt) {}

    public StudentBearer extractStudentBearer(String token) {
        Claims claims = getClaims(token);
        return new StudentBearer(requireBearerSubject(claims, true), claims.get(APPLE_AUTH_TIME, Long.class));
    }

    public String extractStudentBearerSubject(String token) {
        return extractStudentBearer(token).subject();
    }

    private String requireBearerSubject(Claims claims, boolean allowAnonymousStudent) {
        // 서명과 만료 시점은 parseClaimsJws에서 검사한다. 기존 만료형 토큰은 용도를 구별할 수 없다.
        boolean access = ACCESS.equals(claims.get(TYPE)) && claims.getExpiration() != null;
        boolean anonymous = allowAnonymousStudent && !claims.containsKey(TYPE)
                && !claims.containsKey(Claims.EXPIRATION);
        String subject = claims.getSubject();
        if ((!access && !anonymous) || subject == null || subject.isBlank()) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }
        return subject;
    }

    // 토큰에서 사용자 이름 추출
    public String extractUsername(String token) {
        return getClaims(token).getSubject();
    }

    // 토큰 만료 확인
    public boolean isTokenExpired(String token) {
        return getClaims(token).getExpiration().before(new Date());
    }

    // 토큰 유효성 확인
    public boolean validateToken(String token, String username) {
        return (username.equals(extractUsername(token)) && !isTokenExpired(token));
    }

    // 만료 여부와 무관하게 서명이 유효하면 subject를 반환 (만료가 설정된 경우에만 만료 검사)
    public String extractSubjectIfValid(String token) {
        Claims claims = getClaims(token);
        Date expiration = claims.getExpiration();
        if (expiration != null && expiration.before(new Date())) {
            throw new RestApiException(ErrorCode.TOKEN_EXPIRED);
        }
        return claims.getSubject();
    }

    // JJWT 0.11은 null인 키를 Claims에서 지우므로 익명 토큰과 구별하려면 변환 전에 거부해야 한다.
    private static Map<String, ?> readTokenJson(byte[] bytes) {
        Map<String, ?> values = JSON.deserialize(bytes);
        if ((values.containsKey(TYPE) && values.get(TYPE) == null)
                || (values.containsKey(Claims.EXPIRATION) && values.get(Claims.EXPIRATION) == null)) {
            throw new MalformedJwtException("Invalid token claims");
        }
        return values;
    }

    private Claims getClaims(String token) {
        try {
            return Jwts.parserBuilder()
                    .deserializeJsonWith(JwtProvider::readTokenJson)
                    .setSigningKey(jwtProperties.secretKey())
                    .build()
                    .parseClaimsJws(token)
                    .getBody();
        } catch (JwtException | IllegalArgumentException e) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }
    }

    private Key getSigningKey() {
        return Keys.hmacShaKeyFor(jwtProperties.secretKey().getBytes());
    }
}

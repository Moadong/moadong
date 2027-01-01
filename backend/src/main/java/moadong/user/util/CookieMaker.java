package moadong.user.util;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import moadong.global.config.properties.JwtProperties;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class CookieMaker {

    public static final String REFRESH_TOKEN_COOKIE_NAME = "refreshToken";
    private static final String DEVELOPMENT_API_HOST = "zepelown.store";
    private static final String REFRESH_TOKEN_COOKIE_DOMAIN = ".moadong.com";

    private final JwtProperties jwtProperties;
    private final HttpServletRequest request;

    public ResponseCookie makeRefreshTokenCookie(String refreshToken) {
        return sharedCookie(refreshToken, lifetimeSeconds());
    }

    public ResponseCookie makeExpiredRefreshTokenCookie() {
        return sharedCookie("", 0);
    }

    public ResponseCookie makeStudentRefreshTokenCookie(String refreshToken) {
        return studentCookie(refreshToken, lifetimeSeconds());
    }

    public ResponseCookie makeExpiredStudentRefreshTokenCookie() {
        return studentCookie("", 0);
    }

    private ResponseCookie studentCookie(String value, long maxAge) {
        // 프록시가 내부 호스트를 전달해도 운영 쿠키 범위가 바뀌지 않도록 개발 API만 예외로 둔다.
        if (DEVELOPMENT_API_HOST.equalsIgnoreCase(request.getServerName())) {
            return cookie(value, maxAge).path("/auth/student/oauth").build();
        }
        return sharedCookie(value, maxAge);
    }

    private ResponseCookie sharedCookie(String value, long maxAge) {
        return cookie(value, maxAge).path("/").domain(REFRESH_TOKEN_COOKIE_DOMAIN).build();
    }

    private ResponseCookie.ResponseCookieBuilder cookie(String value, long maxAge) {
        return ResponseCookie.from(REFRESH_TOKEN_COOKIE_NAME, value)
                .httpOnly(true)
                .maxAge(maxAge)
                .secure(true)
                .sameSite("None");
    }

    private long lifetimeSeconds() {
        return jwtProperties.refreshToken().expiration().hour() * 60 * 60;
    }
}

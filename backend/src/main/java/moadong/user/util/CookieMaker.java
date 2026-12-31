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
        if ("api.moadong.com".equalsIgnoreCase(request.getServerName())) {
            return sharedCookie(value, maxAge);
        }
        // 개발 API는 moadong.com 외부에 있어 해당 호스트의 학생 인증 경로에만 쿠키를 발급한다.
        return cookie(value, maxAge).path("/auth/student/oauth").build();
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

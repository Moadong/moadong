package moadong.user.service;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import jakarta.servlet.http.HttpServletResponse;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Base64;
import java.util.Date;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider;
import moadong.user.config.AppleLoginProperties;
import moadong.user.config.GoogleLoginProperties;
import moadong.user.config.KakaoLoginProperties;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.payload.response.RefreshResponse;
import moadong.user.payload.response.StudentLoginResponse;
import moadong.user.payload.response.StudentAppSession;
import org.springframework.transaction.annotation.Transactional;
import moadong.user.repository.StudentUserRepository;
import moadong.user.util.CookieMaker;
import moadong.user.util.NicknameGenerator;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

@Slf4j
@Service
@RequiredArgsConstructor
public class StudentOAuthService {

    private final RestTemplate restTemplate;
    private final StudentUserRepository studentUserRepository;
    private final JwtProvider jwtProvider;
    private final CookieMaker cookieMaker;
    private final KakaoLoginProperties kakaoLoginProperties;
    private final GoogleLoginProperties googleLoginProperties;
    private final AppleLoginProperties appleLoginProperties;
    private final AppleIdTokenVerifier appleIdTokenVerifier;

    private static final String KAKAO_TOKEN_URL = "https://kauth.kakao.com/oauth/token";
    private static final String KAKAO_USERINFO_URL = "https://kapi.kakao.com/v2/user/me";
    private static final String GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
    private static final String APPLE_TOKEN_URL = "https://appleid.apple.com/auth/token";

    public StudentLoginResponse loginWithKakao(String code, String redirectUri, HttpServletResponse response) {
        StudentAppSession session = loginWithKakao(code, redirectUri);
        setRefreshCookie(response, session.refreshToken());
        return new StudentLoginResponse(session.accessToken(), session.isNewUser());
    }

    StudentAppSession loginWithKakao(String code, String redirectUri) {
        String kakaoAccessToken = exchangeKakaoToken(code, redirectUri);
        Map<String, Object> userInfo = fetchKakaoUserInfo(kakaoAccessToken);

        String socialId = String.valueOf(userInfo.get("id"));

        boolean[] isNew = {false};
        StudentUser student = studentUserRepository
                .findByProviderAndSocialId(SocialProvider.KAKAO, socialId)
                .orElseGet(() -> {
                    isNew[0] = true;
                    return buildStudentUser(SocialProvider.KAKAO, socialId);
                });

        return issueTokens(student, isNew[0]);
    }

    public StudentLoginResponse loginWithGoogle(String code, String redirectUri, HttpServletResponse response) {
        StudentAppSession session = loginWithGoogle(code, redirectUri);
        setRefreshCookie(response, session.refreshToken());
        return new StudentLoginResponse(session.accessToken(), session.isNewUser());
    }

    StudentAppSession loginWithGoogle(String code, String redirectUri) {
        String googleAccessToken = exchangeGoogleToken(code, redirectUri);
        Map<String, Object> userInfo = fetchGoogleUserInfo(googleAccessToken);

        String socialId = asString(userInfo.get("id"));

        boolean[] isNew = {false};
        StudentUser student = studentUserRepository
                .findByProviderAndSocialId(SocialProvider.GOOGLE, socialId)
                .orElseGet(() -> {
                    isNew[0] = true;
                    return buildStudentUser(SocialProvider.GOOGLE, socialId);
                });

        return issueTokens(student, isNew[0]);
    }

    public StudentLoginResponse loginWithApple(String code, String redirectUri, HttpServletResponse response) {
        StudentAppSession session = loginWithApple(code, redirectUri);
        setRefreshCookie(response, session.refreshToken());
        return new StudentLoginResponse(session.accessToken(), session.isNewUser());
    }

    StudentAppSession loginWithApple(String code, String redirectUri) {
        String clientSecret = buildAppleClientSecret();
        String socialId = exchangeAppleTokenAndGetSub(code, redirectUri, clientSecret);

        boolean[] isNew = {false};
        StudentUser student = studentUserRepository
                .findByProviderAndSocialId(SocialProvider.APPLE, socialId)
                .orElseGet(() -> {
                    isNew[0] = true;
                    return buildStudentUser(SocialProvider.APPLE, socialId);
                });

        return issueTokens(student, isNew[0]);
    }

    private String buildAppleClientSecret() {
        try {
            String rawKey = appleLoginProperties.privateKey()
                    .replace("-----BEGIN PRIVATE KEY-----", "")
                    .replace("-----END PRIVATE KEY-----", "")
                    .replaceAll("\\s", "");
            byte[] keyBytes = Base64.getDecoder().decode(rawKey);
            KeyFactory keyFactory = KeyFactory.getInstance("EC");
            PrivateKey privateKey = keyFactory.generatePrivate(new PKCS8EncodedKeySpec(keyBytes));

            return Jwts.builder()
                    .setHeaderParam("kid", appleLoginProperties.keyId())
                    .setIssuer(appleLoginProperties.teamId())
                    .setIssuedAt(new Date())
                    .setExpiration(new Date(System.currentTimeMillis() + 300_000L))
                    .setAudience("https://appleid.apple.com")
                    .setSubject(appleLoginProperties.clientId())
                    .signWith(privateKey, SignatureAlgorithm.ES256)
                    .compact();
        } catch (Exception e) {
            log.error("Apple client_secret 생성 실패", e);
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
        }
    }

    private String exchangeAppleTokenAndGetSub(String code, String redirectUri, String clientSecret) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("grant_type", "authorization_code");
        body.add("client_id", appleLoginProperties.clientId());
        body.add("client_secret", clientSecret);
        body.add("redirect_uri", redirectUri);
        body.add("code", code);

        ResponseEntity<Map<String, Object>> res;
        try {
            res = restTemplate.exchange(APPLE_TOKEN_URL, HttpMethod.POST,
                    new HttpEntity<>(body, headers), new ParameterizedTypeReference<>() {});
        } catch (HttpStatusCodeException e) {
            log.warn("Apple 토큰 교환 실패. status={}", e.getStatusCode());
            throw new RestApiException(e.getStatusCode().is4xxClientError()
                    ? ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED : ErrorCode.SOCIAL_OAUTH_FAILED);
        } catch (RestClientException e) {
            log.warn("Apple 토큰 요청 실패. type={}", e.getClass().getSimpleName());
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
        }

        String idToken = asString(res.getBody() == null ? null : res.getBody().get("id_token"));
        if (!StringUtils.hasText(idToken)) {
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
        }
        return appleIdTokenVerifier.verifyAndGetSubject(idToken);
    }

    private String exchangeGoogleToken(String code, String redirectUri) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("grant_type", "authorization_code");
        body.add("client_id", googleLoginProperties.clientId());
        body.add("client_secret", googleLoginProperties.clientSecret());
        body.add("redirect_uri", redirectUri);
        body.add("code", code);

        try {
            ResponseEntity<Map<String, Object>> res = restTemplate.exchange(
                    GOOGLE_TOKEN_URL, HttpMethod.POST,
                    new HttpEntity<>(body, headers),
                    new ParameterizedTypeReference<>() {});
            String accessToken = asString(res.getBody() != null ? res.getBody().get("access_token") : null);
            if (!StringUtils.hasText(accessToken)) {
                throw new RestApiException(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
            }
            return accessToken;
        } catch (HttpStatusCodeException e) {
            log.warn("구글 토큰 교환 실패. status={}, body={}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
        }
    }

    private Map<String, Object> fetchGoogleUserInfo(String accessToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(accessToken);

        try {
            ResponseEntity<Map<String, Object>> res = restTemplate.exchange(
                    GOOGLE_USERINFO_URL, HttpMethod.GET,
                    new HttpEntity<>(headers),
                    new ParameterizedTypeReference<>() {});
            if (res.getBody() == null) {
                throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
            }
            return res.getBody();
        } catch (HttpStatusCodeException e) {
            log.warn("구글 사용자 정보 조회 실패. status={}", e.getStatusCode());
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
        }
    }

    private String exchangeKakaoToken(String code, String redirectUri) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("grant_type", "authorization_code");
        body.add("client_id", kakaoLoginProperties.clientId());
        body.add("client_secret", kakaoLoginProperties.clientSecret());
        body.add("redirect_uri", redirectUri);
        body.add("code", code);

        try {
            ResponseEntity<Map<String, Object>> res = restTemplate.exchange(
                    KAKAO_TOKEN_URL, HttpMethod.POST,
                    new HttpEntity<>(body, headers),
                    new ParameterizedTypeReference<>() {});
            String accessToken = asString(res.getBody() != null ? res.getBody().get("access_token") : null);
            if (!StringUtils.hasText(accessToken)) {
                throw new RestApiException(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
            }
            return accessToken;
        } catch (HttpStatusCodeException e) {
            log.warn("카카오 토큰 교환 실패. status={}, body={}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
        }
    }

    private Map<String, Object> fetchKakaoUserInfo(String accessToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(accessToken);

        try {
            ResponseEntity<Map<String, Object>> res = restTemplate.exchange(
                    KAKAO_USERINFO_URL, HttpMethod.GET,
                    new HttpEntity<>(headers),
                    new ParameterizedTypeReference<>() {});
            if (res.getBody() == null) {
                throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
            }
            return res.getBody();
        } catch (HttpStatusCodeException e) {
            log.warn("카카오 사용자 정보 조회 실패. status={}", e.getStatusCode());
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_FAILED);
        }
    }

    private StudentUser buildStudentUser(SocialProvider provider, String socialId) {
        return StudentUser.builder()
                .provider(provider)
                .socialId(socialId)
                .nickname(NicknameGenerator.generate())
                .build();
    }

    @Transactional
    public void logout(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }
        StudentUser student = studentUserRepository.findByRefreshTokens_Token(refreshToken)
                .orElseThrow(() -> new RestApiException(ErrorCode.STUDENT_USER_NOT_FOUND));
        student.removeRefreshToken(refreshToken);
        studentUserRepository.save(student);
    }

    @Transactional
    public RefreshResponse refreshAccessToken(String refreshToken, HttpServletResponse response) {
        StudentAppSession session = refreshSession(refreshToken);
        setRefreshCookie(response, session.refreshToken());
        return new RefreshResponse(session.accessToken());
    }

    private void setRefreshCookie(HttpServletResponse response, String token) {
        ResponseCookie cookie = cookieMaker.makeStudentRefreshTokenCookie(token);
        response.addHeader("Set-Cookie", cookie.toString());
    }

    @Transactional
    public StudentAppSession refreshSession(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }

        jwtProvider.extractSubjectIfValid(refreshToken);

        StudentUser student = studentUserRepository.findByRefreshTokens_Token(refreshToken)
                .orElseThrow(() -> new RestApiException(ErrorCode.TOKEN_INVALID));

        String newAccessToken = jwtProvider.generateAccessToken(student.getId());
        RefreshToken newRefreshToken = jwtProvider.generateRefreshToken(student.getId());

        student.replaceRefreshToken(refreshToken, newRefreshToken);
        studentUserRepository.save(student);

        return new StudentAppSession(newAccessToken, newRefreshToken.getToken(), false);
    }

    private StudentAppSession issueTokens(StudentUser student, boolean isNewUser) {
        if (student.getId() == null) {
            student = studentUserRepository.save(student);
        }

        String accessToken = jwtProvider.generateAccessToken(student.getId());
        RefreshToken refreshToken = jwtProvider.generateRefreshToken(student.getId());

        student.addRefreshToken(refreshToken);
        studentUserRepository.save(student);

        return new StudentAppSession(accessToken, refreshToken.getToken(), isNewUser);
    }

    private String asString(Object value) {
        if (value instanceof String s && StringUtils.hasText(s)) {
            return s;
        }
        return null;
    }
}

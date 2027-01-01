package moadong.user.service;

import java.time.Duration;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.entity.enums.UserStatus;
import moadong.user.payload.response.StudentAccountResponse;
import moadong.user.payload.response.StudentWithdrawalVerificationResponse;
import moadong.user.repository.StudentUserRepository;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class StudentWithdrawalService {
    private static final String PREFIX = "student:withdrawal:";
    private final StudentUserRepository studentUserRepository;
    private final StudentAppLoginService studentAppLoginService;
    private final StudentOAuthService studentOAuthService;
    private final StudentAccountDeletionService studentAccountDeletionService;
    private final StringRedisTemplate redisTemplate;

    public StudentAccountResponse account(String id) {
        var student = requireAccount(id);
        return new StudentAccountResponse(student.getProvider().name().toLowerCase(Locale.ROOT), student.getNickname());
    }

    public void withdrawApp(String id, String ticket, String verifier) {
        var student = requireAccount(id);
        StudentAppLoginService.OAuthCode data;
        try {
            data = studentAppLoginService.consumeTicket(ticket, verifier);
        } catch (RestApiException e) {
            // 앱은 401을 세션 만료로 간주한다. 재인증 티켓 만료는 로그인에 영향을 주지 않는다.
            if (e.getErrorCode() != ErrorCode.TOKEN_INVALID) throw e;
            throw new RestApiException(ErrorCode.SOCIAL_OAUTH_TOKEN_FAILED);
        }
        if (!student.getProvider().name().equalsIgnoreCase(data.provider())) {
            throw new RestApiException(ErrorCode.STUDENT_ACCOUNT_MISMATCH);
        }
        var identity = studentOAuthService.identify(student.getProvider(), data.code(), data.redirectUri());
        if (!student.getSocialId().equals(identity.socialId())) {
            throw new RestApiException(ErrorCode.STUDENT_ACCOUNT_MISMATCH);
        }
        delete(student, identity.appleAccessToken());
    }

    public StudentWithdrawalVerificationResponse verifyWeb(String providerName, String code, String redirectUri) {
        var provider = SocialProvider.valueOf(providerName.toUpperCase(Locale.ROOT));
        var identity = studentOAuthService.identify(provider, code, redirectUri);
        var student = studentUserRepository.findByProviderAndSocialId(provider, identity.socialId())
                .filter(account -> account.getStatus() == UserStatus.ACTIVE)
                .orElseThrow(() -> new RestApiException(ErrorCode.STUDENT_USER_NOT_FOUND));
        String proof = UUID.randomUUID().toString();
        // 웹에서는 닉네임을 보고 최종 확인할 때까지 서버에만 짧게 보관한다.
        String token = identity.appleAccessToken();
        redisTemplate.opsForValue().set(PREFIX + proof, student.getId() + "\n" + (token == null ? "" : token),
                Duration.ofMinutes(3));
        return new StudentWithdrawalVerificationResponse(proof, student.getNickname(), student.getId());
    }

    public boolean withdrawWeb(String proof, String cookie) {
        String value = redisTemplate.opsForValue().getAndDelete(PREFIX + proof);
        if (value == null) throw new RestApiException(ErrorCode.TOKEN_INVALID);
        String[] data = value.split("\n", 2);
        var student = requireAccount(data[0]);
        // 관리자나 다른 탭에서 로그인한 학생의 쿠키를 지우지 않는다.
        boolean clearCookie = StringUtils.hasText(cookie) && student.getRefreshTokens().stream()
                .anyMatch(token -> cookie.equals(token.getToken()));
        delete(student, data[1]);
        return clearCookie;
    }

    private StudentUser requireAccount(String id) {
        return studentUserRepository.findById(id)
                .filter(user -> user.getStatus() == UserStatus.ACTIVE && user.getProvider() != null
                        && StringUtils.hasText(user.getSocialId()))
                .orElseThrow(() -> new RestApiException(ErrorCode.STUDENT_USER_NOT_FOUND));
    }

    private void delete(StudentUser student, String appleAccessToken) {
        if (student.getProvider() == SocialProvider.APPLE) studentOAuthService.revokeApple(appleAccessToken);
        studentAccountDeletionService.delete(student.getId());
    }
}

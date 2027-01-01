package moadong.user.service;

import lombok.RequiredArgsConstructor;
import moadong.fcm.service.StudentFcmTokenService;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.entity.enums.UserStatus;
import moadong.user.repository.StudentUserRepository;
import org.springframework.retry.annotation.Retryable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AppleNotificationService {
    private final StudentUserRepository studentUserRepository;
    private final StudentFcmTokenService studentFcmTokenService;

    @Retryable(interceptor = "mongoWriteConflictRetry")
    @Transactional
    public void handle(AppleNotificationVerifier.Event event) {
        // 이메일 릴레이 주소를 사용하지 않는다. 새 이벤트도 계정 상태를 바꾸지 않는다.
        if (!"consent-revoked".equals(event.type()) && !"account-deleted".equals(event.type())) return;

        var student = studentUserRepository.findByProviderAndSocialId(SocialProvider.APPLE, event.subject()).orElse(null);
        if (student == null || student.getStatus() != UserStatus.ACTIVE) return;

        // 같은 시각 이하의 재전송은 이미 처리했다. 새로 가입한 계정에는 이전 알림을 적용하지 않는다.
        if (student.getAppleRevokedAt() != null && event.timeMillis() <= student.getAppleRevokedAt()) return;
        if (student.getCreatedAt() != null && event.timeMillis() / 1000 < student.getCreatedAt().getTime() / 1000
                && student.getAppleAuthenticatedAt() == null) return;

        student.revokeAppleSessions(event.timeMillis());
        studentUserRepository.save(student);
        studentFcmTokenService.disconnectRevokedAppleDevice(student.getId(), event.timeMillis());
    }
}

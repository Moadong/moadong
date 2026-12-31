package moadong.fcm.service;

import jakarta.transaction.Transactional;
import lombok.AllArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.fcm.entity.FcmToken;
import moadong.fcm.repository.FcmTokenRepository;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import org.springframework.dao.DataAccessException;
import org.springframework.retry.annotation.Backoff;
import org.springframework.retry.annotation.Retryable;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.Set;
import moadong.user.repository.StudentUserRepository;

@Slf4j
@Service
@Retryable(
        retryFor = DataAccessException.class,
        maxAttempts = 2,
        backoff = @Backoff(delay = 100)
)
@AllArgsConstructor
public class FcmTxService {

    private final FcmTokenRepository fcmTokenRepository;
    private final StudentFcmTokenRepository studentFcmTokenRepository;
    private final StudentUserRepository studentUserRepository;

    @Transactional
    public void deleteUnregisteredFcmToken(String token) {
        fcmTokenRepository.findFcmTokenByToken(token).ifPresent(t -> {
            fcmTokenRepository.delete(t);
            log.info("Deleted unregistered FCM token {}", mask(token));
        });
    }

    @Transactional
    public void updateFcmToken(String token, Set<String> newClubIds) {
        FcmToken fcmToken = fcmTokenRepository.findFcmTokenByToken(token).orElseThrow(() -> new RestApiException(ErrorCode.FCMTOKEN_NOT_FOUND));
        fcmToken.updateClubIds(newClubIds.stream().toList());

        fcmTokenRepository.save(fcmToken);
    }

    @Transactional
    public void deleteUnregisteredStudentFcmToken(String token) {
        studentFcmTokenRepository.findByToken(token).ifPresent(t -> {
            studentUserRepository.findByStudentId(t.getStudentId())
                    .filter(binding -> token.equals(binding.getCurrentFcmToken()))
                    .ifPresent(binding -> {
                        binding.disconnectDevice(t.getClubIds());
                        studentUserRepository.save(binding);
                    });
            studentFcmTokenRepository.delete(t);
            log.info("Deleted unregistered student FCM token {}", mask(token));
        });
    }

    private String mask(String token) {
        if (!StringUtils.hasText(token) || token.length() <= 10) {
            return "***";
        }
        return token.substring(0, 6) + "..." + token.substring(token.length() - 4);
    }
}

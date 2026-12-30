package moadong.fcm.service;

import lombok.RequiredArgsConstructor;
import moadong.fcm.repository.StudentFcmTokenRepository;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class StudentFcmSubscriptionRetryScheduler {

    private final StudentFcmTokenRepository studentFcmTokenRepository;
    private final FcmAsyncService fcmAsyncService;

    // 한 번에 가져오는 수를 제한해, 모두 타임아웃돼도 다음 실행 전에 fcmAsync 큐가 비도록 한다.
    @Scheduled(cron = "30 * * * * *", zone = "Asia/Seoul")
    @SchedulerLock(name = "StudentFcmSubscriptionRetryScheduler", lockAtMostFor = "2m", lockAtLeastFor = "5s")
    public void retryPendingSubscriptions() {
        studentFcmTokenRepository.findTop30BySubscriptionRetryUntilAfterOrderBySubscriptionRetryUntilAsc(Instant.now())
                .forEach(token -> fcmAsyncService.syncStudentSubscriptions(token.getId()));
    }
}

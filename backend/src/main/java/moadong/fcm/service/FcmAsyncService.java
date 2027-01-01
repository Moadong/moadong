package moadong.fcm.service;

import com.google.api.core.ApiFuture;
import com.google.api.core.ApiFutures;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.TopicManagementResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.fcm.util.FcmTopicResolver;
import moadong.global.config.properties.FcmProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import net.javacrumbs.shedlock.core.LockProvider;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class FcmAsyncService {

    private static final String NOT_REGISTERED_REASON = "registration-token-not-registered";
    // 다시 보내도 결과가 같은 거부 사유
    private static final Set<String> REJECTED_REASONS = Set.of("invalid-argument", "too-many-topics");
    static final Duration SUBSCRIPTION_RETRY_WINDOW = Duration.ofHours(1);
    private static final Duration RETRY_INTERVAL = Duration.ofMinutes(1);

    private final FcmTxService fcmTxService;

    private final StudentFcmTokenRepository studentFcmTokenRepository;

    private final FirebaseMessaging firebaseMessaging;

    private final FcmTopicResolver fcmTopicResolver;

    private final FcmProperties fcmProperties;
    private final LockProvider locks;

    /**
     * @deprecated
     * @param token
     * @param newClubIds
     * @param clubsToSubscribe
     * @param clubsToUnsubscribe
     * @return
     */
    @Async("fcmAsync")
    public CompletableFuture<Void> updateSubscriptions(String token, Set<String> newClubIds, Set<String> clubsToSubscribe, Set<String> clubsToUnsubscribe) {
        return updateSubscriptionsInternal(
                token,
                clubsToSubscribe,
                clubsToUnsubscribe,
                () -> fcmTxService.deleteUnregisteredFcmToken(token),
                () -> fcmTxService.updateFcmToken(token, newClubIds)
        );
    }

    /**
     * 반영 대기 중인 동아리를 최신 구독 목록에 맞춰 FCM에 구독·해지한다.
     * 일시적 실패는 대기 상태로 남겨 StudentFcmSubscriptionRetryScheduler가 다시 시도한다.
     */
    @Async("fcmAsync")
    public void syncStudentSubscriptions(String studentFcmTokenId) {
        var initial = studentFcmTokenRepository.findById(studentFcmTokenId).orElse(null);
        if (initial == null || initial.getSubscriptionRetryUntil() == null) return;
        try (var batch = new StudentTopicBatch(locks, initial.getToken())) {
            // 실행 중이면 최신 선택은 반영 대기 상태로 남아 스케줄러가 처리한다.
            if (!batch.acquired()) return;
            var device = studentFcmTokenRepository.findById(studentFcmTokenId).orElse(null);
            if (device == null || !initial.getToken().equals(device.getToken())
                    || device.getSubscriptionRetryUntil() == null) return;
            syncDevice(device, batch.requests());
        }
    }

    private void syncDevice(StudentFcmToken studentFcmToken, List<ApiFuture<TopicManagementResponse>> futures) {
        String studentFcmTokenId = studentFcmToken.getId();
        String token = studentFcmToken.getToken();
        List<String> pendingClubIds = studentFcmToken.getPendingClubIds();
        Instant retryUntil = studentFcmToken.getSubscriptionRetryUntil();
        if (pendingClubIds.isEmpty()) {
            // 겹친 요청이 이미 대기를 비워 기한만 남은 문서가 재시도 대상 수를 차지하지 않게 한다.
            studentFcmTokenRepository.stopSubscriptionRetry(studentFcmToken);
            return;
        }
        if (firebaseMessaging == null) {
            log.warn("FCM feature disabled. Skipping subscription update.");
            studentFcmTokenRepository.stopSubscriptionRetry(studentFcmToken);
            return;
        }

        Set<String> clubsToSubscribe = new HashSet<>(pendingClubIds);
        clubsToSubscribe.retainAll(studentFcmToken.getClubIds());
        Set<String> clubsToUnsubscribe = new HashSet<>(pendingClubIds);
        clubsToUnsubscribe.removeAll(studentFcmToken.getClubIds());

        requestTopicChanges(token, clubsToSubscribe, clubsToUnsubscribe, futures);
        try {
            Set<String> failureReasons = ApiFutures.allAsList(futures)
                    .get(fcmProperties.timeoutSeconds(), TimeUnit.SECONDS).stream()
                    .filter(response -> response.getFailureCount() > 0)
                    .flatMap(response -> response.getErrors().stream())
                    .map(TopicManagementResponse.Error::getReason)
                    .collect(Collectors.toSet());

            if (failureReasons.isEmpty()) {
                if (!studentFcmTokenRepository.completeSubscriptionSync(studentFcmToken)) {
                    requeueIfChanged(studentFcmTokenId, token, pendingClubIds, retryUntil);
                }
            } else if (failureReasons.contains(NOT_REGISTERED_REASON)) {
                fcmTxService.deleteUnregisteredStudentFcmToken(token);
            } else if (REJECTED_REASONS.containsAll(failureReasons)) {
                // 일시적 실패가 섞여 있으면 그 동아리가 반영될 때까지 재시도하고, 거부만 남았을 때 멈춘다.
                log.error("FCM topic sub rejected for {}. reasons={}", mask(token), failureReasons);
                if (!studentFcmTokenRepository.stopSubscriptionRetry(studentFcmToken)) {
                    requeueIfChanged(studentFcmTokenId, token, pendingClubIds, retryUntil);
                }
            } else {
                requeueIfChanged(studentFcmTokenId, token, pendingClubIds, retryUntil);
                logRetryableFailure(token, retryUntil, failureReasons.toString());
            }
        } catch (ExecutionException | TimeoutException e) {
            requeueIfChanged(studentFcmTokenId, token, pendingClubIds, retryUntil);
            logRetryableFailure(token, retryUntil, e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            requeueIfChanged(studentFcmTokenId, token, pendingClubIds, retryUntil);
            Thread.currentThread().interrupt();
        }
    }

    private void requeueIfChanged(String studentFcmTokenId, String token, List<String> clubIds, Instant readRetryUntil) {
        studentFcmTokenRepository.requeueIfChanged(
                studentFcmTokenId, token, clubIds, readRetryUntil, Instant.now().plus(SUBSCRIPTION_RETRY_WINDOW));
    }

    private void logRetryableFailure(String token, Instant retryUntil, String cause) {
        if (Instant.now().plus(RETRY_INTERVAL).isBefore(retryUntil)) {
            log.warn("FCM topic sub failed for {}. Will retry. cause={}", mask(token), cause);
            return;
        }
        log.error("FCM topic sub failed for {}. Retry window ended. cause={}", mask(token), cause);
    }

    private CompletableFuture<Void> updateSubscriptionsInternal(
            String token,
            Set<String> clubsToSubscribe,
            Set<String> clubsToUnsubscribe,
            Runnable notRegisteredTokenHandler,
            Runnable tokenUpdater
    ) {
        if (firebaseMessaging == null) {
            log.warn("FCM feature disabled. Skipping subscription update.");
            return CompletableFuture.completedFuture(null);
        }

        List<ApiFuture<TopicManagementResponse>> futures = new ArrayList<>();
        requestTopicChanges(token, clubsToSubscribe, clubsToUnsubscribe, futures);

        try {
            if (futures.isEmpty()) return CompletableFuture.completedFuture(null);

            List<TopicManagementResponse> responses = ApiFutures.allAsList(futures).get(fcmProperties.timeoutSeconds(), TimeUnit.SECONDS);

            for (TopicManagementResponse response : responses) {
                if (response.getFailureCount() > 0) {
                    boolean notRegistered = response.getErrors().stream()
                            .anyMatch(e -> NOT_REGISTERED_REASON.equals(e.getReason()));

                    if (notRegistered) {
                        notRegisteredTokenHandler.run();
                        return CompletableFuture.completedFuture(null);
                    }

                    log.error("FCM topic sub failed for {}. errors={}", mask(token), response.getErrors());
                    throw new RestApiException(ErrorCode.FCMTOKEN_SUBSCRIBE_ERROR);
                }
            }

            tokenUpdater.run();

        } catch (ExecutionException | TimeoutException e) {
            log.error("error: {}", e.getMessage());
            throw new RuntimeException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(e);
        }

        return CompletableFuture.completedFuture(null);
    }

    private void requestTopicChanges(String token, Set<String> clubsToSubscribe, Set<String> clubsToUnsubscribe,
                                     List<ApiFuture<TopicManagementResponse>> futures) {

        // 새로운 동아리 구독
        if (!clubsToSubscribe.isEmpty()) {
            for (String clubId : clubsToSubscribe) {
                String topic = fcmTopicResolver.resolveTopic(clubId);
                futures.add(firebaseMessaging.subscribeToTopicAsync(Collections.singletonList(token), topic));
            }
        }

        // 더 이상 구독하지 않는 동아리 구독 해제
        if (!clubsToUnsubscribe.isEmpty()) {
            for (String clubId : clubsToUnsubscribe) {
                String topic = fcmTopicResolver.resolveTopic(clubId);
                futures.add(firebaseMessaging.unsubscribeFromTopicAsync(Collections.singletonList(token), topic));
            }
        }

    }

    private String mask(String token) {
        if (!StringUtils.hasText(token) || token.length() <= 10) {
            return "***";
        }
        return token.substring(0, 6) + "..." + token.substring(token.length() - 4);
    }
}

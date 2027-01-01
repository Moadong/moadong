package moadong.fcm.service;

import com.google.api.core.ApiFuture;
import com.google.api.core.ApiFutures;
import com.google.firebase.messaging.TopicManagementResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import net.javacrumbs.shedlock.core.LockConfiguration;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.core.SimpleLock;

/** 여러 서버에서 같은 기기의 구독 반영과 최종 해지가 서로 앞지르지 않게 한다. */
final class StudentTopicBatch implements AutoCloseable {
    private static final Duration LEASE = Duration.ofMinutes(10);
    private final SimpleLock lock;
    private final Instant expiresAt;
    private final List<ApiFuture<TopicManagementResponse>> requests = new ArrayList<>();

    StudentTopicBatch(LockProvider provider, String token) {
        // 잠금 이름에 기기 토큰을 남기지 않는다. 서버가 종료돼도 다음 정리가 가능하도록 기한을 둔다.
        String key = "fcm-topic-" + UUID.nameUUIDFromBytes(token.getBytes(StandardCharsets.UTF_8));
        Instant now = Instant.now();
        expiresAt = now.plus(LEASE);
        lock = provider.lock(new LockConfiguration(now, key, LEASE, Duration.ZERO)).orElse(null);
    }

    boolean acquired() {
        return lock != null;
    }

    List<ApiFuture<TopicManagementResponse>> requests() {
        return requests;
    }

    @Override
    public void close() {
        if (lock == null) return;
        // allAsList는 첫 실패에서 끝난다. 응답 대기 시간이 지나도 실행 중인 요청을 취소로 간주하지 않는다.
        ApiFutures.successfulAsList(requests).addListener(() -> {
            if (Instant.now().isBefore(expiresAt)) lock.unlock();
        }, Runnable::run);
    }
}

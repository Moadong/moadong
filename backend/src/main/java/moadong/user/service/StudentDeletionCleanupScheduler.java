package moadong.user.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import com.google.api.core.ApiFutures;
import com.google.firebase.messaging.FirebaseMessaging;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.fcm.entity.FcmToken;
import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.util.FcmTopicResolver;
import moadong.global.config.properties.AwsProperties;
import moadong.global.config.properties.FcmProperties;
import moadong.user.entity.StudentDeletionCleanup;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;

@Slf4j
@Service
@RequiredArgsConstructor
public class StudentDeletionCleanupScheduler {
    private final MongoTemplate mongo;
    private final FirebaseMessaging firebase;
    private final FcmTopicResolver topics;
    private final FcmProperties fcm;
    private final S3Client storage;
    private final AwsProperties aws;

    @Async("fcmAsync")
    @Scheduled(fixedDelay = 30_000)
    public void cleanup() {
        // 여러 서버가 같은 작업을 가져가지 않도록 선점한다. 처리 중 종료돼도 2분 뒤 다시 시도한다.
        for (int i = 0; i < 10; i++) {
            Instant now = Instant.now();
            Instant retryAt = now.plusSeconds(120);
            var due = query(where("nextAttemptAt").lte(now)).with(Sort.by("nextAttemptAt"));
            var job = mongo.findAndModify(due, new Update().set("nextAttemptAt", retryAt), StudentDeletionCleanup.class);
            if (job == null) return;

            var claimed = query(where("_id").is(job.accountId()).and("nextAttemptAt").is(retryAt));
            boolean unsubscribed = unsubscribe(job);
            if (unsubscribed && job.token() != null) {
                mongo.updateFirst(claimed, new Update().unset("token").unset("clubIds"), StudentDeletionCleanup.class);
            }
            if (deleteImages(job.accountId()) && unsubscribed) {
                if (now.isBefore(job.finalSweep())) {
                    mongo.updateFirst(claimed, new Update().set("nextAttemptAt", job.finalSweep()), StudentDeletionCleanup.class);
                } else {
                    mongo.remove(claimed, StudentDeletionCleanup.class);
                }
            } else {
                log.warn("Student withdrawal cleanup incomplete. Will retry.");
            }
        }
    }

    private boolean unsubscribe(StudentDeletionCleanup job) {
        if (job.token() == null) return true;
        // 같은 기기에서 다시 로그인한 사용자가 구독 중인 토픽은 유지한다.
        var token = query(where("token").is(job.token()));
        var clubs = new HashSet<>(job.clubIds());
        mongo.find(token, StudentFcmToken.class).forEach(current -> clubs.removeAll(current.getClubIds()));
        mongo.find(token, FcmToken.class).forEach(current -> clubs.removeAll(current.getClubIds()));
        try {
            var requests = clubs.stream()
                    .map(club -> firebase.unsubscribeFromTopicAsync(List.of(job.token()), topics.resolveTopic(club)))
                    .toList();
            var responses = ApiFutures.allAsList(requests).get(fcm.timeoutSeconds(), TimeUnit.SECONDS);
            return responses.stream().allMatch(response -> response.getFailureCount() == 0
                    || response.getErrors().stream().anyMatch(error ->
                            "registration-token-not-registered".equals(error.getReason())));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        } catch (ExecutionException | TimeoutException | RuntimeException e) {
            return false;
        }
    }

    private boolean deleteImages(String accountId) {
        try {
            for (String root : List.of("student-profiles/", "feedback/")) {
                String prefix = root + accountId + "/";
                String continuation = null;
                do {
                    var page = storage.listObjectsV2(ListObjectsV2Request.builder().bucket(aws.s3().bucket())
                            .prefix(prefix).continuationToken(continuation).build());
                    for (var object : page.contents()) {
                        String key = object.key();
                        if (key.startsWith(prefix) && !key.substring(prefix.length()).contains("/")) {
                            storage.deleteObject(DeleteObjectRequest.builder().bucket(aws.s3().bucket()).key(key).build());
                        }
                    }
                    continuation = page.nextContinuationToken();
                } while (continuation != null);
            }
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }
}

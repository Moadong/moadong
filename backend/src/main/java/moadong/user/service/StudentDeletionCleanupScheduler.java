package moadong.user.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.fcm.service.StudentTopicCleanup;
import moadong.global.config.properties.AwsProperties;
import moadong.user.entity.StudentDeletionCleanup;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;

@Slf4j
@Service
@RequiredArgsConstructor
public class StudentDeletionCleanupScheduler {
    private final MongoTemplate mongoTemplate;
    private final StudentTopicCleanup studentTopicCleanup;
    private final S3Client s3Client;
    private final AwsProperties awsProperties;

    @Scheduled(fixedDelay = 30_000, scheduler = "studentDeletionScheduler")
    public void cleanup() {
        // 여러 서버가 같은 작업을 가져가지 않도록 선점한다. 처리 중 종료돼도 2분 뒤 다시 시도한다.
        for (int i = 0; i < 10; i++) {
            if (!processNext(null)) return;
        }
    }

    @Async("fcmAsync")
    @TransactionalEventListener
    public void cleanupDetachedDevice(StudentDeletionCleanup task) {
        processNext(task.accountId());
    }

    private boolean processNext(String id) {
        Instant now = Instant.now();
        Instant retryAt = now.plusSeconds(120);
        var due = query(where("nextAttemptAt").lte(now)).with(Sort.by("nextAttemptAt"));
        if (id != null) due.addCriteria(where("_id").is(id));
        var job = mongoTemplate.findAndModify(due,
                new Update().set("nextAttemptAt", retryAt), StudentDeletionCleanup.class);
        if (job == null) return false;

        var claimed = query(where("_id").is(job.accountId()).and("nextAttemptAt").is(retryAt));
        boolean unsubscribed = studentTopicCleanup.unsubscribe(job);
        if (job.topicsOnly()) {
            if (unsubscribed) mongoTemplate.remove(claimed, StudentDeletionCleanup.class);
            return true;
        }
        if (unsubscribed && job.token() != null) {
            mongoTemplate.updateFirst(claimed,
                    new Update().unset("token").unset("clubIds"), StudentDeletionCleanup.class);
        }
        if (deleteImages(job.accountId()) && unsubscribed) {
            if (now.isBefore(job.finalSweep())) {
                mongoTemplate.updateFirst(claimed,
                        new Update().set("nextAttemptAt", job.finalSweep()), StudentDeletionCleanup.class);
            } else {
                mongoTemplate.remove(claimed, StudentDeletionCleanup.class);
            }
        } else {
            log.warn("Student withdrawal cleanup incomplete. Will retry.");
        }
        return true;
    }

    private boolean deleteImages(String accountId) {
        try {
            for (String root : List.of("student-profiles/", "feedback/")) {
                String prefix = root + accountId + "/";
                String continuation = null;
                do {
                    var page = s3Client.listObjectsV2(ListObjectsV2Request.builder().bucket(awsProperties.s3().bucket())
                            .prefix(prefix).continuationToken(continuation).build());
                    for (var object : page.contents()) {
                        String key = object.key();
                        if (key.startsWith(prefix) && !key.substring(prefix.length()).contains("/")) {
                            s3Client.deleteObject(DeleteObjectRequest.builder().bucket(awsProperties.s3().bucket()).key(key).build());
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

package moadong.fcm.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import com.google.api.core.ApiFutures;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import lombok.RequiredArgsConstructor;
import moadong.fcm.entity.FcmToken;
import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.util.FcmTopicResolver;
import moadong.global.config.properties.FcmProperties;
import moadong.user.entity.StudentDeletionCleanup;
import net.javacrumbs.shedlock.core.LockProvider;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class StudentTopicCleanup {
    private final MongoTemplate mongoTemplate;
    private final FirebaseMessaging firebaseMessaging;
    private final FcmTopicResolver fcmTopicResolver;
    private final FcmProperties fcmProperties;

    private final LockProvider locks;

    public boolean unsubscribe(StudentDeletionCleanup job) {
        if (job.token() == null) return true;
        try (var batch = new StudentTopicBatch(locks, job.token())) {
            if (!batch.acquired()) return false;
            // 잠금을 얻은 뒤 읽어야 이전 작업이 끝나기 전에 새 소유자의 선택을 해지하지 않는다.
            var token = query(where("token").is(job.token()));
            var clubs = new HashSet<>(job.clubIds());
            mongoTemplate.find(token, StudentFcmToken.class).forEach(current -> clubs.removeAll(current.getClubIds()));
            mongoTemplate.find(token, FcmToken.class).forEach(current -> clubs.removeAll(current.getClubIds()));
            var requests = batch.requests();
            for (String club : clubs) {
                requests.add(firebaseMessaging.unsubscribeFromTopicAsync(
                        List.of(job.token()), fcmTopicResolver.resolveTopic(club)));
            }
            var responses = ApiFutures.allAsList(requests).get(fcmProperties.timeoutSeconds(), TimeUnit.SECONDS);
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
}

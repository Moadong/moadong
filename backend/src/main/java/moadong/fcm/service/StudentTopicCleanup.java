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
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class StudentTopicCleanup {
    private final MongoTemplate mongoTemplate;
    private final FirebaseMessaging firebaseMessaging;
    private final FcmTopicResolver fcmTopicResolver;
    private final FcmProperties fcmProperties;

    public boolean unsubscribe(StudentDeletionCleanup job) {
        if (job.token() == null) return true;
        // 같은 기기에서 다시 로그인한 사용자가 구독 중인 토픽은 유지한다.
        var token = query(where("token").is(job.token()));
        var clubs = new HashSet<>(job.clubIds());
        mongoTemplate.find(token, StudentFcmToken.class).forEach(current -> clubs.removeAll(current.getClubIds()));
        mongoTemplate.find(token, FcmToken.class).forEach(current -> clubs.removeAll(current.getClubIds()));
        try {
            var requests = clubs.stream()
                    .map(club -> firebaseMessaging.unsubscribeFromTopicAsync(List.of(job.token()), fcmTopicResolver.resolveTopic(club)))
                    .toList();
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

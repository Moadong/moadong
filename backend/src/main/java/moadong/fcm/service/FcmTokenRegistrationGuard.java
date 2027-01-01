package moadong.fcm.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;
import moadong.fcm.entity.FcmToken;
import moadong.fcm.entity.StudentFcmToken;
import org.springframework.context.ApplicationEventPublisher;
import lombok.RequiredArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentDeletionCleanup;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class FcmTokenRegistrationGuard {
    private final MongoTemplate mongoTemplate;
    private final StudentTopicCleanup studentTopicCleanup;

    private final ApplicationEventPublisher events;

    public Set<String> takeLegacyClubs(String token) {
        var clubs = new LinkedHashSet<String>();
        mongoTemplate.findAllAndRemove(query(where("token").is(token)), FcmToken.class)
                .forEach(old -> clubs.addAll(old.getClubIds()));
        return clubs;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void enqueueDisconnect(StudentFcmToken device) {
        var clubs = takeLegacyClubs(device.getToken());
        clubs.addAll(device.getClubIds());
        clubs.addAll(device.getPendingClubIds());
        if (!clubs.isEmpty()) {
            // 기기 삭제와 함께 커밋하고, 즉시 실행이 실패해도 스케줄러가 같은 작업을 재시도한다.
            events.publishEvent(mongoTemplate.insert(StudentDeletionCleanup.topicsOnly(device.getToken(), clubs)));
        }
    }

    // 기기 삭제와 동시에 생긴 정리 작업이 해지를 마칠 때까지 같은 토큰에 다시 구독하지 않는다.
    // 학생 로그인 앱은 충돌 응답을 받으면 새 토큰으로 등록한다.
    public void checkAvailable(String token) {
        if (mongoTemplate.exists(query(where("token").is(token)), StudentDeletionCleanup.class)) {
            throw new RestApiException(ErrorCode.FCMTOKEN_CLEANUP_PENDING);
        }
    }

    // 익명 앱은 409에서 토큰을 교체하지 않는다. 아직 선점되지 않은 해지는 기기 등록과 함께 처리한다.
    @Transactional(propagation = Propagation.MANDATORY)
    public void prepareLegacyRegistration(String token) {
        var job = mongoTemplate.findOne(query(where("token").is(token)), StudentDeletionCleanup.class);
        if (job == null) return;

        // 먼저 같은 문서에 쓰므로 다른 서버가 해지를 선점하면 FCM 호출 전에 충돌한다.
        // 해지나 등록이 실패하면 롤백되어 스케줄러가 재시도한다. 이미지 정리 일정은 유지한다.
        var due = query(where("_id").is(job.accountId()).and("token").is(token).and("nextAttemptAt").lte(Instant.now()));
        var result = mongoTemplate.updateFirst(due, new Update().unset("token").unset("clubIds"),
                StudentDeletionCleanup.class);
        if (result.getMatchedCount() == 0 || !studentTopicCleanup.unsubscribe(job)) {
            throw new RestApiException(ErrorCode.FCMTOKEN_CLEANUP_PENDING);
        }
        if (job.topicsOnly()) mongoTemplate.remove(job);
    }
}

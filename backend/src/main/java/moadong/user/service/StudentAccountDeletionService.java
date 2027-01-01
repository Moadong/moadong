package moadong.user.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashSet;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import moadong.fcm.entity.FcmToken;
import moadong.fcm.entity.StudentFcmToken;
import moadong.feedback.entity.Feedback;
import moadong.feedback.entity.Letter;
import moadong.global.config.properties.ServerProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.UserStatus;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.retry.annotation.Retryable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class StudentAccountDeletionService {
    // URL 만료 직전에 시작된 PUT이 완료될 수 있도록 마지막 정리까지 한 시간 더 기다린다.
    private static final Duration IN_FLIGHT_UPLOAD_GRACE = Duration.ofHours(1);

    private final MongoTemplate mongoTemplate;
    private final ServerProperties serverProperties;

    @Retryable(interceptor = "mongoWriteConflictRetry")
    @Transactional
    public void delete(String accountId) {
        var account = query(where("_id").is(accountId).and("status").is(UserStatus.ACTIVE)
                .and("provider").ne(null).and("socialId").ne(null));
        StudentUser deleted = mongoTemplate.findAndRemove(account, StudentUser.class);
        if (deleted == null) {
            throw new RestApiException(ErrorCode.STUDENT_USER_NOT_FOUND);
        }

        // 답장 푸시용 매핑은 소셜 계정과 같은 컬렉션에 별도 문서로 저장된다.
        mongoTemplate.remove(query(where("studentId").is(accountId).and("provider").is(null)), StudentUser.class);
        mongoTemplate.remove(query(where("studentId").is(accountId)), Feedback.class);
        mongoTemplate.remove(query(where("recipientStudentId").is(accountId)), Letter.class);
        mongoTemplate.updateMulti(query(where("readStudentIds").is(accountId)),
                new Update().pull("readStudentIds", accountId), Letter.class);

        var device = mongoTemplate.findAndRemove(query(where("studentId").is(accountId)), StudentFcmToken.class);
        Set<String> clubs = new LinkedHashSet<>();
        if (device != null) {
            clubs.addAll(device.getClubIds());
            clubs.addAll(device.getPendingClubIds());
            // 구버전에서 이전한 토큰은 전체 발송 목록 양쪽에 남아 있을 수 있다.
            var legacy = query(where("token").is(device.getToken()));
            mongoTemplate.findAllAndRemove(legacy, FcmToken.class).forEach(old -> clubs.addAll(old.getClubIds()));
        }

        Instant now = Instant.now();
        // 만료 시각 기록 전에 이미 발급된 URL도 기존 유효기간만큼 보호한다.
        Instant expiresAt = now.plus(serverProperties.fileUrl().expirationTime(), ChronoUnit.MINUTES);
        if (deleted.getImageUploadExpiresAt() != null && deleted.getImageUploadExpiresAt().isAfter(expiresAt)) {
            expiresAt = deleted.getImageUploadExpiresAt();
        }
        Instant finalSweep = expiresAt.plus(IN_FLIGHT_UPLOAD_GRACE);
        mongoTemplate.insert(new StudentDeletionCleanup(accountId, clubs.isEmpty() ? null : device.getToken(),
                clubs, finalSweep, now));
    }
}

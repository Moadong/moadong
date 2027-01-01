package moadong.user.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class StudentAccountDeletionService {
    private final MongoTemplate mongo;
    private final ServerProperties server;

    @Transactional
    public void delete(String accountId) {
        var account = query(where("_id").is(accountId).and("status").is(UserStatus.ACTIVE)
                .and("provider").ne(null).and("socialId").ne(null));
        if (mongo.remove(account, StudentUser.class).getDeletedCount() != 1) {
            throw new RestApiException(ErrorCode.STUDENT_USER_NOT_FOUND);
        }

        // 답장 푸시용 매핑은 소셜 계정과 같은 컬렉션에 별도 문서로 저장된다.
        mongo.remove(query(where("studentId").is(accountId).and("provider").is(null)), StudentUser.class);
        mongo.remove(query(where("studentId").is(accountId)), Feedback.class);
        mongo.remove(query(where("recipientStudentId").is(accountId)), Letter.class);
        mongo.updateMulti(query(where("readStudentIds").is(accountId)),
                new Update().pull("readStudentIds", accountId), Letter.class);

        var device = mongo.findAndRemove(query(where("studentId").is(accountId)), StudentFcmToken.class);
        Set<String> clubs = new LinkedHashSet<>();
        if (device != null) {
            clubs.addAll(device.getClubIds());
            clubs.addAll(device.getPendingClubIds());
            // 구버전에서 이전한 토큰은 전체 발송 목록 양쪽에 남아 있을 수 있다.
            var legacy = query(where("token").is(device.getToken()));
            mongo.findAllAndRemove(legacy, FcmToken.class).forEach(old -> clubs.addAll(old.getClubIds()));
        }

        Instant now = Instant.now();
        // 탈퇴 전에 발급받은 업로드 URL로 뒤늦게 올라오는 파일도 만료 후 다시 정리한다.
        Instant finalSweep = now.plus(server.fileUrl().expirationTime(), ChronoUnit.MINUTES);
        mongo.insert(new StudentDeletionCleanup(accountId, clubs.isEmpty() ? null : device.getToken(),
                clubs, finalSweep, now));
    }
}

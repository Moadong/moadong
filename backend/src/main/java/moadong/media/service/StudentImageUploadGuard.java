package moadong.media.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import java.time.Instant;
import lombok.RequiredArgsConstructor;
import moadong.global.RegexConstants;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.UserStatus;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class StudentImageUploadGuard {
    private final MongoTemplate mongoTemplate;

    public void recordExpiration(String studentId, Instant expiresAt) {
        // 익명 설치는 계정 문서가 없다.
        if (studentId.matches(RegexConstants.UUID_V4)) return;

        // 서명 후 탈퇴와 같은 문서에 쓴다. 탈퇴가 앞서면 URL을 내보내지 않고,
        // 발급이 앞서면 탈퇴가 가장 늦은 만료 시각을 읽게 한다.
        var account = query(where("_id").is(studentId).and("status").is(UserStatus.ACTIVE)
                .and("provider").ne(null).and("socialId").ne(null));
        var result = mongoTemplate.updateFirst(account,
                new Update().max("imageUploadExpiresAt", expiresAt), StudentUser.class);
        if (result.getMatchedCount() == 0) {
            throw new RestApiException(ErrorCode.STUDENT_USER_NOT_FOUND);
        }
    }
}

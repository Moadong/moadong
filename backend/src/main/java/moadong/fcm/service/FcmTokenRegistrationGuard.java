package moadong.fcm.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import lombok.RequiredArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentDeletionCleanup;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class FcmTokenRegistrationGuard {
    private final MongoTemplate mongoTemplate;

    // 기기 삭제와 동시에 생긴 정리 작업이 해지를 마칠 때까지 같은 토큰에 다시 구독하지 않는다.
    // 앱은 충돌 응답을 받으면 새 토큰으로 등록한다.
    public void checkAvailable(String token) {
        if (mongoTemplate.exists(query(where("token").is(token)), StudentDeletionCleanup.class)) {
            throw new RestApiException(ErrorCode.FCMTOKEN_CONFLICT);
        }
    }
}

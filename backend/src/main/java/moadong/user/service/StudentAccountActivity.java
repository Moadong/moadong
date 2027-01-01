package moadong.user.service;

import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import lombok.RequiredArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.UserStatus;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class StudentAccountActivity {
    private final MongoTemplate mongoTemplate;

    // 계정 조회만 하면 탈퇴와 별도 문서 삽입이 동시에 커밋될 수 있다.
    // 같은 트랜잭션에서 계정도 갱신해 탈퇴와 겹친 쓰기를 충돌로 처리한다.
    @Transactional(propagation = Propagation.MANDATORY)
    public void touch(String accountId) {
        touch(accountId, where("appleAuthenticatedAt").ne(null));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void touchForRegistration(String accountId, Long authenticatedAt) {
        touch(accountId, where("appleRevokedAt").lt(authenticatedAt));
    }

    private void touch(String accountId, Criteria reauthorized) {
        var account = query(where("_id").is(accountId).and("status").is(UserStatus.ACTIVE)
                .and("provider").ne(null)
                .orOperator(where("appleRevokedAt").is(null), reauthorized));
        if (mongoTemplate.updateFirst(account, new Update().currentDate("lastSeenAt"), StudentUser.class)
                .getMatchedCount() != 1) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }
    }
}

package moadong.user.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.data.mongodb.core.query.Criteria.where;

import com.mongodb.MongoException;
import java.util.UUID;
import moadong.feedback.entity.Letter;
import moadong.feedback.service.FeedbackService;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.data.mongodb.UncategorizedMongoDbException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import software.amazon.awssdk.services.s3.S3Client;

@IntegrationTest
class StudentWriteConflictTest {
    @Autowired StudentUserRepository users;
    @Autowired StudentAccountDeletionService deletion;
    @Autowired FeedbackService feedback;
    @SpyBean MongoTemplate mongo;
    @MockBean S3Client storage;
    private StudentUser owner;

    @BeforeEach
    void setUp() {
        owner = users.insert(StudentUser.builder().provider(SocialProvider.APPLE)
                .socialId(UUID.randomUUID().toString()).build());
    }

    @AfterEach
    void cleanUp() {
        users.deleteById(owner.getId());
        mongo.remove(Query.query(where("_id").is(owner.getId())), StudentDeletionCleanup.class);
    }

    private UncategorizedMongoDbException conflict() {
        return new UncategorizedMongoDbException("write conflict", new MongoException(112, "WriteConflict"));
    }

    @Test
    void 영구적인_저장_오류는_반복하지_않고_계정을_보존한다() {
        var failure = new UncategorizedMongoDbException("permanent", new MongoException(121, "invalid"));
        doThrow(failure).doCallRealMethod().when(mongo)
                .updateMulti(any(Query.class), any(Update.class), eq(Letter.class));
        assertThatThrownBy(() -> deletion.delete(owner.getId())).isSameAs(failure);
        assertThat(users.existsById(owner.getId())).isTrue();
    }

    @Test
    void 삭제_도중_쓰기_충돌이_나면_Apple_해제는_한번만_하고_삭제를_다시_시작한다() {
        var app = mock(StudentAppLoginService.class);
        var oauth = mock(StudentOAuthService.class);
        var withdrawal = new StudentWithdrawalService(users, app, oauth, deletion, null);
        when(app.consumeTicket("ticket", "verifier"))
                .thenReturn(new StudentAppLoginService.OAuthCode("apple", "code", "uri"));
        when(oauth.identify(SocialProvider.APPLE, "code", "uri"))
                .thenReturn(new StudentOAuthService.Identity(owner.getSocialId(), "access"));
        doThrow(conflict()).doCallRealMethod().when(mongo)
                .updateMulti(any(Query.class), any(Update.class), eq(Letter.class));

        withdrawal.withdrawApp(owner.getId(), "ticket", "verifier");

        verify(oauth).revokeApple("access");
        assertThat(users.existsById(owner.getId())).isFalse();
    }

    @Test
    void 커밋_결과가_불확실한_삭제는_다시_실행하지_않는다() {
        var cause = new MongoException("unknown result");
        cause.addLabel(MongoException.UNKNOWN_TRANSACTION_COMMIT_RESULT_LABEL);
        var failure = new UncategorizedMongoDbException("unknown result", cause);
        doThrow(failure).doCallRealMethod().when(mongo)
                .updateMulti(any(Query.class), any(Update.class), eq(Letter.class));
        assertThatThrownBy(() -> deletion.delete(owner.getId())).isSameAs(failure);
    }

    @Test
    void 공용_편지_읽음_충돌은_새_트랜잭션에서_재시도한다() {
        var letter = mongo.insert(Letter.builder().build());
        try {
            var cause = new MongoException("transient");
            cause.addLabel(MongoException.TRANSIENT_TRANSACTION_ERROR_LABEL);
            doThrow(new UncategorizedMongoDbException("transient", cause)).doCallRealMethod().when(mongo)
                    .updateFirst(any(Query.class), any(Update.class), eq(StudentUser.class));
            feedback.markLetterRead(owner.getId(), letter.getId());
            assertThat(mongo.findById(letter.getId(), Letter.class).isReadBy(owner.getId())).isTrue();
        } finally {
            mongo.remove(letter);
        }
    }
}

package moadong.fcm.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import com.google.api.core.ApiFutures;
import com.google.api.core.SettableApiFuture;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.TopicManagementResponse;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import moadong.club.repository.ClubRepository;
import moadong.fcm.entity.FcmToken;
import moadong.fcm.entity.StudentFcmToken;
import moadong.global.util.JwtProvider.StudentBearer;
import moadong.fcm.repository.FcmTokenRepository;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.fcm.util.FcmTopicResolver;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.user.service.StudentDeletionCleanupScheduler;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@IntegrationTest
@TestPropertySource(properties = "fcm.topic.timeout-seconds=1")
class StudentDeviceLifecycleTest {
    @Autowired StudentFcmTokenService service;
    @Autowired StudentFcmTokenRepository devices;
    @Autowired FcmTokenRepository legacy;
    @Autowired StudentUserRepository users;
    @Autowired PlatformTransactionManager transactions;
    @Autowired MongoTemplate mongo;
    @Autowired FirebaseMessaging firebase;
    @Autowired FcmTopicResolver resolver;
    @MockBean StudentDeletionCleanupScheduler scheduler;
    @MockBean StudentFcmSubscriptionRetryScheduler retries;
    @MockBean FcmAsyncService worker;
    @MockBean ClubRepository clubs;

    private final String anon = UUID.randomUUID().toString();
    private final String token = "phone-" + anon;
    private String account;

    private StudentBearer session;

    @BeforeEach
    void prepare() {
        account = users.save(StudentUser.builder().provider(SocialProvider.APPLE).socialId(anon).build()).getId();
        session = new StudentBearer(account, null);
    }

    @AfterEach
    void clear() {
        devices.findByToken(token).ifPresent(devices::delete);
        legacy.deleteFcmTokenByToken(token);
        users.findByStudentId(account).ifPresent(users::delete);
        users.findByStudentId(anon).ifPresent(users::delete);
        users.deleteById(account);
        mongo.remove(query(where("token").is(token)), StudentDeletionCleanup.class);
        mongo.remove(query(where("_id").is(account)), StudentDeletionCleanup.class);
    }

    @Test
    void 기기_충돌과_발송_오류를_구별한다() {
        assertThat(ErrorCode.FCMTOKEN_CONFLICT.getCode()).isNotEqualTo(ErrorCode.FCMMESSAGE_SEND_ERROR.getCode());
    }

    @Test
    void 학생_기기_이력이_없으면_구버전_기기에만_있는_구독을_한번_가져온다() {
        legacy.save(FcmToken.builder().token(token).clubIds(List.of("A", "B")).build());
        service.registerAccountDevice(session, token, null);
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactlyInAnyOrder("A", "B");
        assertThat(legacy.findFcmTokenByToken(token)).isEmpty();
        var saved = devices.findByToken(token).orElseThrow();
        assertThat(saved.getPendingClubIds()).containsExactlyInAnyOrder("A", "B");
        verify(worker).syncStudentSubscriptions(saved.getId());
    }

    @Test
    void 로그아웃은_양쪽_기기를_삭제하고_해지할_전체_토픽을_남긴다() {
        devices.save(StudentFcmToken.builder().studentId(account).token(token)
                .clubIds(List.of("A")).pendingClubIds(List.of("B")).build());
        legacy.save(FcmToken.builder().token(token).clubIds(List.of("C")).build());
        service.disconnectDevice(account, token);
        assertThat(devices.findByToken(token)).isEmpty();
        assertThat(legacy.findFcmTokenByToken(token)).isEmpty();
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("A");
        var task = mongo.findOne(query(where("token").is(token)), StudentDeletionCleanup.class);
        assertThat(task).isNotNull();
        assertThat(task.clubIds()).containsExactlyInAnyOrder("A", "B", "C");
        assertThat(task.topicsOnly()).isTrue();
        assertThatThrownBy(() -> service.registerAccountDevice(session, token, null))
                .isInstanceOf(RestApiException.class);
    }

    @Test
    void 기기_등록이_롤백되면_외부_구독을_시작하지_않는다() {
        devices.save(StudentFcmToken.builder().studentId(anon).token(token).clubIds(List.of("A", "B")).build());
        new TransactionTemplate(transactions).executeWithoutResult(tx -> {
            service.registerAccountDevice(session, token, anon);
            tx.setRollbackOnly();
        });
        verifyNoInteractions(firebase, worker);
        assertThat(devices.findByToken(token).orElseThrow().getStudentId()).isEqualTo(anon);
    }

    @Test
    void 인수_전에_시작한_익명_구독_요청으로_계정의_구독을_덮어쓸_수_없다() {
        var phone = devices.save(StudentFcmToken.builder().studentId(anon).token(token).clubIds(List.of("A")).build());
        when(clubs.countByIdIn(List.of("X"))).thenAnswer(call -> {
            service.registerAccountDevice(session, token, anon);
            return 1L;
        });

        assertThatThrownBy(() -> service.subscribeClubs(anon, new ArrayList<>(List.of("A", "X"))))
                .isInstanceOfSatisfying(RestApiException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.FCMTOKEN_CONFLICT));
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("A");
        verify(worker).syncStudentSubscriptions(phone.getId());
    }

    @Test
    void 인수한_익명_기기의_이전_작업이_새_구독_대기를_지울_수_없다() {
        var revision = Instant.now().plusSeconds(60);
        var old = devices.save(StudentFcmToken.builder().studentId(anon).token(token)
                .clubIds(List.of("A")).pendingClubIds(List.of("B")).subscriptionRetryUntil(revision).build());
        service.registerAccountDevice(session, token, anon);
        assertThat(devices.completeSubscriptionSync(old)).isFalse();
        var saved = devices.findByToken(token).orElseThrow();
        assertThat(saved.getPendingClubIds()).containsExactlyInAnyOrder("A", "B");
        assertThat(saved.getSubscriptionRetryUntil()).isAfter(Instant.now());
        verify(worker).syncStudentSubscriptions(saved.getId());
    }

    @Test
    void 재시도_기한이_같아도_교체_전_기기의_응답은_새_기기_작업을_지우지_못한다() {
        var revision = Instant.now().plusSeconds(60);
        var old = devices.save(StudentFcmToken.builder().studentId(account).token("old-" + token)
                .clubIds(List.of("A")).pendingClubIds(List.of("A")).subscriptionRetryUntil(revision).build());
        devices.save(StudentFcmToken.builder().id(old.getId()).studentId(account).token(token)
                .clubIds(List.of("A")).pendingClubIds(List.of("A")).subscriptionRetryUntil(revision).build());

        assertThat(devices.completeSubscriptionSync(old)).isFalse();
        assertThat(devices.findByToken(token).orElseThrow().getPendingClubIds()).containsExactly("A");
    }

    @Test
    void 해지_타임아웃_뒤_실제_응답_전에는_구버전_기기를_재등록할_수_없다() {
        var delayed = SettableApiFuture.<TopicManagementResponse>create();
        var success = ApiFutures.immediateFuture(mock(TopicManagementResponse.class));
        mongo.insert(new StudentDeletionCleanup(account, token, Set.of("A"), Instant.now(), Instant.EPOCH));
        when(firebase.unsubscribeFromTopicAsync(List.of(token), resolver.resolveTopic("A")))
                .thenReturn(delayed).thenReturn(success);
        try {
            assertThatThrownBy(() -> service.rotateFcmToken(anon, token)).isInstanceOf(RestApiException.class);
            assertThatThrownBy(() -> service.rotateFcmToken(anon, token)).isInstanceOf(RestApiException.class);
            assertThat(devices.findByToken(token)).isEmpty();
        } finally {
            delayed.set(mock(TopicManagementResponse.class));
        }
        service.rotateFcmToken(anon, token);
        assertThat(devices.findByToken(token)).isPresent();
    }
}

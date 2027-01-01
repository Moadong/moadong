package moadong.fcm.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.google.api.core.ApiFutures;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.TopicManagementResponse;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import moadong.fcm.entity.StudentFcmToken;
import moadong.global.util.JwtProvider.StudentBearer;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.fcm.repository.FcmTokenRepository;
import moadong.fcm.util.FcmTopicResolver;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.user.service.StudentDeletionCleanupScheduler;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;

@IntegrationTest
class StudentFcmMigrationTest {
    @Autowired FcmTokenRepository legacyDevices;
    @Autowired FcmTopicResolver resolver;
    @Autowired FirebaseMessaging firebase;
    @MockBean StudentDeletionCleanupScheduler scheduler;
    @Autowired StudentFcmTokenService service;
    @Autowired FcmTxService tx;
    @Autowired FcmService legacy;
    @Autowired MongoTemplate mongo;
    @Autowired StudentFcmTokenRepository devices;
    @Autowired StudentUserRepository users;
    @MockBean StudentFcmSubscriptionService topics;
    @MockBean FcmAsyncService worker;
    @Autowired PlatformTransactionManager transactions;
    String anonymous = UUID.randomUUID().toString();
    String phone = "phone-" + anonymous;
    String account;

    private StudentBearer session;

    @BeforeEach
    void setUp() {
        account = users.save(StudentUser.builder().provider(SocialProvider.APPLE).socialId(anonymous).build()).getId();
        session = new StudentBearer(account, null);
        service.rotateFcmToken(anonymous, phone);
        StudentFcmToken previous = devices.findByStudentId(anonymous).orElseThrow();
        previous.updateClubIds(List.of("A", "B"));
        previous.getPendingClubIds().add("A");
        devices.save(previous);
        devices.save(StudentFcmToken.builder().studentId(account).token("old-" + phone)
                .clubIds(List.of("B", "C")).build());
    }

    @AfterEach
    void cleanUp() {
        for (String id : List.of(anonymous, account)) {
            devices.findByStudentId(id).ifPresent(devices::delete);
            users.findByStudentId(id).ifPresent(users::delete);
        }
        users.deleteById(account);
        mongo.remove(Query.query(
                Criteria.where("token").in(phone, "old-" + phone, "fresh-" + phone)),
                StudentDeletionCleanup.class);
    }

    @Test
    void 탈퇴한_기기의_토픽_해지가_끝날_때까지_같은_토큰은_등록하지_않는다() {
        String token = "reused-" + phone;
        Instant later = Instant.now().plusSeconds(300);
        var job = mongo.insert(new StudentDeletionCleanup(anonymous, token, Set.of("B"), later, later));
        try {
            assertThatThrownBy(() -> service.registerAccountDevice(session, token, null))
                    .isInstanceOfSatisfying(RestApiException.class,
                            e -> assertThat(e.getErrorCode().getCode()).isEqualTo("901-8"));
            assertThatThrownBy(() -> service.rotateFcmToken(anonymous, token)).isInstanceOf(RestApiException.class);
            assertThatThrownBy(() -> legacy.saveFcmToken(token)).isInstanceOf(RestApiException.class);
            verifyNoInteractions(topics, firebase);
            assertThat(devices.findByToken(token)).isEmpty();
            service.registerAccountDevice(session, "fresh-" + phone, null);
            assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C");
        } finally {
            mongo.remove(job);
        }
        service.registerAccountDevice(session, token, null);
        assertThat(devices.findByToken(token).orElseThrow().getClubIds()).containsExactly("B", "C");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void 구버전_두_경로는_대기중인_해지를_완료한_후_같은_토큰을_등록한다(boolean legacyApi) {
        String token = "reused-" + legacyApi + phone;
        var job = mongo.insert(new StudentDeletionCleanup(anonymous, token, Set.of("old"),
                Instant.now().plusSeconds(300), Instant.EPOCH));
        when(firebase.unsubscribeFromTopicAsync(List.of(token), resolver.resolveTopic("old")))
                .thenReturn(ApiFutures.immediateFuture(mock(TopicManagementResponse.class)));
        try {
            if (legacyApi) {
                legacy.saveFcmToken(token);
                assertThat(legacyDevices.findFcmTokenByToken(token).orElseThrow().getClubIds()).isEmpty();
            } else {
                service.rotateFcmToken(anonymous, token);
                assertThat(devices.findByToken(token).orElseThrow().getClubIds()).containsExactly("A", "B");
            }
            verify(firebase).unsubscribeFromTopicAsync(List.of(token), resolver.resolveTopic("old"));
            var pending = mongo.findById(anonymous, StudentDeletionCleanup.class);
            assertThat(pending.token()).isNull();
            assertThat(pending.finalSweep()).isNotNull();
        } finally {
            mongo.remove(job);
            legacyDevices.deleteFcmTokenByToken(token);
        }
    }

    @Test
    void 구버전_요청에서_해지에_실패하면_기기와_재시도_정보를_보존한다() {
        String token = "failed-" + phone;
        var job = mongo.insert(new StudentDeletionCleanup(anonymous, token, Set.of("old"),
                Instant.now().plusSeconds(300), Instant.EPOCH));
        when(firebase.unsubscribeFromTopicAsync(List.of(token), resolver.resolveTopic("old")))
                .thenReturn(ApiFutures.immediateFailedFuture(new IllegalStateException()));
        try {
            assertThatThrownBy(() -> service.rotateFcmToken(anonymous, token))
                    .isInstanceOfSatisfying(RestApiException.class,
                            e -> assertThat(e.getErrorCode().getCode()).isEqualTo("901-8"));
            assertThat(devices.findByStudentId(anonymous).orElseThrow().getToken()).isEqualTo(phone);
            assertThat(mongo.findById(anonymous, StudentDeletionCleanup.class).token()).isEqualTo(token);
        } finally {
            mongo.remove(job);
        }
    }

    @Test
    void mergeOnlyOnceAndKeepClubsAfterLogout() {
        service.registerAccountDevice(session, phone, anonymous);
        service.registerAccountDevice(session, phone, anonymous);
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C", "A");
        assertThat(users.findByStudentId(anonymous).orElseThrow().getCurrentFcmToken()).isNull();
        service.disconnectDevice(account, "stale");
        assertThat(devices.findByToken(phone)).isPresent();
        service.disconnectDevice(account, phone);
        assertThat(devices.findByToken(phone)).isEmpty();
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C", "A");
        service.registerAccountDevice(session, "new-" + phone, null);
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C", "A");
    }

    @Test
    void invalidatedDeviceKeepsAccountSelection() {
        service.registerAccountDevice(session, phone, anonymous);
        tx.deleteUnregisteredStudentFcmToken(phone);
        assertThat(devices.findByToken(phone)).isEmpty();
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C", "A");
    }

    @Test
    void changedDeviceDoesNotClaimByUuid() {
        var result = service.registerAccountDevice(session, "rotated-" + phone, anonymous);
        assertThat(result.previousDeviceMatched()).isFalse();
        assertThat(service.getSubscribedClubs(anonymous).clubIds()).containsExactly("A", "B");
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C");
    }

    @Test
    void rejectUnverifiedClaimAndKeepBothOnFailure() {
        assertThatThrownBy(() -> service.registerAccountDevice(session, phone, UUID.randomUUID().toString()))
                .isInstanceOf(RestApiException.class);
        new TransactionTemplate(transactions).executeWithoutResult(tx -> {
            service.registerAccountDevice(session, phone, anonymous);
            tx.setRollbackOnly();
        });
        verifyNoInteractions(worker, topics);
        assertThat(service.getSubscribedClubs(anonymous).clubIds()).containsExactly("A", "B");
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C");
    }
}

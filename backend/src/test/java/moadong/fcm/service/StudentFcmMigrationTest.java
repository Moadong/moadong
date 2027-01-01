package moadong.fcm.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.mongodb.core.MongoTemplate;

@IntegrationTest
class StudentFcmMigrationTest {
    @Autowired StudentFcmTokenService service;
    @Autowired FcmTxService tx;
    @Autowired FcmService legacy;
    @Autowired MongoTemplate mongo;
    @Autowired StudentFcmTokenRepository devices;
    @Autowired StudentUserRepository users;
    @MockBean StudentFcmSubscriptionService topics;
    String anonymous = UUID.randomUUID().toString();
    String phone = "phone-" + anonymous;
    String account;

    @BeforeEach
    void setUp() {
        account = users.save(StudentUser.builder().provider(SocialProvider.APPLE).socialId(anonymous).build()).getId();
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
    }

    @Test
    void 탈퇴한_기기의_토픽_해지가_끝날_때까지_같은_토큰은_등록하지_않는다() {
        String token = "reused-" + phone;
        Instant later = Instant.now().plusSeconds(300);
        var job = mongo.insert(new StudentDeletionCleanup(anonymous, token, Set.of("B"), later, later));
        try {
            assertThatThrownBy(() -> service.registerAccountDevice(account, token, null))
                    .isInstanceOfSatisfying(RestApiException.class,
                            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.FCMTOKEN_CONFLICT));
            assertThatThrownBy(() -> service.rotateFcmToken(anonymous, token)).isInstanceOf(RestApiException.class);
            assertThatThrownBy(() -> legacy.saveFcmToken(token)).isInstanceOf(RestApiException.class);
            verifyNoInteractions(topics);
            assertThat(devices.findByToken(token)).isEmpty();
            service.registerAccountDevice(account, "fresh-" + phone, null);
            assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C");
        } finally {
            mongo.remove(job);
        }
        service.registerAccountDevice(account, token, null);
        assertThat(devices.findByToken(token).orElseThrow().getClubIds()).containsExactly("B", "C");
    }

    @Test
    void mergeOnlyOnceAndKeepClubsAfterLogout() {
        service.registerAccountDevice(account, phone, anonymous);
        service.registerAccountDevice(account, phone, anonymous);
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C", "A");
        assertThat(users.findByStudentId(anonymous).orElseThrow().getCurrentFcmToken()).isNull();
        service.disconnectDevice(account, "stale");
        assertThat(devices.findByToken(phone)).isPresent();
        service.disconnectDevice(account, phone);
        assertThat(devices.findByToken(phone)).isEmpty();
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C", "A");
        service.registerAccountDevice(account, "new-" + phone, null);
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C", "A");
    }

    @Test
    void invalidatedDeviceKeepsAccountSelection() {
        service.registerAccountDevice(account, phone, anonymous);
        tx.deleteUnregisteredStudentFcmToken(phone);
        assertThat(devices.findByToken(phone)).isEmpty();
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C", "A");
    }

    @Test
    void changedDeviceDoesNotClaimByUuid() {
        var result = service.registerAccountDevice(account, "rotated-" + phone, anonymous);
        assertThat(result.previousDeviceMatched()).isFalse();
        assertThat(service.getSubscribedClubs(anonymous).clubIds()).containsExactly("A", "B");
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C");
    }

    @Test
    void rejectUnverifiedClaimAndKeepBothOnFailure() {
        assertThatThrownBy(() -> service.registerAccountDevice(account, phone, UUID.randomUUID().toString()))
                .isInstanceOf(RestApiException.class);
        doThrow(new IllegalStateException()).when(topics).transferSubscriptions(anyString(), anyString(), anyString(), anyList());
        assertThatThrownBy(() -> service.registerAccountDevice(account, phone, anonymous))
                .isInstanceOf(IllegalStateException.class);
        assertThat(service.getSubscribedClubs(anonymous).clubIds()).containsExactly("A", "B");
        assertThat(service.getSubscribedClubs(account).clubIds()).containsExactly("B", "C");
    }
}

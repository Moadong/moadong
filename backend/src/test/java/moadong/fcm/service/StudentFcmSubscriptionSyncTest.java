package moadong.fcm.service;

import com.google.api.core.ApiFuture;
import com.google.api.core.ApiFutures;
import com.google.api.core.SettableApiFuture;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.TopicManagementResponse;
import moadong.club.entity.Club;
import moadong.club.repository.ClubRepository;
import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.core.task.TaskExecutor;
import org.springframework.data.mongodb.UncategorizedMongoDbException;
import org.springframework.test.context.TestPropertySource;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@IntegrationTest
@TestPropertySource(properties = {
        "spring.main.allow-bean-definition-overriding=true",
        "fcm.topic.timeout-seconds=1"
})
class StudentFcmSubscriptionSyncTest {

    private static final String STUDENT_ID = "sync-test-student";
    private final String token = "sync-test-token-" + UUID.randomUUID();

    @TestConfiguration
    static class TestAsyncConfig {
        @Bean(name = "fcmAsync")
        @Primary
        public TaskExecutor taskExecutor() {
            return new SyncTaskExecutor();
        }
    }

    @Autowired
    private StudentFcmTokenService studentFcmTokenService;

    @Autowired
    private StudentFcmTokenRepository studentFcmTokenRepository;

    @Autowired
    private FcmAsyncService fcmAsyncService;

    @Autowired
    private StudentTopicCleanup topicCleanup;

    // 테스트 도중 실제 크론이 끼어들지 않게 막는다.
    @MockBean
    private StudentFcmSubscriptionRetryScheduler scheduledBean;

    // ShedLock의 최소 잠금 시간에 걸려 실행이 생략되지 않도록 프록시 없이 직접 호출한다.
    private StudentFcmSubscriptionRetryScheduler retryScheduler;

    @Autowired
    private ClubRepository clubRepository;

    @MockBean
    private FirebaseMessaging firebaseMessaging;

    private Club club;

    @BeforeEach
    void setUp() {
        cleanUp();
        retryScheduler = new StudentFcmSubscriptionRetryScheduler(studentFcmTokenRepository, fcmAsyncService);
        club = clubRepository.save(Club.builder().name("sync-club").build());
        studentFcmTokenRepository.save(StudentFcmToken.builder().studentId(STUDENT_ID).token(token).build());
    }

    @AfterEach
    void cleanUp() {
        studentFcmTokenRepository.findByStudentId(STUDENT_ID).ifPresent(studentFcmTokenRepository::delete);
        if (club != null) {
            clubRepository.deleteById(club.getId());
        }
    }

    @Test
    void FCM이_응답하지_않아도_학생이_선택한_구독_목록은_저장된다() {
        fcmSubscribeReturns(SettableApiFuture.create());

        subscribe(club.getId());

        assertThat(studentFcmTokenService.getSubscribedClubs(STUDENT_ID).clubIds()).containsExactly(club.getId());
    }

    @Test
    void 일시적으로_실패한_구독은_재시도_때_반영되고_대기가_비워진다() {
        SettableApiFuture<TopicManagementResponse> noResponse = SettableApiFuture.create();
        fcmSubscribeReturns(noResponse);
        subscribe(club.getId());
        assertThat(noResponse.isDone()).isFalse();
        retryScheduler.retryPendingSubscriptions();
        verify(firebaseMessaging).subscribeToTopicAsync(eq(List.of(token)), anyString());
        noResponse.setException(new IllegalStateException("timeout"));
        assertThat(savedToken().getPendingClubIds()).containsExactly(club.getId());

        fcmSubscribeReturns(success());
        retryScheduler.retryPendingSubscriptions();

        verify(firebaseMessaging, times(2)).subscribeToTopicAsync(eq(List.of(token)), anyString());
        assertSynced(club.getId());
    }

    @Test
    void 반영이_불확실한_구독을_끄면_FCM_해지를_요청한다() {
        fcmSubscribeReturns(ApiFutures.immediateFailedFuture(new IllegalStateException("dns")));
        subscribe(club.getId());

        when(firebaseMessaging.unsubscribeFromTopicAsync(anyList(), anyString())).thenReturn(success());
        subscribe();

        verify(firebaseMessaging).unsubscribeFromTopicAsync(eq(List.of(token)), anyString());
        assertSynced();
    }

    @Test
    void 이전_구독_요청이_끝난_뒤_대기중인_해지를_처리한다() {
        when(firebaseMessaging.unsubscribeFromTopicAsync(anyList(), anyString())).thenAnswer(invocation -> success());
        when(firebaseMessaging.subscribeToTopicAsync(anyList(), anyString())).thenAnswer(invocation -> {
            // 구독 요청이 반환되기 전에 사용자가 구독을 해지한다.
            subscribe();
            return success();
        });

        subscribe(club.getId());
        assertThat(savedToken().getClubIds()).isEmpty();
        assertThat(savedToken().getPendingClubIds()).containsExactly(club.getId());

        verify(firebaseMessaging, never()).unsubscribeFromTopicAsync(anyList(), anyString());
        retryScheduler.retryPendingSubscriptions();
        verify(firebaseMessaging).unsubscribeFromTopicAsync(eq(List.of(token)), anyString());
        assertSynced();
    }

    @ParameterizedTest
    @ValueSource(strings = {"internal-error", "too-many-topics"})
    void 이전_요청이_일부만_늦게_성공해도_이후_해지를_다시_요청한다(String reason) {
        ApiFuture<TopicManagementResponse> failed = failure(reason);
        when(firebaseMessaging.unsubscribeFromTopicAsync(anyList(), anyString())).thenAnswer(invocation -> success());
        when(firebaseMessaging.subscribeToTopicAsync(anyList(), anyString()))
                .thenAnswer(invocation -> {
                    subscribe();
                    return success();
                })
                .thenReturn(failed);
        studentFcmTokenRepository.requestSubscriptionSync(savedToken(), List.of("club-a", "club-b"),
                List.of("club-a", "club-b"), Instant.now().plusSeconds(3600));

        fcmAsyncService.syncStudentSubscriptions(savedToken().getId());
        assertThat(savedToken().getPendingClubIds()).containsExactlyInAnyOrder("club-a", "club-b");

        retryScheduler.retryPendingSubscriptions();
        assertSynced();
    }

    @Test
    void 일부_실패_후에도_나머지_요청이_끝날_때까지_새_작업을_보류한다() {
        SettableApiFuture<TopicManagementResponse> noResponse = SettableApiFuture.create();
        when(firebaseMessaging.subscribeToTopicAsync(anyList(), anyString()))
                .thenReturn(noResponse)
                .thenReturn(ApiFutures.immediateFailedFuture(new IllegalStateException("dns")));
        studentFcmTokenRepository.requestSubscriptionSync(savedToken(), List.of("club-a", "club-b"),
                List.of("club-a", "club-b"), Instant.now().plusSeconds(3600));

        fcmAsyncService.syncStudentSubscriptions(savedToken().getId());

        assertThat(noResponse.isDone()).isFalse();
        retryScheduler.retryPendingSubscriptions();
        verify(firebaseMessaging, times(2)).subscribeToTopicAsync(anyList(), anyString());
        noResponse.set(mock(TopicManagementResponse.class));
        fcmSubscribeReturns(success());
        retryScheduler.retryPendingSubscriptions();
        assertSynced("club-a", "club-b");
    }

    @Test
    void FCM이_토큰을_거부하면_자동_재시도하지_않는다() {
        ApiFuture<TopicManagementResponse> rejected = failure("invalid-argument");
        fcmSubscribeReturns(rejected);
        subscribe(club.getId());

        retryScheduler.retryPendingSubscriptions();
        // 거부 전에 이미 큐에 들어가 있던 반영 작업
        fcmAsyncService.syncStudentSubscriptions(savedToken().getId());

        verify(firebaseMessaging, times(1)).subscribeToTopicAsync(anyList(), anyString());
        assertThat(savedToken().getPendingClubIds()).containsExactly(club.getId());
    }

    @Test
    void 거부된_동아리가_섞여_있어도_일시적으로_실패한_동아리는_재시도한다() {
        ApiFuture<TopicManagementResponse> rejected = failure("too-many-topics");
        ApiFuture<TopicManagementResponse> temporary = failure("internal-error");
        // 해지는 일시적으로 실패한 뒤 성공하고, 구독은 계속 거부되는 상황
        fcmSubscribeReturns(rejected);
        when(firebaseMessaging.unsubscribeFromTopicAsync(anyList(), anyString()))
                .thenReturn(temporary)
                .thenReturn(success());
        studentFcmTokenRepository.requestSubscriptionSync(savedToken(), List.of("club-a"),
                List.of("club-a", "club-b"), Instant.now().plusSeconds(3600));

        fcmAsyncService.syncStudentSubscriptions(savedToken().getId());
        assertThat(savedToken().getSubscriptionRetryUntil()).isNotNull();

        retryScheduler.retryPendingSubscriptions();
        verify(firebaseMessaging, times(2)).unsubscribeFromTopicAsync(eq(List.of(token)), anyString());
        assertThat(savedToken().getSubscriptionRetryUntil()).isNull();
    }

    @Test
    void 등록되지_않은_토큰은_삭제한다() {
        ApiFuture<TopicManagementResponse> notRegistered = failure("registration-token-not-registered");
        fcmSubscribeReturns(notRegistered);

        subscribe(club.getId());

        assertThat(studentFcmTokenRepository.findByStudentId(STUDENT_ID)).isEmpty();
    }

    @Test
    void 재시도_기한이_지난_구독은_다시_시도하지_않는다() {
        studentFcmTokenRepository.requestSubscriptionSync(savedToken(), List.of(club.getId()),
                List.of(club.getId()), Instant.now().minusSeconds(1));

        retryScheduler.retryPendingSubscriptions();

        verify(firebaseMessaging, never()).subscribeToTopicAsync(anyList(), anyString());
    }

    @Test
    void 토큰을_교체하면_새_토큰으로_전체를_구독하고_이전_대기는_비운다() throws Exception {
        fcmSubscribeReturns(SettableApiFuture.create());
        subscribe(club.getId());
        TopicManagementResponse ok = mock(TopicManagementResponse.class);
        when(firebaseMessaging.subscribeToTopic(anyList(), anyString())).thenReturn(ok);
        when(firebaseMessaging.unsubscribeFromTopic(anyList(), anyString())).thenReturn(ok);

        studentFcmTokenService.rotateFcmToken(STUDENT_ID, "sync-test-new-token");

        verify(firebaseMessaging).subscribeToTopic(eq(List.of("sync-test-new-token")), anyString());
        assertSynced(club.getId());
    }

    @Test
    void 토큰_교체_중_새_토큰_구독이_실패하면_반영_대기를_유지한다() throws Exception {
        fcmSubscribeReturns(SettableApiFuture.create());
        subscribe(club.getId());
        when(firebaseMessaging.subscribeToTopic(anyList(), anyString())).thenThrow(mock(FirebaseMessagingException.class));

        assertThatThrownBy(() -> studentFcmTokenService.rotateFcmToken(STUDENT_ID, "sync-test-new-token"))
                .isInstanceOf(RestApiException.class);

        assertThat(savedToken().getToken()).isEqualTo(token);
        assertThat(savedToken().getPendingClubIds()).containsExactly(club.getId());
        assertThat(savedToken().getSubscriptionRetryUntil()).isNotNull();
    }

    @Test
    void 토큰_교체_중_들어온_구독_변경은_덮어써지지_않는다() throws Exception {
        studentFcmTokenRepository.requestSubscriptionSync(savedToken(), List.of("club-a"), List.of(), Instant.now());
        when(firebaseMessaging.subscribeToTopic(anyList(), anyString())).thenAnswer(invocation -> {
            // 교체 트랜잭션이 문서를 읽은 뒤 저장하기 전에, 트랜잭션 밖의 다른 요청이 구독을 바꾼 상황
            CompletableFuture.runAsync(() -> studentFcmTokenRepository.requestSubscriptionSync(savedToken(),
                    List.of("club-a", "club-b"), List.of("club-b"), Instant.now().plusSeconds(3600))).join();
            return mock(TopicManagementResponse.class);
        });
        TopicManagementResponse ok = mock(TopicManagementResponse.class);
        when(firebaseMessaging.unsubscribeFromTopic(anyList(), anyString())).thenReturn(ok);

        assertThatThrownBy(() -> studentFcmTokenService.rotateFcmToken(STUDENT_ID, "sync-test-new-token"))
                .isInstanceOf(UncategorizedMongoDbException.class)
                .hasMessageContaining("WriteConflict");

        assertThat(savedToken().getClubIds()).containsExactly("club-a", "club-b");
        assertThat(savedToken().getPendingClubIds()).containsExactly("club-b");
    }

    @Test
    void 반영_대기가_없는데_재시도_기한만_남은_문서는_정리한다() {
        studentFcmTokenRepository.requestSubscriptionSync(savedToken(), List.of(), List.of(),
                Instant.now().plusSeconds(3600));

        retryScheduler.retryPendingSubscriptions();

        assertSynced();
    }

    @Test
    void 탈퇴_전에_전송된_구독이_완료될_때까지_최종_해지를_보류한다() {
        var job = new StudentDeletionCleanup(STUDENT_ID, token, Set.of(club.getId()),
                Instant.now(), Instant.EPOCH);
        when(firebaseMessaging.unsubscribeFromTopicAsync(anyList(), anyString())).thenReturn(success());
        var attempted = new CompletableFuture<Boolean>();
        when(firebaseMessaging.subscribeToTopicAsync(anyList(), anyString())).thenAnswer(call -> {
            studentFcmTokenRepository.delete(savedToken());
            attempted.complete(topicCleanup.unsubscribe(job));
            return success();
        });

        subscribe(club.getId());

        assertThat(attempted).isCompletedWithValue(false);
        verify(firebaseMessaging, never()).unsubscribeFromTopicAsync(anyList(), anyString());
        assertThat(topicCleanup.unsubscribe(job)).isTrue();
        verify(firebaseMessaging).unsubscribeFromTopicAsync(eq(List.of(token)), anyString());
    }

    private void subscribe(String... clubIds) {
        studentFcmTokenService.subscribeClubs(STUDENT_ID, new ArrayList<>(List.of(clubIds)));
    }

    private StudentFcmToken savedToken() {
        return studentFcmTokenRepository.findByStudentId(STUDENT_ID).orElseThrow();
    }

    private void assertSynced(String... clubIds) {
        assertThat(savedToken().getClubIds()).containsExactly(clubIds);
        assertThat(savedToken().getPendingClubIds()).isEmpty();
        assertThat(savedToken().getSubscriptionRetryUntil()).isNull();
    }

    private ApiFuture<TopicManagementResponse> success() {
        return ApiFutures.immediateFuture(mock(TopicManagementResponse.class));
    }

    private ApiFuture<TopicManagementResponse> failure(String reason) {
        TopicManagementResponse.Error error = mock(TopicManagementResponse.Error.class);
        when(error.getReason()).thenReturn(reason);
        TopicManagementResponse response = mock(TopicManagementResponse.class);
        when(response.getFailureCount()).thenReturn(1);
        when(response.getErrors()).thenReturn(List.of(error));
        return ApiFutures.immediateFuture(response);
    }

    private void fcmSubscribeReturns(ApiFuture<TopicManagementResponse> future) {
        when(firebaseMessaging.subscribeToTopicAsync(anyList(), anyString())).thenReturn(future);
    }
}

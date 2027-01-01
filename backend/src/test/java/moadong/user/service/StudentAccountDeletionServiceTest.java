package moadong.user.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.google.api.core.ApiFutures;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.TopicManagementResponse;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import java.net.URL;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import moadong.fcm.entity.FcmToken;
import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.service.StudentTopicCleanup;
import moadong.fcm.util.FcmTopicResolver;
import moadong.feedback.entity.Feedback;
import moadong.feedback.entity.Letter;
import moadong.feedback.service.FeedbackImageService;
import moadong.global.config.MongoConfig;
import moadong.global.config.properties.AwsProperties;
import moadong.global.config.properties.FcmProperties;
import moadong.global.config.properties.ServerProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.media.dto.UploadUrlRequest;
import moadong.media.service.StudentImageUploadGuard;
import moadong.media.service.StudentProfileImageService;
import moadong.user.entity.StudentDeletionCleanup;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.entity.enums.UserStatus;
import moadong.user.repository.StudentUserRepository;
import moadong.util.annotations.TestTypeConstants;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.testcontainers.containers.MongoDBContainer;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.S3Object;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

@Tag(TestTypeConstants.INTEGRATION_TEST)
class StudentAccountDeletionServiceTest {
    private static final MongoDBContainer MONGO = new MongoDBContainer("mongo:7");
    private static final String ID = new ObjectId().toHexString();
    private static MongoClient client;
    private static MongoTemplate mongo;
    private static StudentAccountDeletionService service;

    private final FirebaseMessaging firebase = mock(FirebaseMessaging.class);
    private final S3Client storage = mock(S3Client.class);
    private StudentDeletionCleanupScheduler worker;

    @BeforeAll
    static void start() {
        MONGO.start();
        client = MongoClients.create(MONGO.getReplicaSetUrl());
        mongo = new MongoTemplate(client, "student_deletion_test");
        var properties = new ServerProperties(null, null, null, new ServerProperties.FileUrl(200, 10));
        var proxy = new ProxyFactory(new StudentAccountDeletionService(mongo, properties));
        var tx = new TransactionInterceptor();
        tx.setTransactionManager(new MongoConfig().transactionManager(mongo.getMongoDatabaseFactory()));
        tx.setTransactionAttributeSource(new AnnotationTransactionAttributeSource());
        proxy.addAdvice(tx);
        service = (StudentAccountDeletionService) proxy.getProxy();
    }

    @AfterAll
    static void stop() {
        if (client != null) client.close();
        MONGO.stop();
    }

    @BeforeEach
    void prepare() {
        var topics = new FcmTopicResolver();
        ReflectionTestUtils.setField(topics, "activeProfile", "test");
        var cleanup = new StudentTopicCleanup(mongo, firebase, topics, new FcmProperties(5),
                new MongoConfig().lockProvider(client));
        worker = new StudentDeletionCleanupScheduler(mongo, cleanup, storage,
                new AwsProperties(null, new AwsProperties.S3("bucket", null, null)));
        mongo.getDb().drop();
        mongo.insert(StudentUser.builder().id(ID).provider(SocialProvider.APPLE).socialId("subject").build());
        mongo.insert(StudentUser.builder().studentId(ID).currentFcmToken("phone").build());
        mongo.insert(StudentFcmToken.builder().studentId(ID).token("phone")
                .clubIds(List.of("one")).pendingClubIds(List.of("one", "two")).build());
        mongo.insert(FcmToken.builder().token("phone").clubIds(List.of("old")).build());
    }

    @Test
    void 계정과_기기와_개인_편지를_삭제하고_공용_편지와_다른_학생은_보존한다() {
        mongo.insert(StudentUser.builder().id("other").provider(SocialProvider.GOOGLE).socialId("other").build());
        mongo.insert(StudentFcmToken.builder().studentId("other").token("another").build());
        mongo.insert(FcmToken.builder().token("another").build());
        mongo.insert(Feedback.builder().studentId(ID).build());
        mongo.insert(Feedback.builder().studentId("other").build());
        mongo.insert(Letter.reply(ID, "first", "제목", "내용", "reply"));
        mongo.insert(Letter.reply("other", "second", "제목", "내용", "other"));
        mongo.insert(Letter.builder().id("broadcast").readStudentIds(Set.of(ID, "other")).build());

        service.delete(ID);

        assertThat(mongo.findAll(StudentUser.class)).extracting(StudentUser::getId).containsExactly("other");
        assertThat(mongo.findAll(StudentFcmToken.class)).extracting(StudentFcmToken::getToken).containsExactly("another");
        assertThat(mongo.findAll(FcmToken.class)).extracting(FcmToken::getToken).containsExactly("another");
        assertThat(mongo.findAll(Feedback.class)).extracting(Feedback::getStudentId).containsExactly("other");
        assertThat(mongo.findAll(Letter.class)).extracting(Letter::getRecipientStudentId)
                .containsExactlyInAnyOrder(null, "other");
        assertThat(mongo.findById("broadcast", Letter.class).getReadStudentIds()).containsExactly("other");
        assertThatThrownBy(() -> service.delete(ID)).isInstanceOf(RestApiException.class);
    }

    @Test
    void 기기_매핑이나_비활성_계정으로는_탈퇴할_수_없다() {
        mongo.insert(StudentUser.builder().id("inactive").provider(SocialProvider.GOOGLE)
                .socialId("inactive").status(UserStatus.FREEZE).build());
        var binding = mongo.findOne(query(where("studentId").is(ID)), StudentUser.class);
        assertThatThrownBy(() -> service.delete(binding.getId())).isInstanceOf(RestApiException.class);
        assertThatThrownBy(() -> service.delete("inactive")).isInstanceOf(RestApiException.class);
        assertThat(mongo.findAll(StudentUser.class)).hasSize(3);
    }

    @Test
    void 외부_정리_등록에_실패하면_계정과_기기도_삭제되지_않는다() {
        mongo.insert(new StudentDeletionCleanup(ID, null, Set.of(), Instant.now(), Instant.now()));
        assertThatThrownBy(() -> service.delete(ID)).isInstanceOf(DuplicateKeyException.class);
        assertThat(mongo.findAll(StudentUser.class)).hasSize(2);
        assertThat(mongo.findAll(StudentFcmToken.class)).hasSize(1);
        assertThat(mongo.findAll(FcmToken.class)).hasSize(1);
    }

    @Test
    void 토픽_해지_실패는_재시도하되_같은_기기에_새로_등록된_구독은_건드리지_않는다() {
        service.delete(ID);
        var success = mock(TopicManagementResponse.class);
        var failure = mock(TopicManagementResponse.class);
        when(failure.getFailureCount()).thenReturn(1);
        when(firebase.unsubscribeFromTopicAsync(eq(List.of("phone")), any()))
                .thenReturn(ApiFutures.immediateFuture(success));
        when(firebase.unsubscribeFromTopicAsync(List.of("phone"), "test_two"))
                .thenReturn(ApiFutures.immediateFuture(failure)).thenReturn(ApiFutures.immediateFuture(success));
        when(storage.listObjectsV2(any(ListObjectsV2Request.class))).thenReturn(ListObjectsV2Response.builder().build());

        worker.cleanup();
        assertThat(pending().token()).isEqualTo("phone");
        mongo.insert(StudentFcmToken.builder().studentId("other").token("phone").clubIds(List.of("one")).build());
        mongo.updateFirst(query(where("_id").is(ID)), new Update().set("nextAttemptAt", Instant.EPOCH),
                StudentDeletionCleanup.class);
        worker.cleanup();

        verify(firebase).unsubscribeFromTopicAsync(List.of("phone"), "test_one");
        verify(firebase, times(2)).unsubscribeFromTopicAsync(List.of("phone"), "test_two");
        verify(firebase, atLeastOnce()).unsubscribeFromTopicAsync(List.of("phone"), "test_old");
        assertThat(pending().token()).isNull();
        assertThat(pending().nextAttemptAt()).isEqualTo(pending().finalSweep());
    }

    @Test
    void 이미지_삭제를_재시도하고_업로드_URL_만료_후_학생_소유_경로만_다시_확인한다() {
        mongo.remove(query(where("studentId").is(ID)), StudentFcmToken.class);
        Instant beforeDeletion = Instant.now().truncatedTo(ChronoUnit.MILLIS);
        service.delete(ID);
        // 만료를 기록하기 전 발급된 URL도 기존 10분과 진행 중인 업로드 시간을 보장한다.
        assertThat(pending().finalSweep()).isAfterOrEqualTo(beforeDeletion.plus(70, ChronoUnit.MINUTES));
        String profile = "student-profiles/" + ID + "/";
        String feedback = "feedback/" + ID + "/";
        when(storage.listObjectsV2(any(ListObjectsV2Request.class)))
                .thenThrow(new IllegalStateException())
                .thenReturn(ListObjectsV2Response.builder().contents(
                        S3Object.builder().key(profile + "one.jpg").build(),
                        S3Object.builder().key(profile + "../other/private.jpg").build(),
                        S3Object.builder().key("feedback/other/private.jpg").build()).build(),
                        ListObjectsV2Response.builder().contents(S3Object.builder().key(feedback + "two.jpg").build()).build());
        worker.cleanup();
        assertThat(pending().nextAttemptAt()).isBefore(pending().finalSweep());
        mongo.updateFirst(query(where("_id").is(ID)), new Update().set("nextAttemptAt", Instant.EPOCH)
                .set("finalSweep", Instant.EPOCH), StudentDeletionCleanup.class);
        worker.cleanup();

        verify(storage).deleteObject(DeleteObjectRequest.builder().bucket("bucket").key(profile + "one.jpg").build());
        verify(storage).deleteObject(DeleteObjectRequest.builder().bucket("bucket").key(feedback + "two.jpg").build());
        verify(storage, times(2)).deleteObject(any(DeleteObjectRequest.class));
        assertThat(pending()).isNull();
    }

    @Test
    void 계정_문서가_없는_익명_설치도_피드백_이미지를_올릴_수_있다() throws Exception {
        var signer = mock(S3Presigner.class);
        var signed = signedUntil(Instant.now().plusSeconds(600));
        when(signer.presignPutObject(any(PutObjectPresignRequest.class))).thenReturn(signed);

        var results = feedbackImages(signer).createUploadUrls("11111111-1111-4111-8111-111111111111",
                List.of(new UploadUrlRequest("a.png", "image/png")), "127.0.0.1");

        assertThat(results).singleElement().satisfies(result -> assertThat(result.success()).isTrue());
    }

    @Test
    void 프로필_서명_중_탈퇴와_최종_정리가_끝나면_URL을_반환하지_않는다() {
        var signer = mock(S3Presigner.class);
        when(signer.presignPutObject(any(PutObjectPresignRequest.class))).thenAnswer(invocation -> {
            withdrawAndFinishCleanup();
            return signedUntil(Instant.now().plusSeconds(600));
        });

        assertThatThrownBy(() -> profileImages(signer).generateUploadUrl(ID, "a.png", "image/png"))
                .isInstanceOfSatisfying(RestApiException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.STUDENT_USER_NOT_FOUND));
        assertThat(mongo.findById(ID, StudentUser.class)).isNull();
    }

    @Test
    void 피드백_서명_중_탈퇴와_최종_정리가_끝나면_URL을_반환하지_않는다() {
        var signer = mock(S3Presigner.class);
        when(signer.presignPutObject(any(PutObjectPresignRequest.class))).thenAnswer(invocation -> {
            withdrawAndFinishCleanup();
            return signedUntil(Instant.now().plusSeconds(600));
        });

        var results = feedbackImages(signer).createUploadUrls(ID,
                List.of(new UploadUrlRequest("a.png", "image/png")), "127.0.0.1");
        assertThat(results).singleElement().satisfies(result -> {
            assertThat(result.success()).isFalse();
            assertThat(result.presignedUrl()).isNull();
            assertThat(result.failureReason()).isEqualTo(ErrorCode.STUDENT_USER_NOT_FOUND.getMessage());
        });
        assertThat(mongo.findById(ID, StudentUser.class)).isNull();
    }

    @Test
    void 나중에_발급된_URL의_만료가_더_빨라도_가장_늦은_만료와_진행_중인_PUT을_기다린다() throws Exception {
        mongo.remove(query(where("studentId").is(ID)), StudentFcmToken.class);
        var signer = mock(S3Presigner.class);
        Instant latestExpiry = Instant.now().truncatedTo(ChronoUnit.MILLIS).plusSeconds(1800);
        var first = signedUntil(latestExpiry);
        var second = signedUntil(latestExpiry.minusSeconds(600));
        when(signer.presignPutObject(any(PutObjectPresignRequest.class))).thenReturn(first, second);

        assertThat(profileImages(signer).generateUploadUrl(ID, "a.png", "image/png").success()).isTrue();
        assertThat(feedbackImages(signer).createUploadUrls(ID,
                List.of(new UploadUrlRequest("b.png", "image/png")), "127.0.0.1").get(0).success()).isTrue();
        service.delete(ID);
        when(storage.listObjectsV2(any(ListObjectsV2Request.class))).thenReturn(ListObjectsV2Response.builder().build());
        worker.cleanup();

        assertThat(pending().nextAttemptAt()).isEqualTo(latestExpiry.plus(1, ChronoUnit.HOURS));

        // 첫 정리 때 보이지 않던 PUT이 완료된 뒤 최종 정리 시각으로 진행한다.
        String key = "student-profiles/" + ID + "/late.png";
        when(storage.listObjectsV2(any(ListObjectsV2Request.class))).thenReturn(
                ListObjectsV2Response.builder().contents(S3Object.builder().key(key).build()).build(),
                ListObjectsV2Response.builder().build());
        mongo.updateFirst(query(where("_id").is(ID)), new Update().set("nextAttemptAt", Instant.EPOCH)
                .set("finalSweep", Instant.EPOCH), StudentDeletionCleanup.class);
        worker.cleanup();
        verify(storage).deleteObject(DeleteObjectRequest.builder().bucket("bucket").key(key).build());
        assertThat(pending()).isNull();
    }

    private void withdrawAndFinishCleanup() {
        mongo.remove(query(where("studentId").is(ID)), StudentFcmToken.class);
        service.delete(ID);
        mongo.updateFirst(query(where("_id").is(ID)), new Update().set("nextAttemptAt", Instant.EPOCH)
                .set("finalSweep", Instant.EPOCH), StudentDeletionCleanup.class);
        when(storage.listObjectsV2(any(ListObjectsV2Request.class))).thenReturn(ListObjectsV2Response.builder().build());
        worker.cleanup();
        assertThat(pending()).isNull();
    }

    private PresignedPutObjectRequest signedUntil(Instant expiration) throws Exception {
        var signed = mock(PresignedPutObjectRequest.class);
        when(signed.url()).thenReturn(new URL("https://r2.example.com/upload"));
        when(signed.expiration()).thenReturn(expiration);
        return signed;
    }

    private StudentProfileImageService profileImages(S3Presigner signer) {
        return new StudentProfileImageService(storage, signer,
                new AwsProperties(null, new AwsProperties.S3("bucket", null, "https://cdn.example.com")),
                new ServerProperties(null, null, null, new ServerProperties.FileUrl(200, 10)),
                mock(StudentUserRepository.class), new StudentImageUploadGuard(mongo));
    }

    private FeedbackImageService feedbackImages(S3Presigner signer) {
        return new FeedbackImageService(storage, signer,
                new AwsProperties(null, new AwsProperties.S3("bucket", null, "https://cdn.example.com")),
                new ServerProperties(null, null, null, new ServerProperties.FileUrl(200, 10)),
                mock(StringRedisTemplate.class), new StudentImageUploadGuard(mongo));
    }

    @Test
    void 기기만_해제한_경우_실패한_해지를_재시도하고_계정_이미지는_건드리지_않는다() {
        var task = mongo.insert(StudentDeletionCleanup.topicsOnly("other-phone", Set.of("A")));
        when(firebase.unsubscribeFromTopicAsync(eq(List.of("other-phone")), any()))
                .thenReturn(ApiFutures.immediateFailedFuture(new IllegalStateException("offline")))
                .thenReturn(ApiFutures.immediateFuture(mock(TopicManagementResponse.class)));

        worker.cleanupDetachedDevice(task);
        assertThat(mongo.findById(task.accountId(), StudentDeletionCleanup.class).token()).isEqualTo("other-phone");
        mongo.updateFirst(query(where("_id").is(task.accountId())), new Update().set("nextAttemptAt", Instant.EPOCH),
                StudentDeletionCleanup.class);
        worker.cleanup();

        assertThat(mongo.findById(task.accountId(), StudentDeletionCleanup.class)).isNull();
        verify(firebase, times(2)).unsubscribeFromTopicAsync(eq(List.of("other-phone")), any());
        verifyNoInteractions(storage);
    }

    private StudentDeletionCleanup pending() {
        return mongo.findById(ID, StudentDeletionCleanup.class);
    }
}

package moadong.media.service;

import moadong.global.config.properties.AwsProperties;
import moadong.global.config.properties.ServerProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.entity.StudentUser;
import moadong.user.repository.StudentUserRepository;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.unit.DataSize;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@UnitTest
@ExtendWith(MockitoExtension.class)
class StudentProfileImageServiceTest {

    private static final String CDN = "https://cdn.example.com";
    private static final String STUDENT_ID = "student-1";
    private static final String KEY = "student-profiles/" + STUDENT_ID + "/abc123.png";
    private static final String IMAGE_URL = CDN + "/" + KEY;

    @Mock
    private S3Client s3Client;

    @Mock
    private S3Presigner s3Presigner;

    @Mock
    private AwsProperties awsProperties;

    @Mock
    private ServerProperties serverProperties;

    @Mock
    private StudentUserRepository studentUserRepository;

    @InjectMocks
    private StudentProfileImageService studentProfileImageService;

    @BeforeEach
    void setUp() {
        lenient().when(awsProperties.s3()).thenReturn(new AwsProperties.S3("moadong-dev", "https://r2.example.com", CDN));
        lenient().when(serverProperties.fileUrl()).thenReturn(new ServerProperties.FileUrl(200, 10));
        lenient().when(serverProperties.image()).thenReturn(new ServerProperties.Image(DataSize.ofMegabytes(10)));
        // @PostConstruct는 단위 테스트에서 호출되지 않는다.
        ReflectionTestUtils.invokeMethod(studentProfileImageService, "init");
    }

    @Test
    void 허용된_Content_Type으로_올라온_이미지는_검증을_통과한다() {
        givenStoredObject("image/png", 1024L);

        studentProfileImageService.validateImageUrl(STUDENT_ID, IMAGE_URL);

        verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
    }

    // 서명 검증을 거치지 않았거나 수정 전에 올라온 객체도 저장 Content-Type으로 서빙된다.
    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"text/html", "image/svg+xml"})
    void 저장된_Content_Type이_허용목록_밖이면_거부하고_R2에서_지운다(String storedContentType) {
        givenStoredObject(storedContentType, 1024L);

        RestApiException exception = assertThrows(RestApiException.class,
                () -> studentProfileImageService.validateImageUrl(STUDENT_ID, IMAGE_URL));

        assertEquals(ErrorCode.UNSUPPORTED_FILE_TYPE, exception.getErrorCode());
        ArgumentCaptor<DeleteObjectRequest> captor = ArgumentCaptor.forClass(DeleteObjectRequest.class);
        verify(s3Client).deleteObject(captor.capture());
        assertEquals(KEY, captor.getValue().key());
    }

    @Test
    void 허용목록_밖의_이미지로는_프로필을_바꾸지_않는다() {
        StudentUser student = mock(StudentUser.class);
        when(studentUserRepository.findById(STUDENT_ID)).thenReturn(Optional.of(student));
        givenStoredObject("text/html", 1024L);

        assertThrows(RestApiException.class,
                () -> studentProfileImageService.completeImageUpload(STUDENT_ID, IMAGE_URL));

        verify(student, never()).updateProfileImage(any());
        verify(studentUserRepository, never()).save(any());
    }

    @Test
    void 상한을_넘는_이미지는_거부하고_R2에서_지운다() {
        givenStoredObject("image/png", DataSize.ofMegabytes(10).toBytes() + 1);

        RestApiException exception = assertThrows(RestApiException.class,
                () -> studentProfileImageService.validateImageUrl(STUDENT_ID, IMAGE_URL));

        assertEquals(ErrorCode.FILE_TOO_LARGE, exception.getErrorCode());
        verify(s3Client).deleteObject(any(DeleteObjectRequest.class));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 프로필_교체와_삭제는_커밋_후에만_기존_이미지를_지운다(boolean replace) {
        var student = StudentUser.builder().id(STUDENT_ID).build();
        student.updateProfileImage(IMAGE_URL);
        when(studentUserRepository.findById(STUDENT_ID)).thenReturn(Optional.of(student));
        TransactionSynchronizationManager.initSynchronization();
        try {
            if (replace) {
                givenStoredObject("image/png", 1024L);
                studentProfileImageService.completeImageUpload(STUDENT_ID, IMAGE_URL + ".png");
            } else {
                studentProfileImageService.deleteProfileImage(STUDENT_ID);
            }
            verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            verify(s3Client).deleteObject(DeleteObjectRequest.builder().bucket("moadong-dev").key(KEY).build());
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    private void givenStoredObject(String contentType, long contentLength) {
        when(s3Client.headObject(any(HeadObjectRequest.class)))
                .thenReturn(HeadObjectResponse.builder()
                        .contentType(contentType)
                        .contentLength(contentLength)
                        .build());
    }
}

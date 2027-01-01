package moadong.media.service;

import static moadong.media.util.ClubImageUtil.isImageExtension;

import jakarta.annotation.PostConstruct;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.global.config.properties.AwsProperties;
import moadong.global.config.properties.ServerProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.RandomStringUtil;
import moadong.media.dto.PresignedUploadResponse;
import moadong.user.entity.StudentUser;
import moadong.user.repository.StudentUserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

@Slf4j
@Service
@RequiredArgsConstructor
public class StudentProfileImageService {

    private static final String KEY_PREFIX = "student-profiles/";
    private static final Pattern ALLOWED_CONTENT_TYPE = Pattern.compile("^image/(jpeg|jpg|png|gif|bmp|webp)$");

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;
    private final AwsProperties awsProperties;
    private final ServerProperties serverProperties;
    private final StudentUserRepository studentUserRepository;
    private final StudentImageUploadGuard uploadGuard;

    private String normalizedViewEndpoint;

    @PostConstruct
    private void init() {
        String viewEndpoint = awsProperties.s3().viewEndpoint();
        if (viewEndpoint == null || viewEndpoint.isEmpty()) {
            throw new IllegalStateException("cloud.aws.s3.view-endpoint must be configured");
        }
        normalizedViewEndpoint = viewEndpoint.replaceAll("/+$", "");
    }

    public PresignedUploadResponse generateUploadUrl(String studentId, String fileName, String contentType) {
        if (fileName == null || fileName.isEmpty() || !isImageExtension(fileName)) {
            throw new RestApiException(ErrorCode.UNSUPPORTED_FILE_TYPE);
        }

        String extension = fileName.contains(".")
                ? fileName.substring(fileName.lastIndexOf("."))
                : "";
        String key = KEY_PREFIX + studentId + "/" + RandomStringUtil.generateRandomString(10) + extension;

        PutObjectRequest putObjectRequest = PutObjectRequest.builder()
                .bucket(awsProperties.s3().bucket())
                .key(key)
                .contentType(contentType)
                .build();

        PutObjectPresignRequest presignRequest = PutObjectPresignRequest.builder()
                .signatureDuration(Duration.ofMinutes(serverProperties.fileUrl().expirationTime()))
                .putObjectRequest(putObjectRequest)
                .build();

        PresignedPutObjectRequest presignedRequest = s3Presigner.presignPutObject(presignRequest);
        uploadGuard.recordExpiration(studentId, presignedRequest.expiration());
        String finalUrl = normalizedViewEndpoint + "/" + key;

        Map<String, String> requiredHeaders = new HashMap<>();
        requiredHeaders.put("Content-Type", contentType);

        return new PresignedUploadResponse(presignedRequest.url().toString(), finalUrl, requiredHeaders, true, null);
    }

    public void validateImageUrl(String studentId, String imageUrl) {
        if (imageUrl == null || imageUrl.length() > serverProperties.fileUrl().maxLength()) {
            throw new RestApiException(ErrorCode.INVALID_FILE_URL);
        }

        String key = extractKeyOrNull(imageUrl);
        String expectedPrefix = KEY_PREFIX + studentId + "/";
        if (key == null || !key.startsWith(expectedPrefix)) {
            throw new RestApiException(ErrorCode.INVALID_FILE_URL);
        }

        try {
            HeadObjectRequest headReq = HeadObjectRequest.builder()
                    .bucket(awsProperties.s3().bucket())
                    .key(key)
                    .build();
            HeadObjectResponse head = s3Client.headObject(headReq);
            // 저장된 Content-Type이 그대로 CDN 응답 헤더가 된다. 서명 시점 검증 이전에 올라온 객체가
            // 프로필에 붙는 것을 막는다.
            if (head.contentType() == null || !ALLOWED_CONTENT_TYPE.matcher(head.contentType()).matches()) {
                deleteQuietly(key);
                throw new RestApiException(ErrorCode.UNSUPPORTED_FILE_TYPE);
            }
            long contentLength = head.contentLength();
            if (contentLength > serverProperties.image().maxSize().toBytes()) {
                deleteQuietly(key);
                throw new RestApiException(ErrorCode.FILE_TOO_LARGE);
            }
        } catch (NoSuchKeyException e) {
            throw new RestApiException(ErrorCode.FILE_NOT_FOUND);
        } catch (S3Exception e) {
            throw new RestApiException(ErrorCode.IMAGE_UPLOAD_FAILED);
        }
    }

    @Transactional
    public void completeImageUpload(String studentId, String imageUrl) {
        StudentUser student = studentUserRepository.findById(studentId)
                .orElseThrow(() -> new RestApiException(ErrorCode.STUDENT_USER_NOT_FOUND));
        String oldImageUrl = student.getProfileImageUrl();

        validateImageUrl(studentId, imageUrl);
        student.updateProfileImage(imageUrl);
        studentUserRepository.save(student);

        if (!imageUrl.equals(oldImageUrl)) {
            deleteAfterCommit(oldImageUrl);
        }
    }

    @Transactional
    public void deleteProfileImage(String studentId) {
        StudentUser student = studentUserRepository.findById(studentId)
                .orElseThrow(() -> new RestApiException(ErrorCode.STUDENT_USER_NOT_FOUND));

        String oldImageUrl = student.getProfileImageUrl();
        student.updateProfileImage(null);
        studentUserRepository.save(student);

        deleteAfterCommit(oldImageUrl);
    }

    private void deleteAfterCommit(String imageUrl) {
        if (imageUrl == null) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                deleteImageQuietly(imageUrl);
            }
        });
    }

    public void deleteImageQuietly(String imageUrl) {
        if (imageUrl == null || imageUrl.isEmpty()) {
            return;
        }
        String key = extractKeyOrNull(imageUrl);
        if (key == null) {
            log.warn("deleteImageQuietly: invalid imageUrl format: {}", imageUrl);
            return;
        }
        deleteQuietly(key);
    }

    private void deleteQuietly(String key) {
        try {
            s3Client.deleteObject(DeleteObjectRequest.builder()
                    .bucket(awsProperties.s3().bucket())
                    .key(key)
                    .build());
        } catch (Exception e) {
            log.warn("Failed to delete student profile image from S3: key={}, error={}", key, e.getMessage());
        }
    }

    private String extractKeyOrNull(String imageUrl) {
        String prefix = normalizedViewEndpoint + "/";
        if (imageUrl == null || !imageUrl.startsWith(prefix)) {
            return null;
        }
        return imageUrl.substring(prefix.length());
    }
}

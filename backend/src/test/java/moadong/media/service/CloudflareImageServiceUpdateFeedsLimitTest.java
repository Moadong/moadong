package moadong.media.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import moadong.club.entity.Club;
import moadong.club.entity.ClubRecruitmentInformation;
import moadong.club.repository.ClubRepository;
import moadong.global.config.properties.AwsProperties;
import moadong.global.config.properties.ServerProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.util.annotations.UnitTest;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.util.unit.DataSize;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

@ExtendWith(MockitoExtension.class)
@UnitTest
class CloudflareImageServiceUpdateFeedsLimitTest {

	@Spy
	@InjectMocks
	private CloudflareImageService cloudflareImageService;

	@Mock
	private ClubRepository clubRepository;

	@Mock
	private S3Client s3Client;

	@Mock
	private S3Presigner s3Presigner;

	@Mock
	private AwsProperties awsProperties;

	@Mock
	private ServerProperties serverProperties;

	@Mock
	private AwsProperties.S3 awsS3;

	@Mock
	private ServerProperties.Feed feedProperties;

	private final int MAX_FEED_COUNT = 15;

	private Club club;
	private ObjectId objectId;

	@BeforeEach
	void setUp() {
		// Properties Mock 설정
		lenient().when(awsProperties.s3()).thenReturn(awsS3);
		lenient().when(awsS3.viewEndpoint()).thenReturn("https://cdn.example.com/");
		
		lenient().when(serverProperties.feed()).thenReturn(feedProperties);
		lenient().when(feedProperties.maxCount()).thenReturn(MAX_FEED_COUNT);

		// init 메서드 호출을 통해 normalizedViewEndpoint 초기화
		ReflectionTestUtils.invokeMethod(cloudflareImageService, "init");

		ClubRecruitmentInformation info = ClubRecruitmentInformation.builder()
			.feedImages(List.of())
			.build();
		club = Club.builder().userId("").clubRecruitmentInformation(info).build();
		objectId = new ObjectId();
	}

	@Test
	void MAX_FEED_COUNT_이상의_피드를_업로드하면_TOO_MANY_FILES를_반환한다() {
		// given
		List<String> tooMany = Arrays.asList(new String[MAX_FEED_COUNT + 1]);
		ClubRecruitmentInformation info = ClubRecruitmentInformation.builder()
				.feedImages(java.util.Collections.emptyList())
				.build();
		club = Club.builder().userId("").clubRecruitmentInformation(info).build();

		// when
		when(clubRepository.findClubById(any())).thenReturn(Optional.of(club));

		// then
		RestApiException exception = assertThrows(RestApiException.class,
				() -> cloudflareImageService.updateFeeds(objectId.toHexString(), "", tooMany));
		assertEquals(ErrorCode.TOO_MANY_FILES, exception.getErrorCode());
	}

	@Test
	void 이미_저장된_피드가_용량_한도를_넘어도_저장할_때_R2에서_지우지_않는다() {
		// given
		String clubId = objectId.toHexString();
		String existingKey = clubId + "/feed/existingBig.webp";
		String newKey = clubId + "/feed/newSmall.jpg";
		String existingUrl = "https://cdn.example.com/" + existingKey;
		String newUrl = "https://cdn.example.com/" + newKey;
		givenClubWithFeeds(clubId, List.of(existingUrl));
		givenObjectSizes(java.util.Map.of(existingKey, MAX_IMAGE_BYTES + 1, newKey, 1_000L));

		// when
		cloudflareImageService.updateFeeds(clubId, "", List.of(existingUrl, newUrl));

		// then
		verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
		ArgumentCaptor<HeadObjectRequest> headCaptor = ArgumentCaptor.forClass(HeadObjectRequest.class);
		verify(s3Client).headObject(headCaptor.capture());
		assertEquals(newKey, headCaptor.getValue().key());
		assertEquals(List.of(existingUrl, newUrl), club.getClubRecruitmentInformation().getFeedImages());
		verify(clubRepository).save(club);
	}

	@Test
	void 새로_추가한_피드가_용량_한도를_넘으면_그_파일을_지우고_FILE_TOO_LARGE를_반환한다() {
		// given
		String clubId = objectId.toHexString();
		String newKey = clubId + "/feed/newBig.jpg";
		String newUrl = "https://cdn.example.com/" + newKey;
		givenClubWithFeeds(clubId, List.of());
		givenObjectSizes(java.util.Map.of(newKey, MAX_IMAGE_BYTES + 1));

		// when
		RestApiException exception = assertThrows(RestApiException.class,
				() -> cloudflareImageService.updateFeeds(clubId, "", List.of(newUrl)));

		// then
		assertEquals(ErrorCode.FILE_TOO_LARGE, exception.getErrorCode());
		ArgumentCaptor<DeleteObjectRequest> deleteCaptor = ArgumentCaptor.forClass(DeleteObjectRequest.class);
		verify(s3Client).deleteObject(deleteCaptor.capture());
		assertEquals(newKey, deleteCaptor.getValue().key());
		verify(clubRepository, never()).save(any());
	}

	@Test
	void 기존_피드에서_뺀_사진만_지우고_남긴_큰_사진은_지우지_않는다() {
		// given
		String clubId = objectId.toHexString();
		String keepBigKey = clubId + "/feed/keepBig.webp";
		String dropKey = clubId + "/feed/drop.jpg";
		String keepBigUrl = "https://cdn.example.com/" + keepBigKey;
		String dropUrl = "https://cdn.example.com/" + dropKey;
		givenClubWithFeeds(clubId, List.of(keepBigUrl, dropUrl));
		givenObjectSizes(java.util.Map.of());

		// when
		cloudflareImageService.updateFeeds(clubId, "", List.of(keepBigUrl));

		// then
		verify(s3Client, never()).headObject(any(HeadObjectRequest.class));
		ArgumentCaptor<DeleteObjectRequest> deleteCaptor = ArgumentCaptor.forClass(DeleteObjectRequest.class);
		verify(s3Client).deleteObject(deleteCaptor.capture());
		assertEquals(dropKey, deleteCaptor.getValue().key());
		assertEquals(List.of(keepBigUrl), club.getClubRecruitmentInformation().getFeedImages());
	}

	private static final long MAX_IMAGE_BYTES = DataSize.ofMegabytes(10).toBytes();

	private void givenClubWithFeeds(String clubId, List<String> feeds) {
		ClubRecruitmentInformation info = ClubRecruitmentInformation.builder()
				.feedImages(feeds)
				.build();
		club = Club.builder().userId("").clubRecruitmentInformation(info).build();
		ReflectionTestUtils.setField(club, "id", clubId);
		when(clubRepository.findClubById(any())).thenReturn(Optional.of(club));
		lenient().when(serverProperties.fileUrl()).thenReturn(new ServerProperties.FileUrl(200, 10));
		lenient().when(serverProperties.image()).thenReturn(new ServerProperties.Image(DataSize.ofBytes(MAX_IMAGE_BYTES)));
		lenient().when(awsS3.bucket()).thenReturn("bucket");
	}

	private void givenObjectSizes(java.util.Map<String, Long> sizes) {
		lenient().when(s3Client.headObject(any(HeadObjectRequest.class))).thenAnswer(invocation -> {
			HeadObjectRequest request = invocation.getArgument(0);
			Long size = sizes.get(request.key());
			if (size == null) {
				throw new AssertionError("unexpected HEAD: " + request.key());
			}
			return HeadObjectResponse.builder().contentLength(size).build();
		});
	}
}

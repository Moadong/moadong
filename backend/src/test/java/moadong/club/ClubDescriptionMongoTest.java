package moadong.club;

import static java.util.concurrent.TimeUnit.SECONDS;
import static moadong.fixture.ClubDescriptionFixture.*;
import static moadong.club.ClubDescriptionMvc.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mongodb.MongoException;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.stream.Stream;
import moadong.analytics.service.ClubAnalyticsRecordService;
import moadong.club.entity.Club;
import moadong.club.enums.ClubRecruitmentStatus;
import moadong.club.enums.ClubState;
import moadong.club.enums.SemesterTerm;
import moadong.club.payload.dto.ClubAwardDto;
import moadong.club.payload.dto.ClubDescriptionDto;
import moadong.club.payload.dto.ClubIdealCandidateDto;
import moadong.club.payload.dto.FaqDto;
import moadong.club.payload.request.ClubInfoRequest;
import moadong.club.payload.request.ClubRecruitmentInfoUpdateRequest;
import moadong.club.repository.ClubDetailRepository;
import moadong.club.repository.ClubRepository;
import moadong.club.repository.ClubSearchRepository;
import moadong.club.service.ClubProfileService;
import moadong.club.util.ClubNotificationPayloadFactory;
import moadong.club.util.RecruitmentStateCalculator;
import moadong.club.util.RecruitmentStateNotificationBuilder;
import moadong.fcm.port.PushNotificationPort;
import moadong.fcm.util.FcmTopicResolver;
import moadong.fixture.UserFixture;
import moadong.global.config.MongoConfig;
import moadong.global.config.properties.AppProperties;
import moadong.user.entity.User;
import moadong.user.entity.enums.UserRole;
import moadong.user.payload.CustomUserDetails;
import moadong.user.payload.request.DevRegisterRequest;
import moadong.user.payload.request.UserRegisterRequest;
import moadong.user.repository.UserRepository;
import moadong.user.service.UserCommandService;
import moadong.util.annotations.TestTypeConstants;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.javers.core.Javers;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.mongodb.UncategorizedMongoDbException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.repository.support.MongoRepositoryFactory;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.utility.DockerImageName;

@Tag(TestTypeConstants.INTEGRATION_TEST)
class ClubDescriptionMongoTest {
    private static final MongoDBContainer MONGO = new MongoDBContainer(DockerImageName.parse("mongo:7"));
    private static MongoClient client;
    private static MongoTemplate template;
    private static ClubRepository repository;

    private final Javers javers = mock(Javers.class);
    private final PushNotificationPort push = mock(PushNotificationPort.class);
    private ClubRepository calls;
    private ClubProfileService service;
    private ClubDescriptionMvc mvc;

    // 애플리케이션 설정 및 재사용 DB를 거치지 않고 이 컨테이너에만 연결한다.
    @BeforeAll
    static void startMongo() {
        MONGO.start();
        assertThat(MONGO.getHost()).isIn("localhost", "127.0.0.1", "::1");
        client = MongoClients.create(MONGO.getReplicaSetUrl());
        template = new MongoTemplate(client, "club_description_test");
        repository = new MongoRepositoryFactory(template).getRepository(ClubRepository.class);
    }

    @AfterAll
    static void stopMongo() {
        if (client != null) {
            client.close();
        }
        MONGO.stop();
    }

    @BeforeEach
    void setUp() {
        repository.deleteAll();
        calls = mock(ClubRepository.class, delegatesTo(repository));
        service = new ClubProfileService(calls, new ClubDetailRepository(template),
                new RecruitmentStateCalculator(),
                new RecruitmentStateNotificationBuilder(new ClubNotificationPayloadFactory(new FcmTopicResolver())),
                push,
                javers, null, mock(ClubAnalyticsRecordService.class));

        var transactions = new TransactionInterceptor();
        transactions.setTransactionManager(new MongoConfig().transactionManager(template.getMongoDatabaseFactory()));
        transactions.setTransactionAttributeSource(new AnnotationTransactionAttributeSource());
        var proxy = new ProxyFactory(service);
        proxy.addAdvice(transactions);
        mvc = new ClubDescriptionMvc((ClubProfileService) proxy.getProxy());
    }

    @Nested
    class OwnerSaveTarget {
        private static final String RECRUITMENT = "/api/club/description";
        private static final String SECOND_OWNER = "second-owner";
        private static final String LONG_INTRO = " 기존 원문🙂\n".repeat(100);
        private Club edited;
        private Club other;
        private ClubDescriptionMvc switched;

        @BeforeEach
        void openAsFirstOwner() {
            edited = repository.save(existing(intro(LONG_INTRO)));
            var second = existing(intro("두 번째 원문"));
            other = repository.save(new Club(new ObjectId().toHexString(), "두 번째 동아리",
                    second.getCategory(), second.getDivision(), second.getState(), SECOND_OWNER,
                    second.getSocialLinks(), second.getClubRecruitmentInformation(), second.getClubDescription(),
                    null, null));
            assertThat(other.getVersion()).isEqualTo(edited.getVersion());
            switched = mvc.as(UserFixture.createUserDetails(SECOND_OWNER));
        }

        private ObjectNode draft(String path) throws Exception {
            String field = PROFILE.equals(path) ? "introduction" : "recruitmentTarget";
            return patch(readVersion(edited), Map.of(field, "첫 번째 동아리의 수정"));
        }

        private ObjectNode legacyPut(String path) {
            if (PROFILE.equals(path)) {
                ObjectNode body = JSON.valueToTree(request(intro("첫 번째 동아리의 수정")));
                // 중복 이름 검사가 대상 불일치를 가리지 않도록 새 이름을 보낸다.
                return body.put("name", "수정된 이름");
            }
            return JSON.createObjectNode().put("recruitmentTarget", "첫 번째 동아리의 수정")
                    .put("recruitmentStart", "2020-01-01T00:00:00Z")
                    .put("recruitmentEnd", "2999-01-01T00:00:00Z")
                    .put("sendNotification", true);
        }

        @ParameterizedTest(name = "계정 전환 후 같은 버전의 PATCH 차단 {0}")
        @ValueSource(strings = {PROFILE, RECRUITMENT})
        void 같은_버전이어도_다른_동아리에_저장하지_않는다(String path) throws Exception {
            var body = draft(path).put("expectedClubId", edited.getId());
            assertRejected(switched.patch(path, edited.getId(), body), "600-23");
        }

        @ParameterizedTest(name = "계정 전환 후 버전 충돌보다 대상 불일치 우선 {0}")
        @ValueSource(strings = {PROFILE, RECRUITMENT})
        void 다른_동아리의_버전이_다르면_재적용_대상으로_안내하지_않는다(String path) throws Exception {
            var body = draft(path).put("expectedClubId", edited.getId());
            other = repository.save(other);
            assertThat(other.getVersion()).isNotEqualTo(edited.getVersion());
            assertRejected(switched.patch(path, edited.getId(), body), "600-23");
        }

        @ParameterizedTest(name = "계정 전환 후 기존 PUT의 id 대조 {0}")
        @ValueSource(strings = {PROFILE, RECRUITMENT})
        void 기존_PUT의_id가_다른_동아리이면_저장하지_않는다(String path) throws Exception {
            var body = legacyPut(path).put("id", edited.getId());
            assertRejected(switched.update(path, edited.getId(), body), "600-23");
        }

        private void assertRejected(MvcResult result, String code) throws Exception {
            assertAll(
                    () -> assertThat(status(result)).isEqualTo(409),
                    () -> assertThat(reload(edited)).usingRecursiveComparison().isEqualTo(edited),
                    () -> assertThat(reload(other)).usingRecursiveComparison().isEqualTo(other),
                    () -> verify(calls, never()).save(any()),
                    () -> verifyNoInteractions(javers, push));
            var response = JSON.readTree(result.getResponse().getContentAsByteArray());
            assertThat(response.path("statuscode").asText()).isEqualTo(code);
            assertThat(response.toString()).doesNotContain(edited.getId(), other.getId());
        }

        @ParameterizedTest(name = "같은 계정의 최신 PATCH 허용 {0}")
        @ValueSource(strings = {PROFILE, RECRUITMENT})
        void 같은_동아리와_조회_버전이면_변경을_저장한다(String path) throws Exception {
            var body = draft(path).put("expectedClubId", edited.getId());
            var response = mvc.patch(path, edited.getId(), body);
            assertThat(status(response)).isEqualTo(200);
            var saved = reload(edited);
            assertThat(saved.getVersion()).isEqualTo(edited.getVersion() + 1);
            assertThat(saved.getClubDescription().getIntroDescription()).isEqualTo(LONG_INTRO);
            var info = saved.getClubRecruitmentInformation();
            assertThat(PROFILE.equals(path) ? info.getIntroduction() : info.getRecruitmentTarget())
                    .isEqualTo("첫 번째 동아리의 수정");
            assertThat(reload(other)).usingRecursiveComparison().isEqualTo(other);
        }

        @ParameterizedTest(name = "같은 계정의 이전 버전은 일반 충돌 유지 {0}")
        @ValueSource(strings = {PROFILE, RECRUITMENT})
        void 같은_동아리에서만_버전_충돌을_반환한다(String path) throws Exception {
            var body = draft(path).put("expectedClubId", edited.getId());
            edited = repository.save(edited);
            assertRejected(mvc.patch(path, edited.getId(), body), "100-1");
        }

        @ParameterizedTest(name = "대상 식별자가 없는 구버전 PATCH 호환 {0}")
        @ValueSource(strings = {PROFILE, RECRUITMENT})
        void 기존_PATCH는_전환_기간에_그대로_저장한다(String path) throws Exception {
            var response = mvc.patch(path, edited.getId(), draft(path));
            assertThat(status(response)).isEqualTo(200);
            assertThat(reload(edited).getVersion()).isEqualTo(edited.getVersion() + 1);
            assertThat(reload(other)).usingRecursiveComparison().isEqualTo(other);
        }

        @ParameterizedTest(name = "기존 PUT 호환 {0}, id 포함 여부 {1}")
        @CsvSource({PROFILE + ", true", PROFILE + ", false", RECRUITMENT + ", true", RECRUITMENT + ", false"})
        void 기존_PUT의_id가_일치하거나_생략되면_저장한다(String path, boolean withId) throws Exception {
            var body = legacyPut(path);
            if (withId) {
                body.put("id", edited.getId());
            }
            assertThat(status(mvc.update(path, edited.getId(), body))).isEqualTo(200);
            assertThat(reload(edited).getVersion()).isEqualTo(edited.getVersion() + 1);
            assertThat(reload(other)).usingRecursiveComparison().isEqualTo(other);
        }
    }

    @Nested
    class RecruitmentInfo {
        private static final String OWNER = "/api/club/description";
        private static final String PORTAL = "/api/admin/club/{clubId}/description";
        private static final String URL = "https://example.org/apply";
        private static final String START = "2030-03-01T00:00:00Z";
        private static final String END = "2030-03-10T00:00:00Z";
        private static final String EXTENDED = "2030-03-17T00:00:00Z";
        private Club saved;
        private ClubDescriptionMvc operator;

        @BeforeEach
        void prepareRecruitment() {
            var club = existing(intro("소개"));
            club.getClubRecruitmentInformation().updateDescription(new ClubRecruitmentInfoUpdateRequest(
                    Instant.parse(START), Instant.parse(END), "신입생", URL, false));
            saved = repository.save(club);
            operator = mvc.as(new CustomUserDetails(User.builder()
                    .id("operator").userId("operator").role(UserRole.DEVELOPER).build()));
        }

        // 각 화면을 저장 전에 열어 둔다. 현행 PUT은 조회한 버전을 전송하지 않는다.
        private ObjectNode openForm(String path) throws Exception {
            var result = mvc.detail(saved.getId());
            assertThat(status(result)).isEqualTo(200);
            var detail = JSON.readTree(result.getResponse().getContentAsByteArray()).at("/data/club");
            assertThat(detail.required("version").longValue()).isEqualTo(saved.getVersion());
            assertThat(detail.required("recruitmentStart").asText()).isEqualTo("2030.03.01 09:00");
            assertThat(detail.required("recruitmentEnd").asText()).isEqualTo("2030.03.10 09:00");
            assertThat(detail.required("externalApplicationUrl").asText()).isEqualTo(URL);
            var form = JSON.createObjectNode().put("recruitmentStart", START).put("recruitmentEnd", END)
                    .put("recruitmentTarget", detail.required("recruitmentTarget").asText());
            return PORTAL.equals(path) ? form.put("externalApplicationUrl", URL) : form.put("id", saved.getId());
        }

        private void submit(String path, ObjectNode form) throws Exception {
            var editor = PORTAL.equals(path) ? operator : mvc;
            assertThat(status(editor.update(path, saved.getId(), form))).isEqualTo(200);
        }

        @Test
        void 모집정보_탭에서_대상만_수정해도_생략한_외부_지원_URL은_유지된다() throws Exception {
            submit(OWNER, openForm(OWNER).put("recruitmentTarget", "전 학년"));

            var info = reload(saved).getClubRecruitmentInformation();
            assertThat(info.getRecruitmentTarget()).isEqualTo("전 학년");
            assertThat(info.getExternalApplicationUrl()).isEqualTo(URL);
        }

        @Test
        void 기간_변경_모달에서_종료일만_연장해도_대상과_외부_지원_URL은_유지된다() throws Exception {
            submit(OWNER, openForm(OWNER).put("recruitmentEnd", EXTENDED));

            var info = reload(saved).getClubRecruitmentInformation();
            assertThat(info.getRecruitmentEnd().toInstant()).isEqualTo(Instant.parse(EXTENDED));
            assertThat(info.getRecruitmentTarget()).isEqualTo("신입생");
            assertThat(info.getExternalApplicationUrl()).isEqualTo(URL);
        }

        @ParameterizedTest(name = "{0}에서 대상을 바꾼 뒤 이전 화면에서 기간 연장")
        @ValueSource(strings = {OWNER, PORTAL})
        void 이전_모달에서_종료일을_연장해도_먼저_수정한_모집_대상이_유지된다(String first) throws Exception {
            var targetForm = openForm(first);
            long version = readVersion(saved);
            submit(first, targetForm.put("recruitmentTarget", "전 학년"));
            assertThat(reload(saved).getClubRecruitmentInformation().getRecruitmentTarget()).isEqualTo("전 학년");

            conflictAndRetry(mvc, OWNER, version, Map.of("recruitmentStart", START, "recruitmentEnd", EXTENDED));
            var info = reload(saved).getClubRecruitmentInformation();
            assertThat(info.getRecruitmentEnd().toInstant()).isEqualTo(Instant.parse(EXTENDED));
            assertThat(info.getRecruitmentTarget()).isEqualTo("전 학년");
        }

        @Test
        void 이전_운영자_포털에서_대상을_수정해도_관리자가_연장한_기간이_유지된다() throws Exception {
            var periodForm = openForm(OWNER);
            long version = readVersion(saved);
            submit(OWNER, periodForm.put("recruitmentEnd", EXTENDED));
            assertThat(reload(saved).getClubRecruitmentInformation().getRecruitmentEnd().toInstant())
                    .isEqualTo(Instant.parse(EXTENDED));

            conflictAndRetry(operator, PORTAL, version, Map.of("recruitmentTarget", "전 학년"));
            var info = reload(saved).getClubRecruitmentInformation();
            assertThat(info.getRecruitmentTarget()).isEqualTo("전 학년");
            assertThat(info.getRecruitmentEnd().toInstant()).isEqualTo(Instant.parse(EXTENDED));
        }

        private void conflictAndRetry(ClubDescriptionMvc editor, String path, long version, Object changes)
                throws Exception {
            Club latest = reload(saved);
            assertStaleWriteRejected(latest, editor.patch(path, saved.getId(), patch(version, changes)));
            verifyNoInteractions(push);

            var retry = editor.patch(path, saved.getId(), patch(readVersion(saved), changes));
            assertThat(status(retry)).isEqualTo(200);
            var response = JSON.readTree(retry.getResponse().getContentAsByteArray()).at("/data/club");
            assertThat(response.required("version").longValue()).isEqualTo(version + 2);
            assertThat(response.required("externalApplicationUrl").asText()).isEqualTo(URL);
            assertThat(response.required("recruitmentTarget").asText()).isEqualTo("전 학년");
            assertThat(Instant.parse(response.required("recruitmentEnd").asText())).isEqualTo(Instant.parse(EXTENDED));
            assertThat(readVersion(saved)).isEqualTo(version + 2);
            verify(javers, times(2)).commit(any(), any(Club.class));
        }

        @ParameterizedTest
        @ValueSource(strings = {OWNER, PORTAL})
        void 구버전_PUT은_URL을_명시하면_변경하고_null이면_삭제한다(String path) throws Exception {
            var form = openForm(path).put("externalApplicationUrl", "https://example.org/new");
            submit(path, form);
            assertThat(reload(saved).getClubRecruitmentInformation().getExternalApplicationUrl())
                    .isEqualTo("https://example.org/new");
            submit(path, form.putNull("externalApplicationUrl"));
            assertThat(reload(saved).getClubRecruitmentInformation().getExternalApplicationUrl()).isNull();
            verifyNoInteractions(push);
        }

        @Test
        void 포털_URL_변경과_관리자_대상_삭제가_겹치면_충돌_후_최신_URL을_보존한다() throws Exception {
            long version = readVersion(saved);
            var delete = JSON.createObjectNode().putNull("recruitmentTarget");
            var url = Map.of("externalApplicationUrl", "https://example.org/new");
            assertThat(status(operator.patch(PORTAL, saved.getId(), patch(version, url)))).isEqualTo(200);
            Club latest = reload(saved);
            assertStaleWriteRejected(latest, mvc.patch(OWNER, saved.getId(), patch(version, delete)));
            assertThat(status(mvc.patch(OWNER, saved.getId(), patch(readVersion(saved), delete)))).isEqualTo(200);
            var info = reload(saved).getClubRecruitmentInformation();
            assertThat(info.getExternalApplicationUrl()).isEqualTo("https://example.org/new");
            assertThat(info.getRecruitmentTarget()).isNull();
            assertThat(info.getRecruitmentStart().toInstant()).isEqualTo(Instant.parse(START));
            assertThat(info.getRecruitmentEnd().toInstant()).isEqualTo(Instant.parse(END));
            assertThat(info.getLastModifiedDate()).isNotNull();
            verifyNoInteractions(push);
        }

        @Test
        void 약력_수정_이전_버전으로_모집정보를_저장하면_알림이나_변경_없이_거절한다() throws Exception {
            long version = readVersion(saved);
            assertThat(status(mvc.patch(PROFILE, saved.getId(), patch(version, Map.of("name", "새 이름")))))
                    .isEqualTo(200);
            var body = patch(version, Map.of("recruitmentTarget", "전 학년")).put("sendNotification", true);
            assertStaleWriteRejected(reload(saved), operator.patch(PORTAL, saved.getId(), body));
            verifyNoInteractions(push);
        }

        @ParameterizedTest
        @ValueSource(booleans = {true, false})
        void 모집_상태가_변경되고_알림을_요청할_때만_한_번_전송한다(boolean notify) throws Exception {
            var period = Map.of("recruitmentStart", "2020-01-01T00:00:00Z",
                    "recruitmentEnd", "2999-01-01T00:00:00Z");
            var body = patch(readVersion(saved), period).put("sendNotification", notify);
            assertThat(status(mvc.patch(OWNER, saved.getId(), body))).isEqualTo(200);
            assertThat(reload(saved).getClubRecruitmentInformation().getClubRecruitmentStatus())
                    .isEqualTo(ClubRecruitmentStatus.ALWAYS);
            var target = patch(readVersion(saved), Map.of("recruitmentTarget", "전 학년"))
                    .put("sendNotification", true);
            assertThat(status(operator.patch(PORTAL, saved.getId(), target))).isEqualTo(200);
            verify(push, times(notify ? 1 : 0)).send(any());

            var clear = JSON.createObjectNode().putNull("recruitmentStart").putNull("recruitmentEnd")
                    .putNull("externalApplicationUrl");
            var close = patch(readVersion(saved), clear).put("sendNotification", true);
            assertThat(status(operator.patch(PORTAL, saved.getId(), close))).isEqualTo(200);
            var info = reload(saved).getClubRecruitmentInformation();
            assertThat(info.getClubRecruitmentStatus()).isEqualTo(ClubRecruitmentStatus.CLOSED);
            assertThat(info.getRecruitmentStart()).isNull();
            assertThat(info.getRecruitmentEnd()).isNull();
            assertThat(info.getExternalApplicationUrl()).isNull();
            assertThat(info.getRecruitmentTarget()).isEqualTo("전 학년");
            verify(push, times(notify ? 2 : 1)).send(any());
            verify(push).send(argThat(payload -> payload.body().contains("마감")
                    && saved.getId().equals(payload.data().get("clubId"))));
        }

        @ParameterizedTest
        @CsvSource({"-1, OPEN", "3, UPCOMING"})
        void 시작일에_따라_모집_중과_예정을_구분하고_알림_생략을_지킨다(int days, ClubRecruitmentStatus expected)
                throws Exception {
            var now = Instant.now();
            var period = Map.of("recruitmentStart", now.plus(days, ChronoUnit.DAYS).toString(),
                    "recruitmentEnd", now.plus(7, ChronoUnit.DAYS).toString());
            var result = mvc.patch(OWNER, saved.getId(), patch(readVersion(saved), period));
            assertThat(status(result)).isEqualTo(200);
            assertThat(reload(saved).getClubRecruitmentInformation().getClubRecruitmentStatus()).isEqualTo(expected);
            assertThat(JSON.readTree(result.getResponse().getContentAsByteArray())
                    .at("/data/club/recruitmentStatus").asText()).isEqualTo(expected.name());
            verifyNoInteractions(push);
        }

        @Test
        void 같은_모집_대상을_수정하면_먼저_저장한_값을_덮어쓰지_않는다() throws Exception {
            long version = readVersion(saved);
            var first = patch(version, Map.of("recruitmentTarget", "전 학년"));
            var second = patch(version, Map.of("recruitmentTarget", "재학생")).put("sendNotification", true);
            assertThat(status(mvc.patch(OWNER, saved.getId(), first))).isEqualTo(200);
            Club latest = reload(saved);
            assertThat(latest.getClubRecruitmentInformation().getRecruitmentTarget()).isEqualTo("전 학년");
            assertStaleWriteRejected(latest, operator.patch(PORTAL, saved.getId(), second));
            verifyNoInteractions(push);
        }

        @Test
        void 모집_PATCH와_약력_저장이_동시에_진행되면_늦은_쓰기는_충돌하고_알림을_보내지_않는다() throws Exception {
            var changes = Map.of("recruitmentStart", START, "recruitmentEnd", EXTENDED);
            var body = patch(readVersion(saved), changes).put("sendNotification", true);
            assertWriteConflict(mvc, saved, intro("먼저 저장한 소개"),
                    () -> mvc.patch(OWNER, saved.getId(), body), true);

            var info = reload(saved).getClubRecruitmentInformation();
            assertThat(info.getRecruitmentEnd().toInstant()).isEqualTo(Instant.parse(END));
            assertThat(info.getExternalApplicationUrl()).isEqualTo(URL);
            verifyNoInteractions(push);
        }

        @Test
        void 모집_상태_변경이_롤백되면_알림을_보내지_않는다() {
            var tx = new TransactionTemplate(new MongoConfig().transactionManager(template.getMongoDatabaseFactory()));
            tx.executeWithoutResult(transaction -> {
                var body = patch(saved.getVersion(), Map.of("recruitmentTarget", "전 학년"))
                        .put("sendNotification", true);
                try {
                    assertThat(status(mvc.patch(OWNER, saved.getId(), body))).isEqualTo(200);
                } catch (Exception e) {
                    throw new AssertionError(e);
                }
                assertThat(reload(saved).getVersion()).isEqualTo(saved.getVersion() + 1);
                verifyNoInteractions(push);
                transaction.setRollbackOnly();
            });
            assertThat(reload(saved)).usingRecursiveComparison().isEqualTo(saved);
            verifyNoInteractions(push);
        }

        @ParameterizedTest
        @ValueSource(strings = {OWNER, PORTAL})
        void PATCH로_기간만_변경해도_기존_URL과_대상은_유지된다(String path) throws Exception {
            var editor = PORTAL.equals(path) ? operator : mvc;
            var body = patch(readVersion(saved), Map.of("recruitmentStart", START, "recruitmentEnd", EXTENDED));
            assertThat(status(editor.patch(path, saved.getId(), body))).isEqualTo(200);
            var info = reload(saved).getClubRecruitmentInformation();
            assertThat(info.getRecruitmentEnd().toInstant()).isEqualTo(Instant.parse(EXTENDED));
            assertThat(info.getRecruitmentTarget()).isEqualTo("신입생");
            assertThat(info.getExternalApplicationUrl()).isEqualTo(URL);
            verifyNoInteractions(push);
        }

        @Test
        void 모집정보_저장_전_조회한_버전으로_약력을_수정하면_충돌한다() throws Exception {
            long version = readVersion(saved);
            submit(PORTAL, openForm(PORTAL).put("recruitmentTarget", "전 학년"));
            Club latest = reload(saved);
            assertThat(latest.getVersion()).isEqualTo(version + 1);

            var stale = mvc.patch(PROFILE, saved.getId(), patch(version, Map.of("name", "새 이름")));
            assertStaleWriteRejected(latest, stale);
        }
    }

    @Nested
    class Publication {
        private Club registered;
        private ClubDescriptionMvc owner;
        private ClubDescriptionMvc operator;

        @BeforeEach
        void registerClub() {
            // 일반 계정 등록 경로를 거쳐 실제로 생성된 동아리를 다시 읽는다.
            var users = new MongoRepositoryFactory(template).getRepository(UserRepository.class);
            users.deleteAll();
            var registration = new UserCommandService(users, null, null, new BCryptPasswordEncoder(4),
                    repository, null, null, null);
            var account = registration.registerUser(new UserRegisterRequest(UserFixture.collectUserId,
                    UserFixture.collectPassword, UserFixture.collectName, UserFixture.collectPhoneNumber));
            registered = repository.findById(account.getClubId()).orElseThrow();
            assertThat(registered.getState()).isEqualTo(ClubState.UNAVAILABLE);
            owner = mvc.as(new CustomUserDetails(account));
            operator = mvc.as(new CustomUserDetails(User.builder()
                    .id("operator").userId("operator").role(UserRole.DEVELOPER).build()));
        }

        static Stream<Arguments> infoRequests() {
            return Stream.of(Arguments.of("PUT", PROFILE), Arguments.of("PATCH", PROFILE),
                    Arguments.of("PUT", ADMIN), Arguments.of("PATCH", ADMIN));
        }

        @ParameterizedTest(name = "신규 동아리 최초 공개 {0} {1}")
        @MethodSource("infoRequests")
        void 신규_동아리는_기본_정보를_처음_저장하면_검색에_공개된다(String method, String path) throws Exception {
            saveInfo(method, path, "신규 동아리");
            assertPublication(ClubState.AVAILABLE);
        }

        @ParameterizedTest(name = "운영자 비공개 후 수정 {0} {1}")
        @MethodSource("infoRequests")
        void 운영자가_비공개로_전환한_동아리는_정보를_수정해도_비공개다(String method, String path) throws Exception {
            saveInfo("PUT", PROFILE, "기존 동아리");
            assertPublication(ClubState.AVAILABLE);
            hideClub();

            saveInfo(method, path, "수정한 동아리");
            assertPublication(ClubState.UNAVAILABLE);
        }

        @ParameterizedTest(name = "최초 저장 전 비공개 지정 {0} {1}")
        @MethodSource("infoRequests")
        void 최초_저장_전_운영자가_비공개를_지정하면_기본_정보를_저장해도_비공개다(String method, String path) throws Exception {
            hideClub();
            saveInfo(method, path, "비공개 동아리");
            assertPublication(ClubState.UNAVAILABLE);
        }

        @Test
        void 기본_정보를_나눠_저장하면_필수_정보가_모두_갖춰질_때_공개된다() throws Exception {
            var partial = Map.of("name", "신규 동아리", "category", "학술");
            assertThat(status(owner.patch(PROFILE, registered.getId(), patch(readVersion(registered), partial))))
                    .isEqualTo(200);
            assertThat(reload(registered).getName()).isEqualTo("신규 동아리");
            assertPublication(ClubState.UNAVAILABLE);

            var complete = patch(readVersion(registered), Map.of("division", "중동"));
            assertThat(status(owner.patch(PROFILE, registered.getId(), complete))).isEqualTo(200);
            assertThat(reload(registered).getDivision()).isEqualTo("중동");
            assertPublication(ClubState.AVAILABLE);
        }

        @Test
        void 운영자_목록에서만_최초_공개_대기와_비공개를_구별한다() throws Exception {
            var detail = mvc.detail(registered.getId());
            assertThat(status(detail)).isEqualTo(200);
            var club = JSON.readTree(detail.getResponse().getContentAsByteArray()).at("/data/club");
            assertThat(club.has("initialPublishPending")).isFalse();
            assertPending(true);
            hideClub();
            assertPending(false);
            assertThat(status(operator.update("/api/admin/club/{clubId}/state", registered.getId(),
                    Map.of("state", "AVAILABLE")))).isEqualTo(200);
            assertPublication(ClubState.AVAILABLE);
            assertPending(false);
        }

        @Test
        void 소개만_저장하거나_기본_정보_저장에_실패해도_최초_공개를_재시도할_수_있다() throws Exception {
            var description = Map.of("description", Map.of("introDescription", "소개"));
            assertThat(status(owner.patch(PROFILE, registered.getId(), patch(readVersion(registered), description))))
                    .isEqualTo(200);
            assertPublication(ClubState.UNAVAILABLE);
            assertPending(true);

            var before = reload(registered);
            assertThat(status(owner.update(PROFILE, registered.getId(), request(intro("가".repeat(501))))))
                    .isEqualTo(400);
            assertThat(reload(registered)).usingRecursiveComparison().isEqualTo(before);
            saveInfo("PUT", PROFILE, "재시도 동아리");
            assertPublication(ClubState.AVAILABLE);
            assertPending(false);
        }

        @Test
        void 운영자_비공개_이전의_PATCH는_충돌하고_재조회_후에도_공개되지_않는다() throws Exception {
            long version = readVersion(registered);
            hideClub();
            var changes = Map.of("name", "오래된 요청", "category", "학술", "division", "중동");
            assertThat(status(owner.patch(PROFILE, registered.getId(), patch(version, changes)))).isEqualTo(409);
            assertThat(reload(registered).getName()).isEmpty();
            saveInfo("PATCH", PROFILE, "새 요청");
            assertPublication(ClubState.UNAVAILABLE);
        }

        @ParameterizedTest
        @ValueSource(strings = {"누락", "null"})
        void 최초_공개_표시가_없는_기존_비공개_문서는_PUT으로_재공개되지_않는다(String value) throws Exception {
            var id = new Document("_id", new ObjectId(registered.getId()));
            var field = new Document("initialPublishPending", null);
            var update = new Document("누락".equals(value) ? "$unset" : "$set", field);
            assertThat(template.getCollection("clubs").updateOne(id, update).getMatchedCount()).isOne();
            saveInfo("PUT", PROFILE, "기존 비공개");
            assertPublication(ClubState.UNAVAILABLE);
            assertPending(false);
        }

        private void assertPending(boolean expected) {
            var list = JSON.valueToTree(service.getAllClubsForAdmin());
            assertThat(list.at("/clubs/0/initialPublishPending")).isEqualTo(JSON.valueToTree(expected));
        }

        private void hideClub() throws Exception {
            var result = operator.update("/api/admin/club/{clubId}/state", registered.getId(),
                    Map.of("state", "UNAVAILABLE"));
            assertThat(status(result)).isEqualTo(200);
            assertPublication(ClubState.UNAVAILABLE);
        }

        private void saveInfo(String method, String path, String name) throws Exception {
            var api = PROFILE.equals(path) ? owner : operator;
            MvcResult result;
            if ("PUT".equals(method)) {
                ObjectNode body = JSON.valueToTree(request(intro("소개")));
                result = api.update(path, registered.getId(), body.put("name", name));
            } else {
                var changes = Map.of("name", name, "category", "학술", "division", "중동");
                result = api.patch(path, registered.getId(), patch(readVersion(registered), changes));
            }
            assertThat(status(result)).isEqualTo(200);
            assertThat(reload(registered).getName()).isEqualTo(name);
        }

        private void assertPublication(ClubState expected) {
            var saved = reload(registered);
            var candidates = new ClubSearchRepository(template).findSearchCandidates("all", "all", "all");
            assertAll(
                    () -> assertThat(saved.getState()).isEqualTo(expected),
                    () -> assertThat(candidates.stream().anyMatch(club -> saved.getId().equals(club.id())))
                            .as("검색 목록 노출 여부").isEqualTo(expected == ClubState.AVAILABLE));
        }
    }

    @Test
    void 개발자_계정의_동아리는_기본_정보를_저장해도_자동_공개되지_않는다() throws Exception {
        var users = new MongoRepositoryFactory(template).getRepository(UserRepository.class);
        users.deleteAll();
        var registration = new UserCommandService(users, null, null, new BCryptPasswordEncoder(4),
                repository, null, null, new AppProperties("test-only", null, null));
        var dev = registration.registerDeveloper(new DevRegisterRequest(UserFixture.collectUserId,
                UserFixture.collectPassword, UserFixture.collectName, UserFixture.collectPhoneNumber, "test-only"));
        var result = mvc.as(new CustomUserDetails(dev)).update(PROFILE, dev.getClubId(), request(intro("소개")));
        assertThat(status(result)).isEqualTo(200);
        assertThat(repository.findById(dev.getClubId()).orElseThrow().getState()).isEqualTo(ClubState.UNAVAILABLE);
    }

    @ParameterizedTest(name = "{0} 장문 축소 저장 후 1자 증가")
    @EnumSource(Field.class)
    void 축소해_저장한_장문을_다시_늘릴_수_없다(Field field) throws Exception {
        Club saved = repository.save(existing(field.value(field.limit() + 100)));
        saveAndReload(saved, field.value(field.limit() + 50));
        rejectAndKeep(saved, field.value(field.limit() + 51));
    }

    @ParameterizedTest(name = "{0} 정상 범위 복귀 후 상한 재적용")
    @EnumSource(Field.class)
    void 정상_범위로_줄여_저장하면_상한까지만_다시_작성할_수_있다(Field field) throws Exception {
        Club saved = repository.save(existing(field.value(field.limit() + 100)));
        saveAndReload(saved, field.value(field.limit() - 20));
        saveAndReload(saved, field.value(field.limit()));
        rejectAndKeep(saved, field.value(field.limit() + 1));
    }

    private void saveAndReload(Club saved, ClubDescriptionDto next) throws Exception {
        assertThat(status(mvc.update(PROFILE, saved.getId(), request(next)))).isEqualTo(200);
        assertThat(ClubDescriptionDto.from(reload(saved).getClubDescription())).isEqualTo(next);
    }

    private void rejectAndKeep(Club saved, ClubDescriptionDto next) throws Exception {
        Club before = reload(saved);
        int response = status(mvc.update(PROFILE, saved.getId(), request(next)));
        assertAll(
                () -> assertThat(response).isEqualTo(400),
                () -> assertThat(reload(saved)).usingRecursiveComparison().isEqualTo(before));
    }

    static Stream<Arguments> otherChanges() {
        return Stream.of(
                Arguments.of("기본 정보", "presidentName", "변경"),
                Arguments.of("SNS", "socialLinks", Map.of("link", "https://example.org")),
                Arguments.of("태그", "tags", List.of("새태그")),
                Arguments.of("FAQ", "faqs", List.of(new FaqDto("질문", "답변"))),
                Arguments.of("수상 내역", "awards", List.of(new ClubAwardDto(2026, SemesterTerm.FIRST, List.of("대상")))),
                Arguments.of("다른 소개 항목", "activityDescription", "새 활동"),
                Arguments.of("네 항목 모두 초과", "introduction", "새 한 줄"));
    }

    @ParameterizedTest(name = "{0} 저장 후 장문 원문 보존")
    @MethodSource("otherChanges")
    void 다른_항목만_수정해도_재조회하면_기존_장문이_유지된다(String label, String key, Object value) throws Exception {
        String original = " 앞\n" + "본문".repeat(300) + " 끝 ";
        var before = key.equals("introduction")
                ? description(original, "활".repeat(1001), "인".repeat(701), "혜".repeat(1001))
                : intro(original);
        Club saved = repository.save(existing(before));
        ObjectNode body = JSON.valueToTree(request(before));
        ObjectNode target = body.has(key) ? body : (ObjectNode) body.get("description");
        target.set(key, JSON.valueToTree(value));
        ClubInfoRequest expected = JSON.treeToValue(body, ClubInfoRequest.class);

        assertThat(expected).isNotEqualTo(request(before));
        assertThat(status(mvc.update(PROFILE, saved.getId(), body))).isEqualTo(200);
        Club reloaded = reload(saved);
        var info = reloaded.getClubRecruitmentInformation();
        assertThat(reloaded.getVersion()).isEqualTo(saved.getVersion() + 1);
        assertThat(reloaded.getSocialLinks()).isEqualTo(expected.socialLinks());
        assertThat(info.getTags()).isEqualTo(expected.tags());
        assertThat(info.getPresidentName()).isEqualTo(expected.presidentName());
        assertThat(info.getIntroduction()).isEqualTo(expected.introduction());
        assertThat(ClubDescriptionDto.from(reloaded.getClubDescription())).isEqualTo(expected.description());
    }

    @ParameterizedTest(name = "비공개 전 조회한 구버전 PUT {0} 장문 보존")
    @ValueSource(strings = {PROFILE, ADMIN})
    void 비공개_전_작성한_구버전_PUT이_기존_장문과_비공개_상태를_유지한다(String path) throws Exception {
        String text = " 앞\n" + "동🙂".repeat(400) + " 끝 ";
        var original = description(text, text, text, text);
        Club saved = repository.save(existing(original));
        ObjectNode body = JSON.valueToTree(request(original));
        body.put("name", "새 이름");
        assertThat(body.has("version")).isFalse();

        var hidden = mvc.update("/api/admin/club/{clubId}/state", saved.getId(), Map.of("state", "UNAVAILABLE"));
        assertThat(status(hidden)).isEqualTo(200);
        assertThat(reload(saved).getState()).isEqualTo(ClubState.UNAVAILABLE);
        assertThat(status(mvc.update(path, saved.getId(), body))).isEqualTo(200);

        var current = reload(saved);
        assertThat(current.getName()).isEqualTo("새 이름");
        assertThat(current.getState()).isEqualTo(ClubState.UNAVAILABLE);
        assertThat(ClubDescriptionDto.from(current.getClubDescription())).isEqualTo(original);
    }

    @Test
    void 다른_항목의_기존_장문을_줄여도_소개_상한은_늘지_않는다() throws Exception {
        Club saved = repository.save(existing(description("소개", "활".repeat(1200), "인재상", "혜택")));
        rejectAndKeep(saved, description("가".repeat(501), "활".repeat(600), "인재상", "혜택"));
    }

    @Test
    void 장문_증가와_정상_변경을_함께_보내면_아무것도_저장하지_않는다() throws Exception {
        Club saved = repository.save(existing(intro("가".repeat(600))));
        var next = description("가".repeat(601), "새 활동", "인재상", "혜택");
        ObjectNode body = JSON.valueToTree(request(next));
        body.put("name", "새 이름");

        MvcResult result = mvc.update(ADMIN, saved.getId(), body);
        assertAll(
                () -> assertThat(status(result)).isEqualTo(400),
                () -> assertThat(reload(saved)).usingRecursiveComparison().isEqualTo(saved),
                () -> verify(calls, never()).save(any()),
                () -> verifyNoInteractions(javers));
    }

    private Club reload(Club saved) {
        return repository.findById(saved.getId()).orElseThrow();
    }

    private int status(MvcResult result) {
        return result.getResponse().getStatus();
    }

    @ParameterizedTest(name = "동일 버전 {0}자 → 먼저 {1}자, 이후 {2}자")
    @CsvSource({"300, 400, 450", "600, 550, 580"})
    void 트랜잭션에서_같은_버전을_읽으면_먼저_커밋한_요청만_남는다(int before, int first, int second)
            throws Exception {
        checkConflict(mvc, before, first, second, true);
    }

    @Test
    void 트랜잭션_없이도_버전이_다르면_낙관적_잠금_충돌을_409로_응답한다() throws Exception {
        // 트랜잭션의 쓰기 충돌과 @Version 자체의 보호 효과를 분리한다.
        checkConflict(new ClubDescriptionMvc(service), 600, 550, 580, false);
    }

    private void checkConflict(ClubDescriptionMvc api, int before, int first, int second, boolean transactional)
            throws Exception {
        Club saved = repository.save(existing(intro("가".repeat(before))));
        ObjectNode loser = JSON.valueToTree(request(intro("B".repeat(second))));
        loser.put("name", "저장되면 안 되는 이름");
        assertWriteConflict(api, saved, intro("A".repeat(first)),
                () -> api.update(PROFILE, saved.getId(), loser), transactional);
    }

    private void assertWriteConflict(ClubDescriptionMvc api, Club saved, ClubDescriptionDto winner,
                                     Callable<MvcResult> loser, boolean transactional) throws Exception {
        ObjectId id = new ObjectId(saved.getId());
        var secondRead = new CountDownLatch(1);
        var firstCommitted = new CountDownLatch(1);

        // 첫 요청만 조회 직후 멈춘다. 충돌 후 수동 재시도는 최신 버전을 그대로 읽는다.
        doAnswer(call -> {
            var snapshot = repository.findClubByUserId(USER_ID);
            if (secondRead.getCount() == 0) {
                return snapshot;
            }
            assertThat(snapshot.orElseThrow().getVersion()).isEqualTo(saved.getVersion());
            secondRead.countDown();
            assertThat(firstCommitted.await(10, SECONDS)).isTrue();
            return snapshot;
        }).when(calls).findClubByUserId(USER_ID);
        doAnswer(call -> {
            var snapshot = repository.findClubById(id);
            assertThat(snapshot.orElseThrow().getVersion()).isEqualTo(saved.getVersion());
            return snapshot;
        }).when(calls).findClubById(id);

        var executor = Executors.newSingleThreadExecutor();
        try {
            var pending = executor.submit(loser);
            assertThat(secondRead.await(10, SECONDS)).isTrue();
            assertThat(status(api.update(ADMIN, saved.getId(), request(winner)))).isEqualTo(200);
            assertThat(reload(saved).getVersion()).isEqualTo(saved.getVersion() + 1);
            firstCommitted.countDown();

            MvcResult conflict = pending.get(10, SECONDS);
            assertThat(status(conflict)).isEqualTo(409);
            if (transactional) {
                assertThat(conflict.getResolvedException()).isInstanceOf(UncategorizedMongoDbException.class);
                assertThat(conflict.getResolvedException().getCause()).isInstanceOfSatisfying(MongoException.class,
                        error -> assertThat(error.getCode()).isEqualTo(112)); // WriteConflict
            } else {
                assertThat(conflict.getResolvedException()).isInstanceOf(OptimisticLockingFailureException.class);
            }
            verify(calls).findClubByUserId(USER_ID);
            verify(calls).findClubById(id);
            verify(calls, times(2)).save(any(Club.class));
            verify(javers).commit(any(), any(Club.class));
            Club reloaded = reload(saved);
            assertThat(reloaded.getVersion()).isEqualTo(saved.getVersion() + 1);
            assertThat(reloaded.getName()).isEqualTo(saved.getName());
            assertThat(ClubDescriptionDto.from(reloaded.getClubDescription())).isEqualTo(winner);
        } finally {
            firstCommitted.countDown();
            executor.shutdownNow();
        }
    }

    @Test
    void 축소_저장한_뒤_오래된_600자를_재전송하면_거절한다() throws Exception {
        var old = intro("가".repeat(600));
        Club saved = repository.save(existing(old));
        var latest = intro("나".repeat(550));
        saveAndReload(saved, latest);

        int response = status(mvc.update(ADMIN, saved.getId(), request(old)));
        Club reloaded = reload(saved);
        assertAll(
                () -> assertThat(response).isEqualTo(400),
                () -> assertThat(reloaded.getVersion()).isEqualTo(saved.getVersion() + 1),
                () -> assertThat(ClubDescriptionDto.from(reloaded.getClubDescription())).isEqualTo(latest),
                () -> verify(javers).commit(any(), any(Club.class)));
    }

    private long readVersion(Club saved) throws Exception {
        var result = mvc.detail(saved.getId());
        assertThat(status(result)).isEqualTo(200);
        var version = JSON.readTree(result.getResponse().getContentAsByteArray()).at("/data/club/version");
        assertThat(version.isIntegralNumber()).isTrue();
        assertThat(version.longValue()).isEqualTo(reload(saved).getVersion());
        return version.longValue();
    }

    private ObjectNode patch(long version, Object changes) {
        return JSON.createObjectNode().put("version", version).set("changes", JSON.valueToTree(changes));
    }

    @Test
    void 동시_편집_이전_화면에서_기본_정보를_저장해도_같은_길이의_새_소개가_보존된다() throws Exception {
        Club saved = repository.save(existing(intro("가".repeat(600))));
        long version = readVersion(saved);
        var changes = Map.of("name", "새 이름");
        saveAndReload(saved, intro("나".repeat(600)));
        Club latest = reload(saved);

        MvcResult stale = mvc.patch(ADMIN, saved.getId(), patch(version, changes));
        assertStaleWriteRejected(latest, stale);

        var retry = mvc.patch(ADMIN, saved.getId(), patch(readVersion(saved), changes));
        assertThat(status(retry)).isEqualTo(200);
        Club current = reload(saved);
        assertThat(current.getName()).isEqualTo("새 이름");
        assertThat(current.getClubDescription().getIntroDescription()).isEqualTo("나".repeat(600));
        assertThat(current.getVersion()).isEqualTo(version + 2);
    }

    @Test
    void 동시_편집_409_후_소개_저장을_그대로_재시도해도_다른_관리자의_활동이_보존된다() throws Exception {
        String original = "가".repeat(600);
        String activity = "활".repeat(1000) + "동 ";
        Club saved = repository.save(existing(description(original, activity, "인재상", "혜택")));
        var changes = Map.of("description", Map.of("introDescription", "수".repeat(550)));
        var draft = patch(readVersion(saved), changes);
        var winner = description(original, "타".repeat(activity.length()), "인재상", "혜택");

        // 상대의 PUT이 먼저 커밋되면서 실제 MongoDB 쓰기 충돌이 발생한다.
        assertWriteConflict(mvc, saved, winner, () -> mvc.patch(PROFILE, saved.getId(), draft), true);
        Club latest = reload(saved);
        assertStaleWriteRejected(latest, mvc.patch(PROFILE, saved.getId(), draft));

        // 최신 버전과 직접 수정한 소개만 재전송한다.
        var retry = mvc.patch(PROFILE, saved.getId(), patch(readVersion(saved), changes));
        assertThat(status(retry)).isEqualTo(200);
        var current = reload(saved);
        assertThat(current.getVersion()).isEqualTo(latest.getVersion() + 1);
        assertThat(ClubDescriptionDto.from(current.getClubDescription())).isEqualTo(
                description("수".repeat(550), winner.activityDescription(), "인재상", "혜택"));
        verify(javers, times(2)).commit(any(), any(Club.class));
    }

    private void assertStaleWriteRejected(Club latest, MvcResult result) throws Exception {
        assertThat(status(result)).isEqualTo(409);
        assertThat(JSON.readTree(result.getResponse().getContentAsByteArray()).path("statuscode").asText())
                .isEqualTo("100-1");
        assertThat(reload(latest)).usingRecursiveComparison().isEqualTo(latest);
        verify(javers, times(1)).commit(any(), any(Club.class));
    }

    @ParameterizedTest
    @ValueSource(strings = {PROFILE, ADMIN})
    void 버전과_변경분만_저장하고_구버전_PUT과_교차_사용한다(String path) throws Exception {
        var before = description("가".repeat(600), "활".repeat(1100), "인".repeat(800), "혜".repeat(1200));
        Club saved = repository.save(existing(before));
        long v = readVersion(saved);
        var changes = Map.of("description", Map.of("idealCandidate", Map.of("content", "나".repeat(750))),
                "socialLinks", Map.of("instagram", "new"));
        var response = mvc.patch(path, saved.getId(), patch(v, changes));
        assertThat(status(response)).isEqualTo(200);
        var result = JSON.readTree(response.getResponse().getContentAsByteArray()).at("/data/club");
        assertThat(result.path("version").longValue()).isEqualTo(v + 1);
        assertThat(result.at("/description/idealCandidate/content").asText()).isEqualTo("나".repeat(750));
        assertThat(readVersion(saved)).isEqualTo(v + 1);
        var current = reload(saved);
        assertThat(current.getSocialLinks()).containsEntry("instagram", "new").containsEntry("insta", "https://test");
        var after = description(before.introDescription(), before.activityDescription(), "나".repeat(750), before.benefits());
        assertThat(ClubDescriptionDto.from(current.getClubDescription())).isEqualTo(after);
        assertThat(status(mvc.update(path, saved.getId(), request(after)))).isEqualTo(200);
        assertThat(readVersion(saved)).isEqualTo(v + 2);
        assertThat(ClubDescriptionDto.from(reload(saved).getClubDescription())).isEqualTo(after);
    }

    @Test
    void 부분_수정은_비공개_상태와_생략한_내용을_보존하고_명시한_값만_삭제한다() throws Exception {
        var description = new ClubDescriptionDto("장문 ".repeat(300), "활동", List.of(),
                new ClubIdealCandidateDto(List.of("열정"), "인재상"), "혜택", List.of(new FaqDto("질문", "답변")));
        var club = existing(description);
        club.updateState(ClubState.UNAVAILABLE);
        Club saved = repository.save(club);
        assertThat(reload(saved).getClubDescription().getFaqs()).hasSize(1);
        var changes = JSON.createObjectNode();
        changes.putObject("description").putNull("benefits").putArray("faqs");
        changes.putObject("socialLinks").putNull("instagram");
        changes.put("introduction", "");
        assertThat(status(mvc.patch(PROFILE, saved.getId(), patch(saved.getVersion(), changes)))).isEqualTo(200);
        var current = reload(saved);
        assertThat(current.getState()).isEqualTo(ClubState.UNAVAILABLE);
        assertThat(current.getClubRecruitmentInformation().getIntroduction()).isEmpty();
        assertThat(current.getClubDescription().getIntroDescription()).isEqualTo("장문 ".repeat(300));
        assertThat(current.getClubDescription().getBenefits()).isNull();
        assertThat(current.getClubDescription().getFaqs()).isEmpty();
        assertThat(current.getSocialLinks()).isEqualTo(saved.getSocialLinks());
    }

    @ParameterizedTest
    @EnumSource(Field.class)
    void 부분_수정도_축소_저장_직후_상한을_재검증한다(Field field) throws Exception {
        var saved = repository.save(existing(field.value(field.limit() + 100)));
        var next = field.value(field.limit() + 50);
        var changes = Map.of("description", next);
        assertThat(status(mvc.patch(PROFILE, saved.getId(), patch(saved.getVersion(), changes)))).isEqualTo(200);
        var current = reload(saved);
        assertThat(ClubDescriptionDto.from(current.getClubDescription())).isEqualTo(next);
        var rejected = mvc.patch(ADMIN, saved.getId(), patch(current.getVersion(),
                Map.of("name", "저장하면 안 되는 이름", "description", field.value(field.limit() + 51))));
        assertThat(status(rejected)).isEqualTo(400);
        assertThat(JSON.readTree(rejected.getResponse().getContentAsByteArray()).path("statuscode").asText())
                .isEqualTo(field.errorCode());
        assertThat(reload(saved)).usingRecursiveComparison().isEqualTo(current);
        verify(javers).commit(any(), any(Club.class));
    }

    @Test
    void 같은_길이의_다른_본문을_재조회_후_또_변경하면_재충돌한다() throws Exception {
        var saved = repository.save(existing(intro("가".repeat(600))));
        var change = Map.of("description", Map.of("introDescription", "나".repeat(600)));
        for (String other : List.of("다", "라")) {
            var stale = patch(readVersion(saved), change);
            var concurrent = patch(readVersion(saved),
                    Map.of("description", Map.of("introDescription", other.repeat(600))));
            assertThat(status(mvc.patch(ADMIN, saved.getId(), concurrent))).isEqualTo(200);
            var latest = reload(saved);
            assertThat(status(mvc.patch(PROFILE, saved.getId(), stale))).isEqualTo(409);
            assertThat(reload(saved)).usingRecursiveComparison().isEqualTo(latest);
            assertThat(latest.getClubDescription().getIntroDescription()).isEqualTo(other.repeat(600));
        }
        verify(javers, times(2)).commit(any(), any(Club.class));
    }

    @Test
    void 수상_FAQ_태그와_링크를_바꿔도_공백_개행_이모지를_포함한_모든_장문을_보존한다() throws Exception {
        String text = " 앞\n" + "동🙂".repeat(400) + " 끝 ";
        var saved = repository.save(existing(description(text, text, text, text)));
        var awards = List.of(new ClubAwardDto(2026, SemesterTerm.FIRST, List.of("대상")));
        var faqs = List.of(new FaqDto("질문", "답변"));
        var changes = Map.of("tags", List.of("기록"), "socialLinks", Map.of("instagram", "first", "x", "keep"),
                "description", Map.of("awards", awards, "faqs", faqs, "idealCandidate", Map.of("tags", List.of("교체"))));
        assertThat(status(mvc.patch(PROFILE, saved.getId(), patch(readVersion(saved), changes)))).isEqualTo(200);
        var club = reload(saved);
        assertThat(club.getClubRecruitmentInformation().getTags()).containsExactly("기록");
        assertThat(ClubDescriptionDto.from(club.getClubDescription())).isEqualTo(
                new ClubDescriptionDto(text, text, awards, new ClubIdealCandidateDto(List.of("교체"), text), text, faqs));

        var clear = JSON.createObjectNode();
        clear.putObject("description").putArray("awards");
        clear.putObject("socialLinks").putNull("instagram");
        assertThat(status(mvc.patch(ADMIN, saved.getId(), patch(readVersion(saved), clear)))).isEqualTo(200);
        var latest = reload(saved);
        assertThat(latest.getSocialLinks()).doesNotContainKey("instagram").containsEntry("x", "keep");
        assertThat(ClubDescriptionDto.from(latest.getClubDescription())).isEqualTo(
                new ClubDescriptionDto(text, text, List.of(), new ClubIdealCandidateDto(List.of("교체"), text), text, faqs));
    }

    @Test
    void 허용_길이_복귀_후_UTF16_초과를_차단한다() throws Exception {
        var saved = repository.save(existing(intro("가".repeat(600))));
        for (String value : List.of("가".repeat(480), "가".repeat(498) + "🙂")) {
            var changes = Map.of("description", Map.of("introDescription", value));
            assertThat(status(mvc.patch(PROFILE, saved.getId(), patch(readVersion(saved), changes)))).isEqualTo(200);
            assertThat(reload(saved).getClubDescription().getIntroDescription()).isEqualTo(value);
        }
        var before = reload(saved);
        var changes = Map.of("description", Map.of("introDescription", "가".repeat(499) + "🙂"));
        assertThat(status(mvc.patch(PROFILE, saved.getId(), patch(readVersion(saved), changes)))).isEqualTo(400);
        assertThat(reload(saved)).usingRecursiveComparison().isEqualTo(before);
    }

    @Test
    void 최신_본문을_다시_읽고_기본_정보를_수정하면_최신_본문이_남는다() throws Exception {
        Club saved = repository.save(existing(intro("가".repeat(600))));
        var latest = intro("나".repeat(550));
        assertThat(status(mvc.update(PROFILE, saved.getId(), request(latest)))).isEqualTo(200);
        var refreshed = ClubDescriptionDto.from(reload(saved).getClubDescription());
        ObjectNode body = JSON.valueToTree(request(refreshed));
        body.put("name", "변경한 이름");

        assertThat(status(mvc.update(ADMIN, saved.getId(), body))).isEqualTo(200);
        Club reloaded = reload(saved);
        assertThat(reloaded.getName()).isEqualTo("변경한 이름");
        assertThat(ClubDescriptionDto.from(reloaded.getClubDescription())).isEqualTo(latest);
    }
}

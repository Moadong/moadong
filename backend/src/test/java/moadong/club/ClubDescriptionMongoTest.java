package moadong.club;

import static java.util.concurrent.TimeUnit.SECONDS;
import static moadong.club.ClubDescriptionFixture.*;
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
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.stream.Stream;
import moadong.club.entity.Club;
import moadong.club.enums.SemesterTerm;
import moadong.club.payload.dto.ClubAwardDto;
import moadong.club.payload.dto.ClubDescriptionDto;
import moadong.club.payload.dto.FaqDto;
import moadong.club.payload.request.ClubInfoRequest;
import moadong.club.repository.ClubRepository;
import moadong.club.service.ClubProfileService;
import moadong.global.config.MongoConfig;
import moadong.util.annotations.TestTypeConstants;
import org.bson.types.ObjectId;
import org.javers.core.Javers;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.mongodb.UncategorizedMongoDbException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.repository.support.MongoRepositoryFactory;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.utility.DockerImageName;

@Tag(TestTypeConstants.INTEGRATION_TEST)
class ClubDescriptionMongoTest {
    private static final MongoDBContainer MONGO = new MongoDBContainer(DockerImageName.parse("mongo:7"));
    private static MongoClient client;
    private static MongoTemplate template;
    private static ClubRepository repository;

    private final Javers javers = mock(Javers.class);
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
        service = new ClubProfileService(calls, null, null, null, null, javers, null, null);

        var transactions = new TransactionInterceptor();
        transactions.setTransactionManager(new MongoConfig().transactionManager(template.getMongoDatabaseFactory()));
        transactions.setTransactionAttributeSource(new AnnotationTransactionAttributeSource());
        var proxy = new ProxyFactory(service);
        proxy.addAdvice(transactions);
        mvc = new ClubDescriptionMvc((ClubProfileService) proxy.getProxy());
    }

    @ParameterizedTest(name = "{0} 장문 축소 저장 후 1자 증가")
    @EnumSource(Field.class)
    void 축소해_저장한_장문을_다시_늘릴_수_없다(Field field) throws Exception {
        Club saved = repository.save(existing(field.value(field.limit + 100)));
        saveAndReload(saved, field.value(field.limit + 50));
        rejectAndKeep(saved, field.value(field.limit + 51));
    }

    @ParameterizedTest(name = "{0} 정상 범위 복귀 후 상한 재적용")
    @EnumSource(Field.class)
    void 정상_범위로_줄여_저장하면_상한까지만_다시_작성할_수_있다(Field field) throws Exception {
        Club saved = repository.save(existing(field.value(field.limit + 100)));
        saveAndReload(saved, field.value(field.limit - 20));
        saveAndReload(saved, field.value(field.limit));
        rejectAndKeep(saved, field.value(field.limit + 1));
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
        ObjectId id = new ObjectId(saved.getId());
        var secondRead = new CountDownLatch(1);
        var firstCommitted = new CountDownLatch(1);

        // B는 실제 조회 직후 멈춘다. A의 요청이 반환되고 커밋을 재조회한 뒤에만 B를 진행한다.
        doAnswer(call -> {
            var snapshot = repository.findClubByUserId(USER_ID);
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
            var winner = intro("A".repeat(first));
            ObjectNode loser = JSON.valueToTree(request(intro("B".repeat(second))));
            loser.put("name", "저장되면 안 되는 이름");
            var pending = executor.submit(() -> api.update(PROFILE, saved.getId(), loser));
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

    // #2661의 길이 정책과 별개인 진단. 덮어쓰기 성공을 정상 계약으로 고정하지 않는다.
    @Test
    @Tag("Diagnostic")
    @EnabledIfEnvironmentVariable(named = "RUN_STALE_DESCRIPTION_DIAGNOSTIC", matches = "true")
    void 진단_같은_길이의_오래된_화면이_최신_본문을_덮어쓰지_않아야_한다() throws Exception {
        var old = intro("가".repeat(600));
        Club saved = repository.save(existing(old));
        var latest = intro("나".repeat(600));
        saveAndReload(saved, latest);

        var stale = mvc.update(ADMIN, saved.getId(), request(old));
        var current = reload(saved);
        assertThat(current.getClubDescription().getIntroDescription())
                .as("이전 화면 저장 HTTP %d, 버전 %d → %d", status(stale), saved.getVersion(), current.getVersion())
                .isEqualTo(latest.introDescription());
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

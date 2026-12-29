package moadong.club;

import static org.assertj.core.api.Assertions.assertThat;

import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import moadong.util.annotations.TestTypeConstants;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.testcontainers.containers.Container;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

@Tag(TestTypeConstants.INTEGRATION_TEST)
class ClubDescriptionStatsTest {
    private static final MongoDBContainer MONGO = new MongoDBContainer(DockerImageName.parse("mongo:7"));
    private static final String SCRIPT = "/tmp/club-description-stats.mongosh.js";
    private static MongoClient client;

    @BeforeAll
    static void start() {
        MONGO.start();
        assertThat(MONGO.getHost()).isIn("localhost", "127.0.0.1", "::1");
        MONGO.copyFileToContainer(MountableFile.forHostPath("scripts/club-description-stats.mongosh.js"), SCRIPT);
        client = MongoClients.create(MONGO.getReplicaSetUrl());
    }

    @AfterAll
    static void stop() {
        if (client != null) {
            client.close();
        }
        MONGO.stop();
    }

    static Stream<Arguments> strings() {
        return Stream.of(
                Arguments.of("한글과 영문", "한글 ABC"),
                Arguments.of("공백과 개행", " \t\r\n "),
                Arguments.of("결합 문자", "e\u0301"),
                Arguments.of("이모지", "😀"),
                Arguments.of("피부색과 ZWJ", "👩🏽‍💻"),
                Arguments.of("국기", "🇰🇷"),
                Arguments.of("보충 평면 한자", "𠮷"),
                Arguments.of("BMP 경계와 보충 평면 양 끝", "\uFFFF\uD800\uDC00\uDBFF\uDFFF"),
                Arguments.of("문자열 안의 NUL", "가\0😀"),
                Arguments.of("긴 혼합 문자열", "가😀".repeat(5000)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("strings")
    void 네_필드의_길이를_Java와_비교한다(String label, String value) throws Exception {
        Document report = run(List.of(club(value, value, value, value)));
        for (String key : List.of("introDescription", "activityDescription", "idealCandidateContent", "benefits")) {
            Document field = report.get(key, Document.class);
            assertThat(field.getInteger("maxUtf16")).as(key).isEqualTo(value.length());
            assertThat(field.getInteger("written")).isEqualTo(1);
        }
    }

    @Test
    void 상한_전후와_여러_필드_중복_초과를_집계하고_통계만_반환한다() throws Exception {
        Document report = run(List.of(
                club(text(499), text(999), text(699), text(999)),
                club(text(500), text(1000), text(700), text(1000)),
                club(text(501), text(1001), text(701), text(1001)),
                club(text(600), "", null, " "),
                club(null, text(1200), null, null),
                new Document("name", "누락"),
                new Document("description", null),
                club(123, List.of("비정상"), new Document("x", 1), false),
                new Document("description", new Document("introDescription", "\r\n")
                        .append("idealCandidate", null).append("benefits", text(1100)))));

        assertThat(report).isEqualTo(new Document("totalClubs", 9).append("overLimitClubs", 4)
                .append("introDescription", stats(500, 5, 600, 2, 40, 1))
                .append("activityDescription", stats(1000, 4, 1200, 2, 50, 1))
                .append("idealCandidateContent", stats(700, 3, 701, 1, 33.33, 1))
                .append("benefits", stats(1000, 5, 1100, 2, 40, 1)));
        System.out.println(report.toJson());
    }

    @Test
    void 잘못된_상위_타입도_구분하고_작성_건수가_없으면_비율은_null이다() throws Exception {
        Document report = run(List.of(
                new Document("description", List.of(new Document("introDescription", "오류"))),
                new Document("description", new Document("idealCandidate", "오류")),
                club(null, "", null, null)));
        assertThat(report).isEqualTo(new Document("totalClubs", 3).append("overLimitClubs", 0)
                .append("introDescription", stats(500, 0, 0, 0, null, 1))
                .append("activityDescription", stats(1000, 0, 0, 0, null, 1))
                .append("idealCandidateContent", stats(700, 0, 0, 0, null, 2))
                .append("benefits", stats(1000, 0, 0, 0, null, 1)));
    }

    @Test
    void 빈_컬렉션을_초과_0건으로_오인하지_않는다() throws Exception {
        var result = execute("empty_stats");
        assertThat(result.getExitCode()).isNotZero();
        assertThat(result.getStderr()).contains("clubs");
    }

    private static String text(int length) {
        return "가".repeat(length - 2) + "😀";
    }

    private static Document club(Object intro, Object activity, Object candidate, Object benefits) {
        return new Document("name", "집계에서 제외할 이름").append("description",
                new Document("introDescription", intro).append("activityDescription", activity)
                        .append("idealCandidate", new Document("content", candidate)).append("benefits", benefits));
    }

    private static Document stats(int limit, int written, int max, int over, Number percent, int invalid) {
        return new Document("limit", limit).append("written", written).append("maxUtf16", max)
                .append("overLimit", over).append("overPercent", percent).append("invalidType", invalid);
    }

    private static Document run(List<Document> fixtures) throws Exception {
        String db = "stats_" + new ObjectId().toHexString();
        var clubs = client.getDatabase(db).getCollection("clubs");
        clubs.insertMany(fixtures);
        var result = execute(db);
        assertThat(result.getExitCode()).as(result.getStderr()).isZero();
        assertThat(clubs.find().into(new ArrayList<>())).containsExactlyInAnyOrderElementsOf(fixtures);
        return Document.parse(result.getStdout());
    }

    private static Container.ExecResult execute(String db) throws IOException, InterruptedException {
        return MONGO.execInContainer("mongosh", "--quiet", "--norc", "mongodb://127.0.0.1:27017/" + db,
                "--file", SCRIPT);
    }
}

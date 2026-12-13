package moadong.club.repository;

import moadong.calendar.google.entity.GoogleConnection;
import moadong.club.payload.dto.ClubDetailedResult;
import moadong.util.annotations.TestTypeConstants;
import moadong.util.config.MongoTestcontainersConfiguration;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.data.mongo.DataMongoTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@DataMongoTest
@ActiveProfiles("test")
@Import({ClubDetailRepository.class, MongoTestcontainersConfiguration.class})
@Tag(TestTypeConstants.INTEGRATION_TEST)
class ClubDetailRepositoryTest {

    @Autowired
    private ClubDetailRepository repository;
    @Autowired
    private ClubRepository clubRepository;
    @Autowired
    private MongoTemplate mongoTemplate;

    private final ObjectId id = new ObjectId();
    private final String name = "테스트-" + id;

    @BeforeEach
    void setUp() {
        mongoTemplate.getCollection("clubs").insertOne(new Document("_id", id)
                .append("name", name)
                .append("recruitmentInformation", new Document("introduction", "동아리 소개"))
                .append("description", new Document("introDescription", "상세 설명")));
    }

    @AfterEach
    void tearDown() {
        mongoTemplate.getCollection("custom_calendar_events").deleteMany(new Document("clubId", id.toHexString()));
        for (String collection : new String[]{"notion_connections", "google_connections", "clubs"}) {
            mongoTemplate.getCollection(collection).deleteOne(new Document("_id", id));
        }
    }

    @Test
    void 미연동_동아리의_상세_필드는_기존_조회와_같다() {
        var detail = repository.findByName(name).orElseThrow();
        assertThat(detail.hasCalendarConnection()).isFalse();
        assertThat(ClubDetailedResult.of(detail.club()))
                .isEqualTo(ClubDetailedResult.of(clubRepository.findClubById(id).orElseThrow()));
        assertThat(repository.findById(new ObjectId())).isEmpty();
        assertThat(repository.findByName(name + "-없음")).isEmpty();
    }

    @Test
    void 자체_일정이_여러_개여도_두_조회_경로에서_같은_동아리_한_건을_반환한다() {
        var events = mongoTemplate.getCollection("custom_calendar_events");
        events.insertOne(new Document("clubId", id.toHexString()));
        events.insertOne(new Document("clubId", id.toHexString()));

        var byId = repository.findById(id).orElseThrow();
        var byName = repository.findByName(name).orElseThrow();
        assertThat(byId.hasCalendarConnection()).isTrue();
        assertThat(byName.hasCalendarConnection()).isTrue();
        assertThat(byName.club().getId()).isEqualTo(id.toHexString());
    }

    @Test
    void 노션과_구글의_선택_ID가_없거나_공백이면_미연동이다() {
        mongoTemplate.getCollection("notion_connections").insertOne(new Document("_id", id));
        mongoTemplate.getCollection("google_connections").insertOne(new Document("_id", id)
                .append("calendarId", " \t\u3000"));
        assertThat(repository.findById(id).orElseThrow().hasCalendarConnection()).isFalse();
    }

    @Test
    void 노션_데이터베이스만_선택해도_연동이다() {
        mongoTemplate.getCollection("notion_connections").insertOne(new Document("_id", id)
                .append("databaseId", "notion-db"));
        assertThat(repository.findByName(name).orElseThrow().hasCalendarConnection()).isTrue();
    }

    @Test
    void 구글_캘린더만_선택해도_연동이다() {
        mongoTemplate.upsert(Query.query(Criteria.where("_id").is(id.toHexString())),
                new Update().set("calendarId", "calendar"), GoogleConnection.class);
        assertThat(repository.findById(id).orElseThrow().hasCalendarConnection()).isTrue();
    }
}

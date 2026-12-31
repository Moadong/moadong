package moadong.club.repository;

import java.util.Optional;
import lombok.RequiredArgsConstructor;
import moadong.club.entity.Club;
import org.bson.BsonType;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.LookupOperation;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

@Repository
@RequiredArgsConstructor
public class ClubDetailRepository {

    private final MongoTemplate mongoTemplate;

    public Optional<ClubWithCalendar> findById(ObjectId clubId) {
        return findDetail(Criteria.where("_id").is(clubId));
    }

    public Optional<ClubWithCalendar> findByName(String clubName) {
        // uk_club_name_not_blank 부분 인덱스의 문자열 타입 조건을 명시한다.
        return findDetail(Criteria.where("name").is(clubName).type(BsonType.STRING.getValue()));
    }

    private Optional<ClubWithCalendar> findDetail(Criteria criteria) {
        Aggregation aggregation = Aggregation.newAggregation(
                Aggregation.match(criteria),
                // 자체 일정의 clubId만 문자열이다. 조인 대상의 인덱스 필드는 변환하지 않는다.
                Aggregation.stage("""
                        { $project: { club: "$$ROOT", clubIdString: { $toString: "$_id" } } }
                        """),
                connectionLookup("notion_connections", "databaseId", "notion"),
                connectionLookup("google_connections", "calendarId", "google"),
                Aggregation.lookup().from("custom_calendar_events")
                        .localField("clubIdString").foreignField("clubId")
                        .pipeline(Aggregation.limit(1), Aggregation.project("_id"))
                        .as("custom"),
                Aggregation.stage("""
                        { $project: {
                            _id: 0, club: 1,
                            notionDatabaseId: { $arrayElemAt: ["$notion.databaseId", 0] },
                            googleCalendarId: { $arrayElemAt: ["$google.calendarId", 0] },
                            hasCustomEvent: { $gt: [{ $size: "$custom" }, 0] }
                        } }
                        """)
        );
        return Optional.ofNullable(mongoTemplate.aggregate(aggregation, Club.class, ClubWithCalendar.class)
                .getUniqueMappedResult());
    }

    private LookupOperation connectionLookup(String collection, String field, String alias) {
        return Aggregation.lookup().from(collection)
                .localField("_id").foreignField("_id")
                .pipeline(Aggregation.project(field).andExclude("_id"))
                .as(alias);
    }

    public record ClubWithCalendar(Club club, String notionDatabaseId, String googleCalendarId,
                                   boolean hasCustomEvent) {
        public boolean hasCalendarConnection() {
            return hasCustomEvent || StringUtils.hasText(notionDatabaseId) || StringUtils.hasText(googleCalendarId);
        }
    }
}

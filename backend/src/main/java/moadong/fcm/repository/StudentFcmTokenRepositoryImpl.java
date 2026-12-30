package moadong.fcm.repository;

import lombok.RequiredArgsConstructor;
import moadong.fcm.entity.StudentFcmToken;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

@Repository
@RequiredArgsConstructor
public class StudentFcmTokenRepositoryImpl implements StudentFcmTokenRepositoryCustom {

    private final MongoTemplate mongoTemplate;

    @Override
    public void requestSubscriptionSync(String id, List<String> clubIds, Collection<String> changedClubIds, Instant retryUntil) {
        Update update = new Update()
                .set("clubIds", clubIds)
                .set("subscriptionRetryUntil", retryUntil);
        update.addToSet("pendingClubIds").each(changedClubIds.toArray());

        mongoTemplate.updateFirst(Query.query(Criteria.where("_id").is(id)), update, StudentFcmToken.class);
    }

    @Override
    public boolean completeSubscriptionSync(String id, Instant retryUntil) {
        return mongoTemplate.updateFirst(
                unchangedSince(id, retryUntil),
                new Update().unset("pendingClubIds").unset("subscriptionRetryUntil"),
                StudentFcmToken.class
        ).getMatchedCount() > 0;
    }

    @Override
    public void requeueIfChanged(String id, String token, Collection<String> clubIds, Instant readRetryUntil, Instant newRetryUntil) {
        Update update = new Update().set("subscriptionRetryUntil", newRetryUntil);
        update.addToSet("pendingClubIds").each(clubIds.toArray());

        mongoTemplate.updateFirst(
                Query.query(Criteria.where("_id").is(id)
                        .and("token").is(token)
                        .and("subscriptionRetryUntil").ne(readRetryUntil)),
                update,
                StudentFcmToken.class
        );
    }

    @Override
    public boolean stopSubscriptionRetry(String id, Instant retryUntil) {
        return mongoTemplate.updateFirst(
                unchangedSince(id, retryUntil),
                new Update().unset("subscriptionRetryUntil"),
                StudentFcmToken.class
        ).getMatchedCount() > 0;
    }

    private Query unchangedSince(String id, Instant retryUntil) {
        return Query.query(Criteria.where("_id").is(id).and("subscriptionRetryUntil").is(retryUntil));
    }
}

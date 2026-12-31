package moadong.analytics.service;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.extern.slf4j.Slf4j;
import moadong.analytics.support.AnalyticsTime;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Locale;

@Slf4j
@Service
public class ClubAnalyticsRecordService {

    private final MongoTemplate mongoTemplate;
    private final TaskExecutor analyticsExecutor;
    private final Counter detailAggregateFallbacks;
    private final Counter detailViewFallbacks;
    private final Counter detailViewFailures;

    public ClubAnalyticsRecordService(
            MongoTemplate mongoTemplate,
            @Qualifier("analyticsAsync") TaskExecutor analyticsExecutor,
            MeterRegistry meterRegistry
    ) {
        this.mongoTemplate = mongoTemplate;
        this.analyticsExecutor = analyticsExecutor;
        this.detailAggregateFallbacks = meterRegistry.counter("club.detail.aggregate.fallbacks");
        this.detailViewFallbacks = meterRegistry.counter("club.detail.view.fallbacks");
        this.detailViewFailures = meterRegistry.counter("club.detail.view.failures");
    }

    public void recordDetailAggregateFallback() {
        detailAggregateFallbacks.increment();
    }

    public void recordDetailView(String clubId, String clubName) {
        if (clubId == null || clubId.isBlank()) {
            return;
        }
        LocalDate date = AnalyticsTime.todayKst();
        Runnable task = () -> recordDetailViewSafely(clubId, clubName, date);
        try {
            analyticsExecutor.execute(task);
        } catch (TaskRejectedException e) {
            detailViewFallbacks.increment();
            task.run();
        }
    }

    private void recordDetailViewSafely(String clubId, String clubName, LocalDate date) {
        try {
            incrementClubDailyWithoutExistenceCheck(clubId, clubName, date, 1, 0, 0);
        } catch (Exception e) {
            detailViewFailures.increment();
            log.warn("동아리 상세 조회 통계 기록 실패. clubId={}", clubId, e);
        }
    }

    public void recordSearchKeyword(String keyword) {
        try {
            String normalizedKeyword = normalizeKeyword(keyword);
            if (normalizedKeyword == null) {
                return;
            }
            incrementKeywordDaily(keyword.trim(), normalizedKeyword, AnalyticsTime.todayKst(), 1);
        } catch (Exception e) {
            log.warn("검색어 통계 기록 실패", e);
        }
    }

    public void recordDetailDuration(String clubId, String clubName, LocalDate date, long durationSeconds) {
        incrementClubDailyWithoutExistenceCheck(clubId, clubName, date, 0, durationSeconds, 1);
    }

    public void incrementClubDailyWithoutExistenceCheck(
            String clubId,
            String clubName,
            LocalDate date,
            long detailViewDelta,
            long durationSecondsDelta,
            long durationCountDelta
    ) {
        LocalDateTime now = LocalDateTime.now(AnalyticsTime.KST);
        Query query = Query.query(Criteria.where("date").is(date).and("clubId").is(clubId));
        Update update = new Update()
                .set("clubName", clubName == null ? "" : clubName)
                .inc("detailViewCount", detailViewDelta)
                .inc("detailDurationSumSeconds", durationSecondsDelta)
                .inc("detailDurationCount", durationCountDelta)
                .set("updatedAt", now)
                .setOnInsert("date", date)
                .setOnInsert("clubId", clubId)
                .setOnInsert("createdAt", now);
        mongoTemplate.upsert(query, update, "club_analytics_daily");
    }

    public void incrementKeywordDaily(String keyword, String normalizedKeyword, LocalDate date, long delta) {
        if (normalizedKeyword == null || normalizedKeyword.isBlank() || date == null) {
            return;
        }
        LocalDateTime now = LocalDateTime.now(AnalyticsTime.KST);
        Query query = Query.query(Criteria.where("date").is(date).and("normalizedKeyword").is(normalizedKeyword));
        Update update = new Update()
                .set("keyword", keyword == null ? normalizedKeyword : keyword)
                .inc("count", delta)
                .set("updatedAt", now)
                .setOnInsert("date", date)
                .setOnInsert("normalizedKeyword", normalizedKeyword)
                .setOnInsert("createdAt", now);
        mongoTemplate.upsert(query, update, "club_search_keyword_daily");
    }

    public String normalizeKeyword(String keyword) {
        if (keyword == null) {
            return null;
        }
        String normalized = keyword.trim().toLowerCase(Locale.ROOT);
        return normalized.isBlank() ? null : normalized;
    }
}

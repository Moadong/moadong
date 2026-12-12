package moadong.analytics.service;

import moadong.analytics.support.AnalyticsTime;
import moadong.util.annotations.UnitTest;
import org.bson.Document;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;

@UnitTest
class ClubAnalyticsRecordServiceTest {

    @Mock
    private MongoTemplate mongoTemplate;

    @Test
    void 상세_조회는_동아리_재조회_없이_일별_조회수를_한_번_증가시킨다() {
        ClubAnalyticsRecordService service = new ClubAnalyticsRecordService(mongoTemplate);
        LocalDate today = AnalyticsTime.todayKst();

        service.recordDetailView("club-1", "밴드부");

        ArgumentCaptor<Query> query = ArgumentCaptor.forClass(Query.class);
        ArgumentCaptor<Update> update = ArgumentCaptor.forClass(Update.class);
        verify(mongoTemplate).upsert(query.capture(), update.capture(), eq("club_analytics_daily"));
        verifyNoMoreInteractions(mongoTemplate);
        assertEquals("club-1", query.getValue().getQueryObject().getString("clubId"));
        assertEquals(today, query.getValue().getQueryObject().get("date"));
        Document increments = update.getValue().getUpdateObject().get("$inc", Document.class);
        assertEquals(1L, increments.get("detailViewCount"));
        assertEquals(0L, increments.get("detailDurationSumSeconds"));
        assertEquals(0L, increments.get("detailDurationCount"));
    }

    @Test
    void 동아리_ID가_없으면_통계를_기록하지_않는다() {
        ClubAnalyticsRecordService service = new ClubAnalyticsRecordService(mongoTemplate);

        service.recordDetailView(null, "밴드부");
        service.recordDetailView(" ", "밴드부");

        verifyNoInteractions(mongoTemplate);
    }
}

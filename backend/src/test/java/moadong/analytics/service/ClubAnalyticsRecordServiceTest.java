package moadong.analytics.service;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import moadong.analytics.support.AnalyticsTime;
import moadong.global.config.AsyncConfig;
import moadong.util.annotations.UnitTest;
import org.bson.Document;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.MockedStatic;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.time.LocalDate;
import java.util.concurrent.CountDownLatch;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;

@UnitTest
class ClubAnalyticsRecordServiceTest {

    @Mock
    private MongoTemplate mongoTemplate;

    @Mock
    private TaskExecutor analyticsExecutor;

    private final SimpleMeterRegistry registry = new SimpleMeterRegistry();

    @Test
    void 상세_집계_폴백은_조회수_기록_폴백과_별도로_집계한다() {
        ClubAnalyticsRecordService service = new ClubAnalyticsRecordService(mongoTemplate, analyticsExecutor, registry);
        var counter = registry.get("club.detail.aggregate.fallbacks").counter();
        assertEquals(0, counter.count());

        service.recordDetailAggregateFallback();

        assertEquals(1, counter.count());
        assertEquals(0, registry.get("club.detail.view.fallbacks").counter().count());
        verifyNoInteractions(analyticsExecutor, mongoTemplate);
    }

    @Test
    void 비동기_작업이_다음_날_실행돼도_요청일의_조회수만_한_번_증가시킨다() {
        ClubAnalyticsRecordService service = new ClubAnalyticsRecordService(mongoTemplate, analyticsExecutor, registry);
        LocalDate requestDate = LocalDate.of(2026, 12, 10);
        ArgumentCaptor<Runnable> task = ArgumentCaptor.forClass(Runnable.class);

        try (MockedStatic<AnalyticsTime> clock = mockStatic(AnalyticsTime.class)) {
            clock.when(AnalyticsTime::todayKst).thenReturn(requestDate);
            service.recordDetailView("club-1", "밴드부");
            verify(analyticsExecutor).execute(task.capture());
            verifyNoInteractions(mongoTemplate);

            clock.when(AnalyticsTime::todayKst).thenReturn(requestDate.plusDays(1));
            task.getValue().run();
        }

        ArgumentCaptor<Query> query = ArgumentCaptor.forClass(Query.class);
        ArgumentCaptor<Update> update = ArgumentCaptor.forClass(Update.class);
        verify(mongoTemplate).upsert(query.capture(), update.capture(), eq("club_analytics_daily"));
        verifyNoMoreInteractions(mongoTemplate);
        assertEquals("club-1", query.getValue().getQueryObject().getString("clubId"));
        assertEquals(requestDate, query.getValue().getQueryObject().get("date"));
        Document increments = update.getValue().getUpdateObject().get("$inc", Document.class);
        assertEquals(1L, increments.get("detailViewCount"));
        assertEquals(0L, increments.get("detailDurationSumSeconds"));
        assertEquals(0L, increments.get("detailDurationCount"));
    }

    @Test
    void 동아리_ID가_없으면_통계를_기록하지_않는다() {
        ClubAnalyticsRecordService service = new ClubAnalyticsRecordService(mongoTemplate, analyticsExecutor, registry);

        service.recordDetailView(null, "밴드부");
        service.recordDetailView(" ", "밴드부");

        verifyNoInteractions(analyticsExecutor, mongoTemplate);
    }

    @Test
    void 대기열이_가득_차면_초과분만_동기로_기록하고_종료_시_대기_작업을_처리한다() {
        ThreadPoolTaskExecutor pool = new AsyncConfig().analyticsAsyncExecutor();
        pool.initialize();
        CountDownLatch release = new CountDownLatch(1);
        try {
            ClubAnalyticsRecordService service = new ClubAnalyticsRecordService(mongoTemplate, pool, registry);
            for (int i = 0; i < 2; i++) {
                pool.execute(() -> {
                    try {
                        release.await();
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                });
            }
            for (int i = 0; i < 30; i++) {
                service.recordDetailView("club-1", "밴드부");
            }
            assertEquals(30, pool.getQueueSize());
            verifyNoInteractions(mongoTemplate);

            service.recordDetailView("club-2", "연극부");

            assertEquals(1, registry.get("club.detail.view.fallbacks").counter().count());
            verify(mongoTemplate).upsert(any(Query.class), any(Update.class), eq("club_analytics_daily"));
        } finally {
            release.countDown();
            pool.shutdown();
        }
        verify(mongoTemplate, times(31)).upsert(any(Query.class), any(Update.class), eq("club_analytics_daily"));
    }

    @Test
    void 동기_폴백_중_DB_오류는_집계하고_호출자에게_전파하지_않는다() {
        ClubAnalyticsRecordService service = new ClubAnalyticsRecordService(mongoTemplate, analyticsExecutor, registry);
        doThrow(new TaskRejectedException("rejected")).when(analyticsExecutor).execute(any(Runnable.class));
        doThrow(new DataAccessResourceFailureException("unavailable")).when(mongoTemplate)
                .upsert(any(Query.class), any(Update.class), eq("club_analytics_daily"));

        assertDoesNotThrow(() -> service.recordDetailView("club-1", "밴드부"));

        assertEquals(1, registry.get("club.detail.view.failures").counter().count());
    }
}

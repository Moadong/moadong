package moadong.global.config;

import com.mongodb.client.MongoClient;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.data.mongo.MongoDataAutoConfiguration;
import org.springframework.boot.autoconfigure.mongo.MongoAutoConfiguration;
import org.springframework.boot.autoconfigure.task.TaskSchedulingAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

@UnitTest
class AsyncConfigTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(AsyncConfig.class)
            .withConfiguration(AutoConfigurations.of(MongoAutoConfiguration.class, MongoDataAutoConfiguration.class,
                    TaskSchedulingAutoConfiguration.class));

    @Test
    void 탈퇴_정리는_다른_예약_작업과_FCM_발송의_스레드를_점유하지_않는다() {
        runner.withBean(MongoClient.class, () -> mock(MongoClient.class)).run(context -> {
            var cleanup = context.getBean("studentDeletionScheduler", ThreadPoolTaskScheduler.class);
            var regular = context.getBean("taskScheduler", ThreadPoolTaskScheduler.class);
            var fcm = context.getBean("fcmAsync", ThreadPoolTaskExecutor.class);
            var thread = cleanup.submit(Thread::currentThread).get(3, TimeUnit.SECONDS);
            assertThat(regular.submit(Thread::currentThread).get(3, TimeUnit.SECONDS)).isNotSameAs(thread);
            assertThat(fcm.submit(Thread::currentThread).get(3, TimeUnit.SECONDS)).isNotSameAs(thread);
        });
    }

    @Test
    void 조회수_스레드풀이_종료된_뒤에_MongoClient를_닫는다() {
        MongoClient client = mock(MongoClient.class);
        AtomicBoolean terminatedAtClose = new AtomicBoolean();

        runner
                .withBean(MongoClient.class, () -> client, bean -> bean.setDestroyMethodName("close"))
                .run(context -> {
                    var pool = context.getBean("analyticsAsync", ThreadPoolTaskExecutor.class);
                    assertThat(context.getBeanFactory().getDependentBeans("mongoTemplate")).contains("analyticsAsync");
                    doAnswer(invocation -> {
                        terminatedAtClose.set(pool.getThreadPoolExecutor().isTerminated());
                        return null;
                    }).when(client).close();
                });

        verify(client).close();
        assertThat(terminatedAtClose).isTrue();
    }
}

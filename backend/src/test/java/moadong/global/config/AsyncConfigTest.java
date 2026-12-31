package moadong.global.config;

import com.mongodb.client.MongoClient;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.data.mongo.MongoDataAutoConfiguration;
import org.springframework.boot.autoconfigure.mongo.MongoAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

@UnitTest
class AsyncConfigTest {

    @Test
    void 조회수_스레드풀이_종료된_뒤에_MongoClient를_닫는다() {
        MongoClient client = mock(MongoClient.class);
        AtomicBoolean terminatedAtClose = new AtomicBoolean();

        new ApplicationContextRunner()
                .withUserConfiguration(AsyncConfig.class)
                .withConfiguration(AutoConfigurations.of(MongoAutoConfiguration.class, MongoDataAutoConfiguration.class))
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

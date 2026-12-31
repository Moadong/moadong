package moadong.util.config;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;

@TestConfiguration(proxyBeanMethods = false)
public class RedisTestcontainersConfiguration {

    // 로컬 IDE 반복 실행 속도를 위해 opt-in 재사용(~/.testcontainers.properties)을 허용한다.
    // 로컬 재사용을 켠 경우 실행 간 데이터가 남으므로 각 통합 테스트가 직접 데이터를 정리해야 한다.
    private static final GenericContainer<?> REDIS_CONTAINER =
            new GenericContainer<>(DockerImageName.parse("redis:7-alpine"))
                    .withExposedPorts(6379)
                    .withReuse(true);

    @Bean(destroyMethod = "")
    @ServiceConnection(name = "redis")
    GenericContainer<?> redisContainer() {
        return REDIS_CONTAINER;
    }
}

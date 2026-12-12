package moadong.util.config;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.utility.DockerImageName;

@TestConfiguration(proxyBeanMethods = false)
public class MongoTestcontainersConfiguration {

    private static final MongoDBContainer MONGO_CONTAINER =
            new MongoDBContainer(DockerImageName.parse("mongo:7"))
                    .withReuse(true);

    @Bean(destroyMethod = "")
    @ServiceConnection
    MongoDBContainer mongoDbContainer() {
        return MONGO_CONTAINER;
    }
}

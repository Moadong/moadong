package moadong.global.config;

import com.mongodb.MongoException;
import com.mongodb.client.MongoClient;
import java.util.List;
import moadong.club.enums.ApplicationFormStatusReadingConverter;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.provider.mongo.MongoLockProvider;
import net.javacrumbs.shedlock.spring.annotation.EnableSchedulerLock;
import org.bson.Document;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.convert.MongoCustomConversions;
import org.springframework.data.mongodb.core.index.CompoundIndexDefinition;
import org.springframework.retry.interceptor.RetryInterceptorBuilder;
import org.springframework.retry.interceptor.RetryOperationsInterceptor;
import org.springframework.retry.support.RetryTemplate;

@Configuration
@EnableSchedulerLock(defaultLockAtMostFor = "2m", defaultLockAtLeastFor = "30s")
public class MongoConfig {
    private static final int WRITE_CONFLICT = 112;

    @Bean
    public MongoTransactionManager transactionManager(MongoDatabaseFactory dbFactory) {
        return new MongoTransactionManager(dbFactory);
    }

    // 외부 API 호출이 없는 작업만 새 트랜잭션에서 재시도한다. 커밋 결과가 불명확한 경우는 제외한다.
    @Bean
    public RetryOperationsInterceptor mongoWriteConflictRetry() {
        var retry = RetryTemplate.builder().maxAttempts(3).uniformRandomBackoff(30, 100)
                .retryOn(MongoConfig::isWriteConflict).build();
        return RetryInterceptorBuilder.stateless().retryOperations(retry).build();
    }

    private static boolean isWriteConflict(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof OptimisticLockingFailureException) return true;
            if (cause instanceof MongoException error) {
                if (error.hasErrorLabel(MongoException.UNKNOWN_TRANSACTION_COMMIT_RESULT_LABEL)) return false;
                return error.getCode() == WRITE_CONFLICT || error.hasErrorLabel(MongoException.TRANSIENT_TRANSACTION_ERROR_LABEL);
            }
        }
        return false;
    }

    @Bean
    public MongoCustomConversions mongoCustomConversions() {
        return new MongoCustomConversions(List.of(new ApplicationFormStatusReadingConverter()));
    }

    @Bean
    public LockProvider lockProvider(MongoClient mongoClient) {
        return new MongoLockProvider(mongoClient.getDatabase("shedLock"));
    }

    @Bean
    public ApplicationRunner ensureRunnerIndexes(MongoTemplate mongoTemplate) {
        return args -> mongoTemplate.indexOps("runner_scores")
                .ensureIndex(
                        new CompoundIndexDefinition(new Document("nickname", 1).append("date", 1))
                                .unique()
                                .named("nickname_date_unique")
                );
    }

}

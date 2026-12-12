package moadong.util.annotations;

import com.google.firebase.messaging.FirebaseMessaging;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import moadong.util.config.MongoTestcontainersConfiguration;
import moadong.util.config.RedisTestcontainersConfiguration;
import org.junit.jupiter.api.Tag;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@SpringBootTest
@ActiveProfiles("test")
@Import({MongoTestcontainersConfiguration.class, RedisTestcontainersConfiguration.class})
@MockBean(FirebaseMessaging.class)
@Tag(TestTypeConstants.INTEGRATION_TEST)
public @interface IntegrationTest {

}

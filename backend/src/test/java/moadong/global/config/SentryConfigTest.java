package moadong.global.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import io.sentry.IScopes;
import io.sentry.NoOpTransportFactory;
import io.sentry.ScopesAdapter;
import io.sentry.Sentry;
import io.sentry.SentryEvent;
import io.sentry.SentryOptions;
import io.sentry.protocol.SentryTransaction;
import io.sentry.spring.boot.jakarta.SentryAutoConfiguration;
import io.sentry.spring.jakarta.SentrySpringFilter;
import io.sentry.spring.jakarta.tracing.SentryTracingFilter;
import io.sentry.util.ExceptionUtils;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@UnitTest
class SentryConfigTest {

    private static final String TOKEN = "fcm-token-raw-value-1234567890";

    private final SentryConfig sentryConfig = new SentryConfig();
    private final List<SentryEvent> sentEvents = new ArrayList<>();
    private final List<SentryTransaction> sentTransactions = new ArrayList<>();
    private MockMvc mockMvc;

    @RestController
    static class TokenController {
        @GetMapping("/subscribe")
        String subscribe(@RequestParam String fcmToken) {
            return "ok";
        }

        @GetMapping("/subscribe-error")
        String subscribeError(@RequestParam String fcmToken) {
            Sentry.captureException(new IllegalStateException("subscribe failed"));
            return "ok";
        }
    }

    @BeforeEach
    void setUp() {
        // 실제 SDK 필터를 거친 이벤트·트랜잭션에 설정의 콜백을 적용하고, 전송 대신 기록한다.
        Sentry.init(options -> {
            options.setDsn("https://key@o0.ingest.sentry.io/0");
            options.setTracesSampleRate(1.0);
            options.setSendDefaultPii(false);
            options.setTransportFactory(NoOpTransportFactory.getInstance());
            options.setBeforeSend((event, hint) -> {
                sentEvents.add(sentryConfig.removeQueryStringFromEvent().execute(event, hint));
                return null;
            });
            options.setBeforeSendTransaction((transaction, hint) -> {
                sentTransactions.add(sentryConfig.removeQueryStringFromTransaction().execute(transaction, hint));
                return null;
            });
        });
        mockMvc = MockMvcBuilders.standaloneSetup(new TokenController())
                .addFilters(
                        new SentrySpringFilter(ScopesAdapter.getInstance()),
                        new SentryTracingFilter(ScopesAdapter.getInstance()))
                .build();
    }

    @AfterEach
    void tearDown() {
        Sentry.close();
    }

    @Test
    void 정상_응답_트랜잭션에서_쿼리스트링을_지운다() throws Exception {
        mockMvc.perform(get("/subscribe?fcmToken=" + TOKEN));

        assertThat(sentTransactions).hasSize(1);
        SentryTransaction transaction = sentTransactions.get(0);
        assertThat(transaction.getRequest().getUrl()).isEqualTo("http://localhost/subscribe");
        assertThat(transaction.getRequest().getQueryString()).isNull();
    }

    @Test
    void 에러_이벤트에서_쿼리스트링을_지운다() throws Exception {
        mockMvc.perform(get("/subscribe-error?fcmToken=" + TOKEN));

        assertThat(sentEvents).hasSize(1);
        SentryEvent event = sentEvents.get(0);
        assertThat(event.getRequest().getUrl()).isEqualTo("http://localhost/subscribe-error");
        assertThat(event.getRequest().getQueryString()).isNull();
        assertThat(event.getBreadcrumbs())
                .isNotEmpty()
                .allSatisfy(breadcrumb -> assertThat(String.valueOf(breadcrumb.getData())).doesNotContain(TOKEN));
    }

    @Test
    void 스타터가_설정의_콜백_빈을_SDK_옵션에_연결한다() {
        Sentry.close();
        new ApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(SentryAutoConfiguration.class))
                .withUserConfiguration(SentryConfig.class)
                .withPropertyValues("sentry.dsn=https://key@o0.ingest.sentry.io/0")
                .run(context -> {
                    SentryOptions options = context.getBean(IScopes.class).getOptions();
                    assertThat(options.getBeforeSend())
                            .isSameAs(context.getBean(SentryOptions.BeforeSendCallback.class));
                    assertThat(options.getBeforeSendTransaction())
                            .isSameAs(context.getBean(SentryOptions.BeforeSendTransactionCallback.class));
                });
    }

    @Test
    void 권한_거부와_로그인_실패_예외는_환경변수_없이도_무시한다() {
        Sentry.close();
        new ApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(SentryAutoConfiguration.class))
                .withUserConfiguration(SentryConfig.class)
                .withPropertyValues("sentry.dsn=https://key@o0.ingest.sentry.io/0")
                .run(context -> {
                    Set<Class<? extends Throwable>> ignored =
                            context.getBean(IScopes.class).getOptions().getIgnoredExceptionsForType();
                    assertThat(ExceptionUtils.isIgnored(ignored,
                            new AuthorizationDeniedException("denied", new AuthorizationDecision(false)))).isTrue();
                    assertThat(ExceptionUtils.isIgnored(ignored, new AccessDeniedException("denied"))).isTrue();
                    assertThat(ExceptionUtils.isIgnored(ignored, new BadCredentialsException("bad"))).isTrue();
                    assertThat(ExceptionUtils.isIgnored(ignored,
                            new InternalAuthenticationServiceException("db down"))).isFalse();
                    assertThat(ExceptionUtils.isIgnored(ignored, new IllegalStateException("boom"))).isFalse();
                });
    }
}

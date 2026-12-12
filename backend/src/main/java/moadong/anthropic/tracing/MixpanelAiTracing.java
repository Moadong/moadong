package moadong.anthropic.tracing;

import static io.opentelemetry.api.common.AttributeKey.longKey;
import static io.opentelemetry.api.common.AttributeKey.stringKey;

import com.anthropic.models.messages.StructuredMessage;
import com.anthropic.models.messages.Usage;
import io.opentelemetry.api.OpenTelemetry;
import io.opentelemetry.api.common.AttributeKey;
import io.opentelemetry.api.common.Attributes;
import io.opentelemetry.api.trace.Span;
import io.opentelemetry.api.trace.SpanKind;
import io.opentelemetry.api.trace.StatusCode;
import io.opentelemetry.api.trace.Tracer;
import io.opentelemetry.api.metrics.MeterProvider;
import io.opentelemetry.context.Context;
import io.opentelemetry.context.Scope;
import io.opentelemetry.exporter.otlp.http.trace.OtlpHttpSpanExporter;
import io.opentelemetry.sdk.resources.Resource;
import io.opentelemetry.sdk.trace.ReadWriteSpan;
import io.opentelemetry.sdk.trace.ReadableSpan;
import io.opentelemetry.sdk.trace.SdkTracerProvider;
import io.opentelemetry.sdk.trace.SpanProcessor;
import io.opentelemetry.sdk.trace.export.BatchSpanProcessor;
import io.opentelemetry.sdk.trace.export.SpanExporter;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.ServiceConfigurationError;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.BiFunction;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * AI 지원서 초안 생성을 Mixpanel Agent Intelligence로 보내는 전용 트레이서.
 *
 * <p>SdkTracerProvider를 이 클래스 안에만 둔다. 빈이나 GlobalOpenTelemetry로 등록하면 Boot의
 * OpenTelemetryAutoConfiguration이 만드는 OpenTelemetry 빈에 끼워져, 나중에 다른 계측이 붙었을 때
 * AI와 무관한 span까지 Mixpanel로 나갈 수 있다.
 *
 * <p>계측은 초안 생성을 깨뜨리면 안 되므로 모든 메서드가 예외를 삼키고, 전송은 BatchSpanProcessor로
 * 요청 스레드 밖에서 한다. 프롬프트·응답 본문(gen_ai.input/output.messages)은 수집하지 않는다.
 */
@Slf4j
@Component
public class MixpanelAiTracing implements DisposableBean {

    static final String AGENT_NAME = "moadong-application-draft";
    private static final String SCOPE_NAME = "moadong.ai-draft";
    private static final String SERVICE_NAME = "moadong-backend";
    private static final Map<String, String> ENDPOINTS = Map.of(
            "us", "https://ingestion-us.mixpanel.com/v1/ai/otel/traces",
            "eu", "https://ingestion-eu.mixpanel.com/v1/ai/otel/traces",
            "in", "https://ingestion-in.mixpanel.com/v1/ai/otel/traces");

    static final AttributeKey<String> USER_ID = stringKey("user.id");
    static final AttributeKey<String> CONVERSATION_ID = stringKey("gen_ai.conversation.id");
    static final AttributeKey<String> AGENT = stringKey("gen_ai.agent.name");
    static final AttributeKey<String> OPERATION = stringKey("gen_ai.operation.name");
    static final AttributeKey<String> PROVIDER = stringKey("gen_ai.provider.name");
    static final AttributeKey<String> REQUEST_MODEL = stringKey("gen_ai.request.model");
    static final AttributeKey<String> RESPONSE_MODEL = stringKey("gen_ai.response.model");
    static final AttributeKey<Long> INPUT_TOKENS = longKey("gen_ai.usage.input_tokens");
    static final AttributeKey<Long> OUTPUT_TOKENS = longKey("gen_ai.usage.output_tokens");
    static final AttributeKey<Long> CACHE_READ_TOKENS = longKey("gen_ai.usage.cache_read.input_tokens");
    static final AttributeKey<Long> CACHE_WRITE_TOKENS = longKey("gen_ai.usage.cache_write.input_tokens");
    static final AttributeKey<String> ERROR_TYPE = stringKey("error.type");

    // 자식 span이 부모에게서 물려받는 속성. Mixpanel은 user.id 없는 span을 버린다.
    private static final List<AttributeKey<String>> INHERITED = List.of(USER_ID, CONVERSATION_ID, AGENT);

    private final SdkTracerProvider provider; // null이면 꺼진 상태
    private final Tracer tracer;

    @Autowired
    public MixpanelAiTracing(
            // boolean으로 받으면 "yes" 같은 값에서 변환 실패로 앱 기동이 멈춘다. 문자열로 받아 "true"만 켠다.
            @Value("${MIXPANEL_AI_TRACING_ENABLED:false}") String enabled,
            @Value("${MIXPANEL_PROJECT_TOKEN:}") String token,
            @Value("${MIXPANEL_AI_TRACING_REGION:}") String region) {
        this(createProvider("true".equalsIgnoreCase(enabled == null ? "" : enabled.trim()),
                token, region, MixpanelAiTracing::otlpExporter));
    }

    MixpanelAiTracing(SdkTracerProvider provider) {
        this.provider = provider;
        this.tracer = provider == null
                ? OpenTelemetry.noop().getTracer(SCOPE_NAME)
                : provider.get(SCOPE_NAME);
    }

    /** 아무것도 내보내지 않는 인스턴스. */
    public static MixpanelAiTracing disabled() {
        return new MixpanelAiTracing(null);
    }

    static SdkTracerProvider createProvider(boolean enabled, String token, String region,
                                            BiFunction<String, String, SpanExporter> exporterFactory) {
        if (!enabled) {
            return null;
        }
        if (token == null || token.isBlank()) {
            log.warn("MIXPANEL_AI_TRACING_ENABLED=true지만 MIXPANEL_PROJECT_TOKEN이 비어 있어 AI 트레이싱을 끈다.");
            return null;
        }
        String endpoint = region == null ? null : ENDPOINTS.get(region.trim().toLowerCase(Locale.ROOT));
        if (endpoint == null) {
            log.warn("MIXPANEL_AI_TRACING_REGION이 us/eu/in이 아니어서 AI 트레이싱을 끈다. region={}", region);
            return null;
        }
        try {
            SpanExporter exporter = exporterFactory.apply(endpoint, authorizationHeader(token.trim()));
            Resource resource = Resource.getDefault()
                    .merge(Resource.create(Attributes.of(stringKey("service.name"), SERVICE_NAME)));
            log.info("Mixpanel AI 트레이싱 활성화. endpoint={}", endpoint);
            return SdkTracerProvider.builder()
                    .setResource(resource)
                    .addSpanProcessor(new InheritIdentityProcessor())
                    .addSpanProcessor(BatchSpanProcessor.builder(exporter).build())
                    .build();
        } catch (RuntimeException | LinkageError | ServiceConfigurationError e) {
            // HTTP sender 로딩 실패(ServiceLoader)나 okhttp 버전 불일치도 기동을 막지 않고 끈 상태로 둔다.
            log.warn("Mixpanel AI 트레이싱 초기화 실패, 끈 상태로 둔다.", e);
            return null;
        }
    }

    static SpanExporter otlpExporter(String endpoint, String authorization) {
        // 일반 OTEL_EXPORTER_OTLP_* 환경변수를 읽지 않도록 autoconfigure 없이 코드로만 설정한다.
        // 기본 meterProvider는 GlobalOpenTelemetry::getMeterProvider라, 첫 전송 때 전역을 noop으로 영구 고정해
        // 이후 다른 라이브러리의 GlobalOpenTelemetry.set()이 예외를 낸다. 전역을 건드리지 않게 noop을 직접 준다.
        return OtlpHttpSpanExporter.builder()
                .setEndpoint(endpoint)
                .addHeader("Authorization", authorization)
                .setTimeout(Duration.ofSeconds(10))
                .setMeterProvider(MeterProvider::noop)
                .build();
    }

    /** Basic base64("&lt;TOKEN&gt;:"). 끝의 콜론이 빠지면 Mixpanel이 인증을 거부한다. */
    static String authorizationHeader(String token) {
        return "Basic " + Base64.getEncoder()
                .encodeToString((token + ":").getBytes(StandardCharsets.UTF_8));
    }

    /** 초안 생성 1회 = 새 trace 1개의 루트 span. 호출부가 makeCurrent()로 감싸야 chat span이 자식이 된다. */
    public Span startAgentSpan(String userId) {
        try {
            return tracer.spanBuilder("invoke_agent " + AGENT_NAME)
                    .setNoParent()
                    .setSpanKind(SpanKind.INTERNAL)
                    .setAttribute(OPERATION, "invoke_agent")
                    .setAttribute(AGENT, AGENT_NAME)
                    .setAttribute(CONVERSATION_ID, UUID.randomUUID().toString())
                    .setAttribute(USER_ID, userId)
                    .startSpan();
        } catch (RuntimeException e) {
            log.warn("AI 트레이싱 루트 span 시작 실패", e);
            return Span.getInvalid();
        }
    }

    /** 현재 컨텍스트의 루트 아래에 모델 호출 span을 연다. */
    public Span startChatSpan(String requestModel) {
        try {
            return tracer.spanBuilder("chat " + requestModel)
                    .setSpanKind(SpanKind.CLIENT)
                    .setAttribute(OPERATION, "chat")
                    .setAttribute(PROVIDER, "anthropic")
                    .setAttribute(REQUEST_MODEL, requestModel)
                    .startSpan();
        } catch (RuntimeException e) {
            log.warn("AI 트레이싱 chat span 시작 실패", e);
            return Span.getInvalid();
        }
    }

    /**
     * 응답 모델과 토큰 수를 기록한다. Anthropic의 input_tokens에는 캐시 토큰이 빠져 있으므로,
     * Mixpanel 규칙대로 cache read/write를 더한 값을 gen_ai.usage.input_tokens에 넣는다.
     */
    public static void recordResponse(Span span, StructuredMessage<?> message) {
        try {
            span.setAttribute(RESPONSE_MODEL, message.model().asString());
            Usage usage = message.usage();
            long cacheRead = usage.cacheReadInputTokens().orElse(0L);
            long cacheWrite = usage.cacheCreationInputTokens().orElse(0L);
            span.setAttribute(INPUT_TOKENS, usage.inputTokens() + cacheRead + cacheWrite);
            span.setAttribute(OUTPUT_TOKENS, usage.outputTokens());
            span.setAttribute(CACHE_READ_TOKENS, cacheRead);
            span.setAttribute(CACHE_WRITE_TOKENS, cacheWrite);
        } catch (RuntimeException e) {
            log.warn("AI 트레이싱 응답 속성 기록 실패", e);
        }
    }

    /**
     * span을 현재 컨텍스트로 만든다. 실패하면 아무것도 하지 않는 Scope를 돌려주고, close() 실패도 삼킨다.
     * try-with-resources로 감싸도 계측 오류가 초안 생성의 catch로 흘러가 폴백을 일으키지 않게 하려는 것이다.
     */
    public static Scope makeCurrent(Span span) {
        Scope scope;
        try {
            scope = span.makeCurrent();
        } catch (RuntimeException e) {
            log.warn("AI 트레이싱 컨텍스트 설정 실패", e);
            return Scope.noop();
        }
        return () -> {
            try {
                scope.close();
            } catch (RuntimeException e) {
                log.warn("AI 트레이싱 컨텍스트 해제 실패", e);
            }
        };
    }

    /** span을 끝낸다. SdkSpan.end()는 SpanProcessor.onEnd 예외를 잡지 않으므로 여기서 막는다. */
    public static void end(Span span) {
        try {
            span.end();
        } catch (RuntimeException e) {
            log.warn("AI 트레이싱 span 종료 실패", e);
        }
    }

    /** 예외 메시지·스택은 보내지 않고 타입만 남긴다. */
    public static void recordError(Span span, Throwable error) {
        try {
            span.setAttribute(ERROR_TYPE, error.getClass().getName());
            span.setStatus(StatusCode.ERROR, error.getClass().getSimpleName());
        } catch (RuntimeException e) {
            log.warn("AI 트레이싱 오류 기록 실패", e);
        }
    }

    void forceFlush() {
        if (provider != null) {
            provider.forceFlush().join(10, TimeUnit.SECONDS);
        }
    }

    @Override
    public void destroy() {
        if (provider != null) {
            provider.shutdown().join(10, TimeUnit.SECONDS);
        }
    }

    /** 부모 span의 식별 속성을 자식에 복사해, 모든 span에 user.id·gen_ai.conversation.id가 붙게 한다. */
    private static final class InheritIdentityProcessor implements SpanProcessor {

        @Override
        public void onStart(Context parentContext, ReadWriteSpan span) {
            if (!(Span.fromContext(parentContext) instanceof ReadableSpan parent)) {
                return;
            }
            for (AttributeKey<String> key : INHERITED) {
                String value = parent.getAttribute(key);
                if (value != null && span.getAttribute(key) == null) {
                    span.setAttribute(key, value);
                }
            }
        }

        @Override
        public boolean isStartRequired() {
            return true;
        }

        @Override
        public void onEnd(ReadableSpan span) {
        }

        @Override
        public boolean isEndRequired() {
            return false;
        }
    }
}

package moadong.anthropic.tracing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.anthropic.client.AnthropicClient;
import com.anthropic.errors.AnthropicInvalidDataException;
import com.anthropic.errors.InternalServerException;
import com.anthropic.models.messages.Model;
import com.anthropic.models.messages.StructuredContentBlock;
import com.anthropic.models.messages.StructuredMessage;
import com.anthropic.models.messages.StructuredMessageCreateParams;
import com.anthropic.models.messages.StructuredTextBlock;
import com.anthropic.models.messages.Usage;
import io.opentelemetry.api.GlobalOpenTelemetry;
import io.opentelemetry.api.OpenTelemetry;
import io.opentelemetry.api.common.AttributeKey;
import io.opentelemetry.api.trace.Span;
import io.opentelemetry.api.trace.StatusCode;
import io.opentelemetry.context.Scope;
import io.opentelemetry.sdk.testing.exporter.InMemorySpanExporter;
import io.opentelemetry.sdk.trace.SdkTracerProvider;
import io.opentelemetry.sdk.common.CompletableResultCode;
import io.opentelemetry.sdk.trace.data.SpanData;
import io.opentelemetry.sdk.trace.export.SpanExporter;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import moadong.anthropic.dto.DraftQuestion;
import moadong.anthropic.dto.DraftQuestions;
import moadong.anthropic.service.AnthropicQuestionGenerator;
import moadong.club.entity.Club;
import moadong.club.payload.response.ClubApplicationDraftResponse;
import moadong.club.repository.ClubRepository;
import moadong.club.service.AiApplicationDraftService;
import moadong.global.config.properties.AnthropicProperties;
import moadong.global.config.properties.MixpanelAiTracingProperties;
import moadong.user.payload.CustomUserDetails;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;

@UnitTest
class MixpanelAiTracingTest {

    private static final String MODEL = "claude-opus-4-8";

    private InMemorySpanExporter exporter;
    private AnthropicClient anthropicClient;
    private StringRedisTemplate redis;
    private ValueOperations<String, String> valueOps;
    private ClubRepository clubRepository;
    private CustomUserDetails user;

    @BeforeEach
    void setUp() {
        exporter = InMemorySpanExporter.create();
        anthropicClient = mock(AnthropicClient.class, RETURNS_DEEP_STUBS);

        clubRepository = mock(ClubRepository.class);
        Club club = mock(Club.class);
        lenient().when(club.getName()).thenReturn("매니아");
        lenient().when(club.getId()).thenReturn("club-1");
        user = mock(CustomUserDetails.class);
        lenient().when(user.getId()).thenReturn("user-1");
        lenient().when(clubRepository.findClubByUserId("user-1")).thenReturn(Optional.of(club));

        redis = mock(StringRedisTemplate.class);
        lenient().when(redis.execute(any(RedisScript.class), anyList(), anyString(), anyString()))
                .thenReturn(1L);
        valueOps = mock(ValueOperations.class);
        lenient().when(redis.opsForValue()).thenReturn(valueOps);
        lenient().when(valueOps.decrement(anyString())).thenReturn(0L);
    }

    private final List<MixpanelAiTracing> created = new java.util.ArrayList<>();

    @AfterEach
    void tearDown() {
        created.forEach(MixpanelAiTracing::destroy);
    }

    private MixpanelAiTracing track(MixpanelAiTracing tracing) {
        created.add(tracing);
        return tracing;
    }

    private MixpanelAiTracing enabledTracing() {
        return track(new MixpanelAiTracing(MixpanelAiTracing.createProvider(true, "abc", "us", (e, a) -> exporter)));
    }

    private AiApplicationDraftService service(MixpanelAiTracing tracing) {
        AnthropicQuestionGenerator generator = new AnthropicQuestionGenerator(
                anthropicClient, new AnthropicProperties("test-key", MODEL), tracing);
        return new AiApplicationDraftService(clubRepository, generator, redis, tracing);
    }

    @SuppressWarnings("unchecked")
    private void stubSuccessfulResponse() {
        DraftQuestions questions = new DraftQuestions(List.of(
                new DraftQuestion("지원 동기", "설명", "LONG_TEXT", List.of(), true)));
        StructuredTextBlock<DraftQuestions> textBlock = mock(StructuredTextBlock.class);
        when(textBlock.text()).thenReturn(questions);
        StructuredContentBlock<DraftQuestions> block = mock(StructuredContentBlock.class);
        when(block.text()).thenReturn(Optional.of(textBlock));
        stubResponse(block);
    }

    @SuppressWarnings("unchecked")
    private void stubResponse(StructuredContentBlock<DraftQuestions> block) {
        Usage usage = mock(Usage.class);
        when(usage.inputTokens()).thenReturn(100L);
        when(usage.outputTokens()).thenReturn(40L);
        when(usage.cacheReadInputTokens()).thenReturn(Optional.of(20L));
        when(usage.cacheCreationInputTokens()).thenReturn(Optional.of(30L));

        StructuredMessage<DraftQuestions> message = mock(StructuredMessage.class);
        when(message.content()).thenReturn(List.of(block));
        when(message.model()).thenReturn(Model.of(MODEL + "-20261101"));
        when(message.usage()).thenReturn(usage);

        when(anthropicClient.messages().create(any(StructuredMessageCreateParams.class))).thenReturn(message);
    }

    @Test
    @DisplayName("토큰 abc의 Authorization 헤더는 끝의 콜론을 포함해 Basic YWJjOg== 이다")
    void authorizationHeader() {
        assertThat(MixpanelAiTracing.authorizationHeader("abc")).isEqualTo("Basic YWJjOg==");
    }

    @Test
    @DisplayName("생성 1회는 invoke_agent 루트와 chat 자식으로 된 span 트리 1개를 만들고, 모든 span에 식별자를 붙인다")
    void oneGenerationIsOneSpanTree() {
        stubSuccessfulResponse();
        MixpanelAiTracing tracing = enabledTracing();

        ClubApplicationDraftResponse response = service(tracing).generateDraft(user);
        tracing.forceFlush();

        assertThat(response.aiGenerated()).isTrue();
        List<SpanData> spans = exporter.getFinishedSpanItems();
        assertThat(spans).hasSize(2);
        SpanData root = spans.stream().filter(s -> s.getName().startsWith("invoke_agent")).findFirst().orElseThrow();
        SpanData chat = spans.stream().filter(s -> s.getName().startsWith("chat")).findFirst().orElseThrow();

        assertThat(root.getParentSpanContext().isValid()).isFalse();
        assertThat(chat.getTraceId()).isEqualTo(root.getTraceId());
        assertThat(chat.getParentSpanId()).isEqualTo(root.getSpanId());
        assertThat(root.getName()).isEqualTo("invoke_agent " + MixpanelAiTracing.AGENT_NAME);
        assertThat(chat.getName()).isEqualTo("chat " + MODEL);

        for (SpanData span : spans) {
            assertThat(span.getAttributes().get(MixpanelAiTracing.USER_ID)).isEqualTo("user-1");
            assertThat(span.getAttributes().get(MixpanelAiTracing.AGENT)).isEqualTo(MixpanelAiTracing.AGENT_NAME);
            assertThat(span.getStatus().getStatusCode()).isNotEqualTo(StatusCode.ERROR);
        }
        String conversationId = root.getAttributes().get(MixpanelAiTracing.CONVERSATION_ID);
        assertThat(conversationId).isNotBlank();
        assertThat(chat.getAttributes().get(MixpanelAiTracing.CONVERSATION_ID)).isEqualTo(conversationId);

        assertThat(root.getAttributes().get(MixpanelAiTracing.OPERATION)).isEqualTo("invoke_agent");
        assertThat(chat.getAttributes().get(MixpanelAiTracing.OPERATION)).isEqualTo("chat");
        assertThat(chat.getAttributes().get(MixpanelAiTracing.REQUEST_MODEL)).isEqualTo(MODEL);
        assertThat(chat.getAttributes().get(MixpanelAiTracing.RESPONSE_MODEL)).isEqualTo(MODEL + "-20261101");
        // input_tokens = 100 + cache read 20 + cache write 30
        assertThat(chat.getAttributes().get(MixpanelAiTracing.INPUT_TOKENS)).isEqualTo(150L);
        assertThat(chat.getAttributes().get(MixpanelAiTracing.OUTPUT_TOKENS)).isEqualTo(40L);
        assertThat(chat.getAttributes().get(MixpanelAiTracing.CACHE_READ_TOKENS)).isEqualTo(20L);
        assertThat(chat.getAttributes().get(MixpanelAiTracing.CACHE_WRITE_TOKENS)).isEqualTo(30L);

        // 프롬프트·응답 본문(gen_ai.input/output.messages)이나 다른 값이 새로 실리면 여기서 걸린다.
        assertThat(keyNames(root)).containsExactlyInAnyOrder(
                "user.id", "gen_ai.conversation.id", "gen_ai.agent.name", "gen_ai.operation.name");
        assertThat(keyNames(chat)).containsExactlyInAnyOrder(
                "user.id", "gen_ai.conversation.id", "gen_ai.agent.name", "gen_ai.operation.name",
                "gen_ai.provider.name", "gen_ai.request.model", "gen_ai.response.model",
                "gen_ai.usage.input_tokens", "gen_ai.usage.output_tokens",
                "gen_ai.usage.cache_read.input_tokens", "gen_ai.usage.cache_write.input_tokens");
    }

    private static List<String> keyNames(SpanData span) {
        return span.getAttributes().asMap().keySet().stream().map(AttributeKey::getKey).toList();
    }

    @Test
    @DisplayName("생성마다 새 trace와 새 대화 id를 쓴다")
    void eachGenerationIsNewTrace() {
        stubSuccessfulResponse();
        MixpanelAiTracing tracing = enabledTracing();
        AiApplicationDraftService service = service(tracing);

        service.generateDraft(user);
        service.generateDraft(user);
        tracing.forceFlush();

        List<SpanData> roots = exporter.getFinishedSpanItems().stream()
                .filter(s -> s.getName().startsWith("invoke_agent")).toList();
        assertThat(roots).hasSize(2);
        assertThat(roots.get(0).getTraceId()).isNotEqualTo(roots.get(1).getTraceId());
        assertThat(roots.get(0).getAttributes().get(MixpanelAiTracing.CONVERSATION_ID))
                .isNotEqualTo(roots.get(1).getAttributes().get(MixpanelAiTracing.CONVERSATION_ID));
    }

    @Test
    @DisplayName("모델 호출이 실패하면 두 span 모두 ERROR와 error.type을 남기고, 폴백·한도 환불은 그대로 동작한다")
    void apiFailureMarksSpansErrorAndKeepsFallback() {
        when(anthropicClient.messages().create(any(StructuredMessageCreateParams.class)))
                .thenThrow(mock(InternalServerException.class));
        MixpanelAiTracing tracing = enabledTracing();

        ClubApplicationDraftResponse response = service(tracing).generateDraft(user);
        tracing.forceFlush();

        assertThat(response.aiGenerated()).isFalse();
        verify(valueOps).decrement(anyString());
        List<SpanData> spans = exporter.getFinishedSpanItems();
        assertThat(spans).hasSize(2);
        for (SpanData span : spans) {
            assertThat(span.getStatus().getStatusCode()).isEqualTo(StatusCode.ERROR);
            assertThat(span.getAttributes().get(MixpanelAiTracing.ERROR_TYPE))
                    .startsWith(InternalServerException.class.getName());
            assertThat(span.getAttributes().get(MixpanelAiTracing.USER_ID)).isEqualTo("user-1");
        }
    }

    @Test
    @DisplayName("응답 JSON 파싱이 실패해도 chat span에 ERROR와 error.type이 남는다")
    @SuppressWarnings("unchecked")
    void lazyParseFailureMarksChatSpanError() {
        StructuredTextBlock<DraftQuestions> broken = mock(StructuredTextBlock.class);
        when(broken.text()).thenThrow(new AnthropicInvalidDataException("truncated"));
        StructuredContentBlock<DraftQuestions> block = mock(StructuredContentBlock.class);
        when(block.text()).thenReturn(Optional.of(broken));
        stubResponse(block);
        MixpanelAiTracing tracing = enabledTracing();

        ClubApplicationDraftResponse response = service(tracing).generateDraft(user);
        tracing.forceFlush();

        assertThat(response.aiGenerated()).isFalse();
        SpanData chat = exporter.getFinishedSpanItems().stream()
                .filter(span -> span.getName().startsWith("chat")).findFirst().orElseThrow();
        assertThat(chat.getStatus().getStatusCode()).isEqualTo(StatusCode.ERROR);
        assertThat(chat.getAttributes().get(MixpanelAiTracing.ERROR_TYPE))
                .isEqualTo(AnthropicInvalidDataException.class.getName());
    }

    @Test
    @DisplayName("킬 스위치가 꺼져 있으면 exporter를 만들지 않고 아무 span도 내보내지 않는다")
    void killSwitchOffExportsNothing() {
        stubSuccessfulResponse();
        AtomicInteger exporterCreated = new AtomicInteger();
        SdkTracerProvider provider = MixpanelAiTracing.createProvider(false, "abc", "us", (e, a) -> {
            exporterCreated.incrementAndGet();
            return exporter;
        });
        MixpanelAiTracing tracing = new MixpanelAiTracing(provider);

        ClubApplicationDraftResponse response = service(tracing).generateDraft(user);
        tracing.forceFlush();

        assertThat(provider).isNull();
        assertThat(exporterCreated).hasValue(0);
        assertThat(response.aiGenerated()).isTrue();
        assertThat(exporter.getFinishedSpanItems()).isEmpty();
    }

    @Test
    @DisplayName("켜져 있어도 토큰이 비었거나 리전이 us/eu/in이 아니면 끈 상태로 둔다")
    void missingTokenOrUnknownRegionDisables() {
        assertThat(MixpanelAiTracing.createProvider(true, "", "us", (e, a) -> exporter)).isNull();
        assertThat(MixpanelAiTracing.createProvider(true, "abc", "", (e, a) -> exporter)).isNull();
        assertThat(MixpanelAiTracing.createProvider(true, "abc", "kr", (e, a) -> exporter)).isNull();
    }

    @Test
    @DisplayName("리전은 대소문자와 공백을 무시하고 해당 리전 엔드포인트로 보낸다")
    void regionSelectsEndpoint() {
        String[] captured = new String[2];
        SdkTracerProvider provider = MixpanelAiTracing.createProvider(true, " abc ", " EU ", (e, a) -> {
            captured[0] = e;
            captured[1] = a;
            return exporter;
        });

        assertThat(provider).isNotNull();
        assertThat(captured[0]).isEqualTo("https://ingestion-eu.mixpanel.com/v1/ai/otel/traces");
        assertThat(captured[1]).isEqualTo("Basic YWJjOg==");
        provider.shutdown();
    }

    @Test
    @DisplayName("exporter 생성이 실패하면 끈 상태가 되고 초안 생성은 그대로 된다")
    void exporterCreationFailureDisables() {
        stubSuccessfulResponse();
        SdkTracerProvider provider = MixpanelAiTracing.createProvider(true, "abc", "us", (e, a) -> {
            throw new IllegalStateException("boom");
        });

        assertThat(provider).isNull();
        assertThat(service(new MixpanelAiTracing(provider)).generateDraft(user).aiGenerated()).isTrue();
    }

    @Test
    @DisplayName("span 종료·컨텍스트 설정·해제가 예외를 던져도 밖으로 새지 않는다")
    void helpersSwallowTracingErrors() {
        Span span = mock(Span.class);
        org.mockito.Mockito.doThrow(new IllegalStateException("end")).when(span).end();
        when(span.makeCurrent()).thenThrow(new IllegalStateException("makeCurrent"));
        MixpanelAiTracing.end(span);
        try (Scope ignored = MixpanelAiTracing.makeCurrent(span)) {
            assertThat(ignored).isSameAs(Scope.noop());
        }

        Span closeFails = mock(Span.class);
        when(closeFails.makeCurrent()).thenReturn(() -> {
            throw new IllegalStateException("close");
        });
        try (Scope ignored = MixpanelAiTracing.makeCurrent(closeFails)) {
            assertThat(ignored).isNotNull();
        }
    }

    @Test
    @DisplayName("OTLP exporter가 전송해도 GlobalOpenTelemetry를 noop으로 고정하지 않는다")
    void exportDoesNotPinGlobalOpenTelemetry() {
        GlobalOpenTelemetry.resetForTest();
        try {
            stubSuccessfulResponse();
            MixpanelAiTracing tracing = track(new MixpanelAiTracing(MixpanelAiTracing.createProvider(true, "abc", "us",
                    (e, auth) -> MixpanelAiTracing.otlpExporter("http://127.0.0.1:1/v1/ai/otel/traces", auth))));

            service(tracing).generateDraft(user);
            tracing.forceFlush();

            // 전역이 이미 noop으로 고정됐다면 set()이 IllegalStateException을 던진다.
            GlobalOpenTelemetry.set(OpenTelemetry.noop());
        } finally {
            GlobalOpenTelemetry.resetForTest();
        }
    }

    @Test
    @DisplayName("설정은 mixpanel.ai-tracing.* 키로 받고, enabled는 \"true\"일 때만 켠다")
    void bindsAiTracingProperties() {
        MixpanelAiTracingProperties props = new Binder(new MapConfigurationPropertySource(java.util.Map.of(
                "mixpanel.ai-tracing.enabled", "TRUE ",
                "mixpanel.ai-tracing.project-token", "abc",
                "mixpanel.ai-tracing.region", "eu")))
                .bind("mixpanel.ai-tracing", MixpanelAiTracingProperties.class).get();

        assertThat(props.isEnabled()).isTrue();
        assertThat(props.projectToken()).isEqualTo("abc");
        assertThat(props.region()).isEqualTo("eu");
        assertThat(new MixpanelAiTracingProperties("yes", "abc", "eu").isEnabled()).isFalse();
        assertThat(new MixpanelAiTracingProperties(null, null, null).isEnabled()).isFalse();
    }

    @Test
    @DisplayName("Mixpanel에 닿지 못해도 초안 생성은 실패하지 않는다")
    void unreachableEndpointDoesNotBreakGeneration() {
        stubSuccessfulResponse();
        MixpanelAiTracing tracing = track(new MixpanelAiTracing(MixpanelAiTracing.createProvider(true, "abc", "us",
                (e, auth) -> MixpanelAiTracing.otlpExporter("http://127.0.0.1:1/v1/ai/otel/traces", auth))));

        ClubApplicationDraftResponse response = service(tracing).generateDraft(user);
        tracing.forceFlush();

        assertThat(response.aiGenerated()).isTrue();
    }

    @Test
    @DisplayName("전송은 요청 스레드가 아니라 배치 스레드에서 일어난다")
    void exportRunsOffRequestThread() {
        stubSuccessfulResponse();
        Thread requestThread = Thread.currentThread();
        AtomicReference<Thread> exportThread = new AtomicReference<>();
        SpanExporter recording = new SpanExporter() {
            @Override
            public CompletableResultCode export(Collection<SpanData> spans) {
                exportThread.compareAndSet(null, Thread.currentThread());
                return CompletableResultCode.ofSuccess();
            }

            @Override
            public CompletableResultCode flush() {
                return CompletableResultCode.ofSuccess();
            }

            @Override
            public CompletableResultCode shutdown() {
                return CompletableResultCode.ofSuccess();
            }
        };
        MixpanelAiTracing tracing = track(new MixpanelAiTracing(
                MixpanelAiTracing.createProvider(true, "abc", "us", (e, a) -> recording)));

        service(tracing).generateDraft(user);
        tracing.forceFlush();

        assertThat(exportThread.get()).isNotNull().isNotSameAs(requestThread);
    }
}

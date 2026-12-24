package moadong.sse.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.ConcurrentSkipListMap;
import moadong.club.enums.ApplicantStatus;
import moadong.club.payload.dto.ApplicantStatusEvent;
import moadong.club.repository.ClubApplicationFormsRepository;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@UnitTest
class ApplicantsStatusShareSseUnitTest {

    private static final String CLUB_ID = "club-id";
    private static final String FORM_ID = "form-id";

    @InjectMocks
    private ApplicantsStatusShareSse applicantsStatusShareSse;

    @Mock
    private ClubApplicationFormsRepository clubApplicationFormsRepository;
    @Mock
    private RedisTemplate<String, Object> redisTemplate;
    @Mock
    private RedisMessageListenerContainer redisMessageListenerContainer;
    @Mock
    private ObjectMapper objectMapper;

    private SseEmitter brokenEmitter;
    private SseEmitter healthyEmitter;
    private Map<String, SseEmitter> clubEmitters;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() throws IOException {
        brokenEmitter = mock(SseEmitter.class);
        healthyEmitter = mock(SseEmitter.class);

        // 클라이언트가 끊긴 연결: send가 IOException을 던진다. 직렬화 실패 테스트에서 덮어쓰므로 lenient로 둔다.
        lenient().doThrow(new IOException("Broken pipe")).when(brokenEmitter).send(any(SseEmitter.SseEventBuilder.class));
        // Tomcat은 onError 처리 뒤 애플리케이션 스레드가 AsyncContext를 건드리면 IllegalStateException을 던진다.
        // 수정 후에는 호출되지 않아야 하므로 lenient로 둔다.
        lenient().doThrow(new IllegalStateException("AsyncContext already completed"))
                .when(brokenEmitter).completeWithError(any());

        // 운영 코드처럼 순회 중 제거가 가능하면서, 키 정렬로 끊긴 연결("_broken")이 순회 순서상 앞에 오게 한다
        clubEmitters = new ConcurrentSkipListMap<>();
        clubEmitters.put(FORM_ID + "_broken", brokenEmitter);
        clubEmitters.put(FORM_ID + "_healthy", healthyEmitter);

        Map<String, Map<String, SseEmitter>> sseConnections =
                (Map<String, Map<String, SseEmitter>>) ReflectionTestUtils.getField(applicantsStatusShareSse, "sseConnections");
        sseConnections.put(CLUB_ID, clubEmitters);
    }

    @Test
    @DisplayName("하트비트 전송 중 한 연결이 끊겨 있어도 예외 없이 나머지 연결에 ping을 보내고, 끊긴 연결에 completeWithError를 부르지 않는다")
    void sendHeartBeat_skipsBrokenEmitterWithoutCompletingIt() throws IOException {
        assertThatCode(() -> applicantsStatusShareSse.sendHeartBeat()).doesNotThrowAnyException();

        verify(healthyEmitter).send(any(SseEmitter.SseEventBuilder.class));
        verify(brokenEmitter, never()).completeWithError(any());
    }

    @Test
    @DisplayName("상태 변경 이벤트 전송 중 한 연결이 끊겨 있으면 맵에서만 빼고 completeWithError를 부르지 않는다")
    void broadcast_removesBrokenEmitterWithoutCompletingIt() throws IOException {
        applicantsStatusShareSse.onMessage(statusChangedMessage(), null);

        verify(healthyEmitter).send(any(SseEmitter.SseEventBuilder.class));
        verify(brokenEmitter, never()).completeWithError(any());
        assertThat(clubEmitters).containsOnlyKeys(FORM_ID + "_healthy");
    }

    @Test
    @DisplayName("상태 변경 이벤트 전송이 IOException이 아닌 예외로 실패하면 맵에서 빼고 completeWithError로 직접 닫는다")
    void broadcast_completesEmitterWhenSendFailsWithoutIOException() throws IOException {
        // 메시지 컨버터 직렬화 실패는 ResponseBodyEmitter가 IllegalStateException으로 감싸 던진다
        IllegalStateException sendFailure = new IllegalStateException("Failed to send");
        doThrow(sendFailure).when(brokenEmitter).send(any(SseEmitter.SseEventBuilder.class));

        assertThatCode(() -> applicantsStatusShareSse.onMessage(statusChangedMessage(), null))
                .doesNotThrowAnyException();

        verify(brokenEmitter).completeWithError(sendFailure);
        verify(healthyEmitter).send(any(SseEmitter.SseEventBuilder.class));
        assertThat(clubEmitters).containsOnlyKeys(FORM_ID + "_healthy");
    }

    private Message statusChangedMessage() throws IOException {
        Message message = mock(Message.class);
        byte[] body = "{}".getBytes(StandardCharsets.UTF_8);
        when(message.getChannel())
                .thenReturn(("sse:applicant-status:" + CLUB_ID + ":" + FORM_ID).getBytes(StandardCharsets.UTF_8));
        when(message.getBody()).thenReturn(body);
        when(objectMapper.readValue(body, ApplicantStatusEvent.class))
                .thenReturn(new ApplicantStatusEvent("applicant-id", ApplicantStatus.SUBMITTED, "", LocalDateTime.now(), CLUB_ID, FORM_ID));
        return message;
    }
}

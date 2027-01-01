package moadong.user.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.config.AppleLoginProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

@Component
public class AppleNotificationVerifier {
    private final AppleIdTokenVerifier appleIdTokenVerifier;
    private final ObjectMapper objectMapper;
    private final String serviceId;
    private final String primaryAppId;

    public AppleNotificationVerifier(AppleIdTokenVerifier appleIdTokenVerifier, ObjectMapper objectMapper,
            AppleLoginProperties appleLoginProperties,
            @Value("${apple.login.primary-app-id:com.moadong.moadong}") String primaryAppId) {
        this.appleIdTokenVerifier = appleIdTokenVerifier;
        this.objectMapper = objectMapper;
        this.serviceId = appleLoginProperties.clientId();
        this.primaryAppId = primaryAppId;
    }

    public record Event(String type, String subject, long timeMillis) {}

    public Event verify(String payload) {
        var token = appleIdTokenVerifier.decode(payload, true);
        List<String> audience = token.getAudience();
        Instant now = Instant.now();
        // Apple 서버 알림에는 로그인 ID 토큰과 달리 exp가 없을 수 있다.
        if (audience == null || audience.size() != 1 || !StringUtils.hasText(audience.get(0))
                || !(audience.get(0).equals(primaryAppId) || audience.get(0).equals(serviceId))
                || !StringUtils.hasText(token.getId()) || token.getIssuedAt() == null
                || token.getIssuedAt().isAfter(now.plusSeconds(60))
                || (token.getExpiresAt() != null && !token.getExpiresAt().isAfter(now))) {
            throw invalid();
        }

        JsonNode event = parse(token.getClaim("events"));
        String type = event.path("type").textValue();
        String subject = event.path("sub").textValue();
        JsonNode timestamp = event.path("event_time");
        if (!StringUtils.hasText(type) || !StringUtils.hasText(subject) || !timestamp.isIntegralNumber()
                || !timestamp.canConvertToLong() || timestamp.longValue() <= 0) {
            throw invalid();
        }
        // 문서 예시는 초, 일부 알림은 밀리초 단위다.
        long raw = timestamp.longValue();
        long millis = raw < 10_000_000_000L ? raw * 1000 : raw;
        if (millis > token.getIssuedAt().plusSeconds(60).toEpochMilli()) throw invalid();
        return new Event(type, subject, millis);
    }

    private JsonNode parse(Object events) {
        try {
            JsonNode node = events instanceof String text ? objectMapper.readTree(text) : objectMapper.valueToTree(events);
            if (node == null || !node.isObject()) throw invalid();
            return node;
        } catch (JsonProcessingException e) {
            throw invalid();
        }
    }

    private RestApiException invalid() {
        return new RestApiException(ErrorCode.APPLE_NOTIFICATION_INVALID);
    }
}

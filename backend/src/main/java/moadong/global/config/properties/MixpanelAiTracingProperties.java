package moadong.global.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * AI 초안 생성 트레이싱 설정. 키는 mixpanel.ai-tracing.enabled / project-token / region.
 *
 * <p>enabled를 boolean으로 받으면 "yes" 같은 값에서 변환 실패로 앱 기동이 멈춘다. 문자열로 받아 "true"만 켠다.
 */
@ConfigurationProperties(prefix = "mixpanel.ai-tracing")
public record MixpanelAiTracingProperties(String enabled, String projectToken, String region) {

    public boolean isEnabled() {
        return enabled != null && "true".equalsIgnoreCase(enabled.trim());
    }
}

package moadong.user.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "apple.login")
public record AppleLoginProperties(
        String clientId,
        String teamId,
        String keyId,
        String privateKey
) {
}

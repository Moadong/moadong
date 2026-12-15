package moadong.global.config;

import io.sentry.SentryBaseEvent;
import io.sentry.SentryOptions;
import io.sentry.protocol.Request;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 쿼리스트링에는 FCM 토큰 같은 식별자가 실린다(GET /api/fcm/subscribe?fcmToken=...).
 * send-default-pii=false여도 SDK는 쿼리스트링을 이벤트와 트랜잭션에 그대로 담으므로 전송 직전에 지운다.
 * 스타터는 콜백 타입마다 빈을 하나만 받으므로, 전송 전 처리를 더할 때는 새 빈을 만들지 말고 여기 콜백에 합친다.
 */
@Configuration
public class SentryConfig {

    @Bean
    public SentryOptions.BeforeSendCallback removeQueryStringFromEvent() {
        return (event, hint) -> {
            removeQueryString(event);
            return event;
        };
    }

    @Bean
    public SentryOptions.BeforeSendTransactionCallback removeQueryStringFromTransaction() {
        return (transaction, hint) -> {
            removeQueryString(transaction);
            return transaction;
        };
    }

    private static void removeQueryString(SentryBaseEvent event) {
        Request request = event.getRequest();
        if (request != null) {
            request.setQueryString(null);
        }
    }
}

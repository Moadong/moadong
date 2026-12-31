package moadong.global.config;

import io.sentry.Sentry;
import io.sentry.SentryBaseEvent;
import io.sentry.SentryOptions;
import io.sentry.protocol.Request;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authorization.AuthorizationDeniedException;

/**
 * 환경마다 달라지는 값(DSN, environment)은 Infisical 환경변수로 넣고,
 * 코드와 맞물려 함께 바뀌어야 하는 설정은 여기 둔다.
 * 스타터는 콜백 타입마다 빈을 하나만 받으므로, 전송 전 처리를 더할 때는 새 빈을 만들지 말고 여기 콜백에 합친다.
 */
@Configuration
public class SentryConfig {

    /**
     * 권한 거부와 로그인 실패 예외는 GlobalExceptionHandler가 처리하지 않아서,
     * 그대로 두면 토큰 만료·미인증 요청·비밀번호 오입력마다 에러 이벤트가 생긴다.
     * SDK는 하위 클래스를 무시하지 않고 정확한 클래스만 비교하므로 하나씩 적는다.
     * 없는 아이디는 InternalAuthenticationServiceException으로 감싸져 나오는데,
     * 이 예외는 로그인 중 DB 장애도 감싸므로 여기 넣지 않는다.
     */
    @Bean
    public Sentry.OptionsConfiguration<SentryOptions> ignoreAuthFailureExceptions() {
        return options -> {
            options.addIgnoredExceptionForType(AuthorizationDeniedException.class);
            options.addIgnoredExceptionForType(AccessDeniedException.class);
            options.addIgnoredExceptionForType(BadCredentialsException.class);
        };
    }

    /**
     * 쿼리스트링에는 FCM 토큰 같은 식별자가 실린다(GET /api/fcm/subscribe?fcmToken=...).
     * send-default-pii=false여도 SDK는 쿼리스트링을 이벤트와 트랜잭션에 그대로 담으므로 전송 직전에 지운다.
     */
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

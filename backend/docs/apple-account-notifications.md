# Apple 로그인 계정 변경 알림

## 운영 적용 순서

1. Apple Developer에서 웹 Services ID가 연결된 Primary App ID를 확인한다. 알림의 수신자는 기존 `apple.login.client-id`와 `apple.login.primary-app-id` 중 하나여야 한다. 후자의 기본값은 iOS 번들 ID인 `com.moadong.moadong`이다. 다른 앱이 그룹의 Primary라면 실제 식별자로 설정한다.
2. 모든 백엔드 인스턴스에 배포를 완료한다. 이전 버전은 알림을 받지 못하고 해제된 세션을 구별하지 못한다.
3. Apple Developer의 Identifiers → Primary App ID → Sign in with Apple → Configure → Server-to-Server Notification Endpoint에 아래 주소를 등록한다. 기존 주소가 있으면 같은 그룹에서 사용하는 서비스를 확인한 뒤 변경한다. 웹 로그인 Return URL은 그대로 둔다.

```text
https://api.moadong.com/auth/student/oauth/apple/notifications
```

## 처리와 검증

- Apple의 JSON POST 요청에서 `payload`의 서명, 발급자, 수신자와 이벤트를 검증한다. 원문과 사용자 식별자를 로그에 남기지 않는다.
- `consent-revoked`, `account-deleted` 모두 이벤트 시각까지의 세션을 무효화하고 해당 기기의 푸시 연결을 끊는다. FCM 토픽 해제 작업은 트랜잭션에 함께 저장하고 커밋 후 실행한다. 이미 발송한 알림이나 해제 완료 전의 토픽 알림은 도착할 수 있다.
- 모아동 계정, 프로필, 우체통과 구독 목록은 보존한다. 사용자가 직접 요청하는 모아동 회원 탈퇴는 별도 절차다. Apple 계정을 영구 삭제하면 기존 계정으로 재인증할 수 없으므로 데이터 삭제 요청을 받을 때 별도 본인 확인이 필요하다.
- 이메일 전달 상태 변경은 무시한다. 같은 알림이 반복되거나 뒤늦게 도착해도 그 이후 인증한 세션과 그 세션으로 다시 등록한 기기는 유지한다.
- 로컬에서는 `./gradlew integrationTest --tests moadong.user.AppleNotificationTest`로 모의 서명과 저장 결과를 확인한다. 운영 연결 후에는 전용 테스트 계정의 Apple 로그인 연결을 해제하고 기존 세션 거부, 기기 연결 해제와 토픽 정리 결과를 확인한다. 다시 같은 계정으로 동의하고 구독 복원을 확인한다. Apple 계정 영구 삭제는 모의 이벤트로만 검증한다.

[Apple 계정 변경 알림 명세](https://developer.apple.com/documentation/signinwithapple/processing-changes-for-sign-in-with-apple-accounts) · [알림 수신 주소 설정](https://developer.apple.com/help/account/capabilities/enabling-server-to-server-notifications)

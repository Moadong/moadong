# 학생 회원 탈퇴 구현 계획

> 백엔드와 웹, 앱의 요청 형식을 먼저 맞추고 각 영역을 독립적으로 검증한다.

**목표** 학생 계정을 본인 확인 후 즉시 삭제한다.
**구조** 기존 OAuth 콜백과 앱 인증 티켓을 재사용하고 삭제는 서버 한 곳에서 처리한다.
**기술** Java 17, Spring, MongoDB, Redis, React, Expo.
[탈퇴 정책과 설계](../specs/2027-01-01-student-withdrawal-design.md)

## 작업 범위
실제 계정 삭제와 알림 발송 없이 로컬에서 확인한다. API 응답은 기존 data 래퍼를 쓴다.

## 검토 항목
제공사 불일치, 동일 증명 재전송, 탈퇴 후 토큰 재사용, 계정 전환, 외부 처리 실패를 확인한다.

## 작업
- [x] BE StudentWithdrawalController와 서비스 테스트부터 작성한다. GET /api/student/account → {provider,nickname}, DELETE /api/student/account {ticket,verifier}는 앱에서 인증한 계정과 일치해야 한다. provider는 소문자다.
- [x] POST /auth/student/oauth/withdrawal/verify {provider,code,redirectUri} → {proof,nickname,accountId}, DELETE /auth/student/oauth/withdrawal {proof}는 기존 계정만 처리한다. 두 DELETE 모두 data는 "ok". Apple 해제 오류와 미가입은 삭제 금지.
- [x] BE StudentAccountDeletionService와 연관 데이터 정리, 탈퇴 후 접근 차단을 검증한다. ./gradlew unitTest 및 가능한 통합 테스트를 실행한다.
- [x] 앱 services/webview-session.ts에 STUDENT_WITHDRAW 요청을 연결하고 네이티브 확인 후 기존 인증과 동일한 시작 및 콜백을 거쳐 DELETE한다. 중복, 취소와 성공 정리 테스트 후 타입을 확인한다.
- [x] FE Header, Footer, AppRoutes, StudentWebGate, StudentOAuthCallbackPage 및 회원 탈퇴 화면에 테스트를 먼저 작성한다. 앱은 전용 메시지로 네이티브 처리를 시작한다. 웹은 별도 인증 상태와 명시적 확인을 거친다. Jest, 타입, 모바일 화면을 확인한다.

# 학생 앱 로그인과 구독 보존 구현 계획

> 체크한 항목은 로컬 구현과 자동 검증 기준이다. 실기기와 개발 서버에서 확인할 항목은 마지막에 분리했다.

**Goal** 기존·신규 학생 모두 앱에서 로그인하고, 기기 구독과 알림 설정을 보존하며, 일반 학생 웹은 홈만 공개한다.

**Architecture** 서버가 익명 구독 전환과 일회성 앱 로그인 교환을 처리한다. 앱이 세션을 관리하고 신뢰하는 웹뷰에만 접근 토큰을 전달한다. 웹 제한은 앱 연동 검증 후 켤 수 있도록 분리한다.

**Tech Stack** Java 17, Spring Boot, MongoDB, Redis, Expo 54, React Native, TypeScript, React Router, Mixpanel

**Spec** [학생 웹 공개 범위와 앱 로그인 정책](../specs/2026-12-31-student-login-policy-design.md)

## 공통 조건

백엔드는 `~/Desktop/moadong-be/moadong/backend`, 웹은 현재 작업공간의 `frontend`를 사용한다. 앱은 `Moadong/moadong-react-native`의 `origin/main`에서 별도 작업 트리를 만든다. 기존 앱과 관리자 웹을 유지하고 로그아웃 GET 제거, 운영 설정 변경, 배포는 제외한다. 인증 코드, 토큰, 기기 식별자를 로그나 분석 이벤트에 넣지 않는다.

## Review Focus

- 같은 기기에서 계정이 바뀌면 이전 계정의 구독과 알림이 노출될 수 있다.
- 등록과 조회가 경합하거나 FCM 교체가 실패하면 구독이 사라질 수 있다.
- 취소하거나 만료된 로그인 요청이 다시 사용될 수 있다.
- 로그아웃 직전에 시작한 갱신이 네이티브 또는 웹뷰의 이전 세션을 복원할 수 있다.
- 공유 주소, 푸시, 인증 콜백이 앱 설치 안내로 반복 이동할 수 있다.

### Task 1: 백엔드 구독 보존

- [x] `src/test/java/moadong/fcm/service/StudentFcmTokenServiceTest.java`에 익명 [A,B]와 계정 [B,C]의 결과가 [B,C,A]이고 반복 요청에도 동일한지 검증한다. 계정 간 전환, 등록 실패, 다른 기기, 미반영 구독, 구버전 요청을 포함한다.
- [x] `./gradlew unitTest --tests '*StudentFcmTokenServiceTest'`로 기존 동작의 실패를 확인한다.
- [x] `src/main/java/moadong/fcm/controller/StudentFcmController.java`, `fcm/service/StudentFcmTokenService.java`에서 기존 PUT `/api/student/fcm-token`을 확장한다. 첫 로그인에서만 이전 익명 인증과 서버에 등록된 기기 토큰의 일치를 확인한다. UUID만으로 이전하지 않는다. 기존 계정 구독에 검증한 익명 구독을 중복 없이 추가하고, 다른 소셜 계정의 목록은 분리한다. FCM 교체 실패 시 재시도할 수 있도록 원본을 보존한다.
- [x] `./gradlew unitTest --tests '*StudentFcm*'`와 MongoDB 통합 테스트에서 구독 조회, 재시도, 로그아웃 시 기기 연결 해제와 재로그인 후 복원을 확인한다.

### Task 2: 시스템 브라우저 로그인과 앱 세션

- [x] 백엔드 `src/test/java/moadong/user/StudentAppLoginTest.java`와 웹 `src/pages/CallbackPage/StudentOAuthCallbackPage.test.tsx`에서 잘못된 state, 다른 검증값, 취소, 만료, 재사용 거부와 기존 웹 콜백 유지를 먼저 검증한다.
- [x] `./gradlew integrationTest --tests '*StudentAppLoginTest'`와 웹의 `npm test -- --runInBand StudentOAuthCallbackPage`에서 실패를 확인한다.
- [x] `user/controller/StudentAppLoginController.java`, `user/service/StudentAppLoginService.java`에 앱용 POST `/auth/student/oauth/app/{start,complete,exchange,cancel,refresh,logout}`를 추가한다. 앱은 임의 검증값의 S256 챌린지를 등록한다. 웹 `src/apis/studentAuth.ts`와 `StudentOAuthCallbackPage.tsx`는 기존 HTTPS 콜백으로 받은 앱 요청만 서버에 완료 처리한다. 앱 복귀 주소는 고정하고 JWT와 제공사 인가 코드를 넣지 않는다. 서버는 짧게 만료되는 일회성 교환 요청과 검증값을 확인한 뒤 `StudentOAuthService`를 재사용한다. 웹의 쿠키 응답과 앱의 갱신 자격 증명을 분리한다.
- [x] 위 테스트와 기존 학생 인증 테스트에서 세 제공사, 갱신 회전과 로그아웃 후 재발급 거부를 확인한다.

### Task 3: 앱과 웹뷰 연동

- [x] 앱 `tests/student-session.test.ts`, `tests/app-bootstrap.test.ts`에서 동시 401에 갱신 한 번, 로그아웃 이후 늦은 응답 무시, 등록 후 조회, 실패 시 캐시 보존, 로그인 취소 시 보호 화면 미노출을 검증한다. 웹 `src/apis/auth/studentFetch.test.ts`에 앱 세션에서 익명 재발급을 하지 않는 경우를 추가한다.
- [x] 앱의 Node 테스트와 웹 `npm test -- --runInBand studentFetch`에서 실패를 확인한다.
- [x] 앱 `services/auth-token.service.ts`, `services/auth-token-storage.ts`, `services/api.ts`에서 시스템 브라우저와 보안 저장소를 사용한다. 새 앱에서는 익명 발급을 중단한다. `services/app-bootstrap.service.ts`, `services/fcm.service.ts`, `services/subscription.service.ts`에서 최초 전환 후 구독을 조회하고 계정별로 저장한다.
- [x] `app/_layout.tsx`에서 로그인 전에는 학생 화면을 열지 않는다. `utils/webview.ts`, `hooks/use-webview-message-handler.ts`, 홈·상세·범용 웹뷰와 웹 `src/apis/auth/studentFetch.ts`에 갱신과 로그아웃을 연결한다. 허용한 앱 내부 목적지만 로그인 후 복귀한다.
- [x] `utils/mixpanel.ts`와 `constants/eventname.ts`에 로그인 화면 노출, 성공, 취소, 실패, 앱 재방문을 기록한다. 기존·신규 설치를 구분하고 같은 설치의 전환과 재방문을 집계할 수 있도록 설치 ID를 유지한다.
- [x] 앱 테스트, `npx tsc --noEmit`, `npm run lint`와 웹 학생 인증 테스트를 실행한다. 실제 iOS·Android 로그인, 강제 종료 후 복원, 알림 수신은 모의 테스트와 별도 기록한다.

### Task 4: 학생 웹 홈 공개

- [x] `src/routes/AppRoutes.test.tsx`에서 홈, 상세, 지원서, 공유 주소, 웹뷰, 관리자 로그인, 인증 콜백, 개인정보처리방침과 전환 전 기본 동작을 검증한다.
- [x] `npm test -- --runInBand AppRoutes`로 실패를 확인한다.
- [x] `src/routes/AppRoutes.tsx`와 `src/App.tsx`의 `StudentWebGate`에서 공통 UI와 학생 화면을 렌더링하기 전에 접근 범위를 판별한다. `src/pages/OpenAppPage/OpenAppPage.tsx`에서 모바일 앱 열기·설치 링크와 PC 설치 QR을 제공한다. 관리자와 인증 처리 경로는 유지하고 개인정보처리방침은 별도 공개 여부 결정까지 기존 링크를 유지한다.
- [x] 웹 라우팅·인증 테스트와 `npm run typecheck` 후 PC·모바일 직접 진입과 앱 복귀 링크 생성을 확인한다. 앱에서 목적지 진입을 확인하기 전에는 운영 제한을 켜지 않는다.

## 로컬 검증 및 독립 검토 결과

- 백엔드 전체 테스트 811개를 통과했다. 기기 등록 전후의 구독 합집합, 다른 계정의 요청 거절, 등록 실패 시 보존, 갱신 후 로그아웃, 취소한 티켓의 재사용 거절을 검증했다.
- 앱 브랜치 `feature/student-native-login`의 로컬 커밋은 `2861a78`이다. Node 테스트 14개, 타입 검사, iOS 시뮬레이터와 Android 디버그 빌드, 두 플랫폼 번들 생성을 통과했다. 앱 린트에 기존 import 경고 5개가 남았다. iOS 시뮬레이터에서 로그인 화면을 확인했다. Android 빌드는 CI용 테스트 설정을 사용했다.
- 웹은 전체 테스트 1,642개, 타입 검사와 홈 공개 제한을 켠 빌드를 통과했다. Playwright에서 PC 설치 QR, 모바일 설치·앱 열기 링크, 웹뷰 로그아웃 메시지, 세 제공사의 모의 콜백을 확인했다.
- 독립 검토 후 갱신 중 로그아웃, 알림 토큰 변경과 계정 전환, 로그인 전 공유 주소 보관, 중복 알림 처리, 앱 링크의 인증 콜백 가로채기를 보완했다. 이전 기기가 확인되지 않으면 이 설치에 남은 선택만 첫 계정으로 재등록한다. 기기 일치 증거와 로컬 목록이 모두 없으면 이전 구독을 자동 복원할 수 없다.

## 개발 환경과 실기기에서 남은 확인

- [ ] 백엔드에서 앱 인증 API와 로그아웃 GET·POST를 지원한 뒤 웹 콜백과 웹뷰 연동을 적용한다. 이때 `VITE_STUDENT_WEB_HOME_ONLY`는 꺼 둔다.
- [ ] iOS·Android에서 기존 설치 업데이트와 신규 설치 각각 카카오·구글·Apple 실제 로그인, 취소, 강제 종료 후 복원, 401 갱신과 로그아웃을 확인한다.
- [ ] 구독이 있는 기기에서 FCM 변경, 알림 권한 거절, 계정 교체와 재시도, 실제 푸시 수신 및 원래 목적지 복귀를 확인한다. Mixpanel에서 설치별 전환과 D1·D7 재방문 집계도 따로 확인한다.
- [ ] 앱에서 공유 목적지가 정상적으로 열린 뒤에만 학생 웹 제한을 활성화한다. 기존 웹 로그아웃의 POST 전환이 확인되면 GET 제거를 별도 진행한다. 운영 배포는 별도 승인 전까지 진행하지 않는다.

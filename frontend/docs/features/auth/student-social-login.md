# 학생 소셜 로그인

카카오·구글·Apple이 공통으로 사용하는 리디렉션 주소는 `{origin}/login/callback`이다. 각 제공사에 등록한 주소와 일치해야 한다. 개발 환경에서는 `https://develop.moadong.com`을 사용한다.

## 일반 웹과 구버전 앱

1. 로그인 버튼을 누르면 `src/apis/studentAuth.ts`에서 제공사별 URL을 만들고 요청 상태를 탭에 저장한다.
2. `StudentOAuthCallbackPage`가 제공사와 상태를 검사한다. 일반 웹은 `POST /auth/student/oauth/{provider}/callback`으로 인가 코드를 전송한다.
3. 웹은 접근 토큰을 localStorage에 보관한다. 서버는 갱신 토큰을 HttpOnly 쿠키로 설정한다. 신규 회원은 프로필 설정으로 이동한다.
4. `studentFetch`는 401을 받으면 갱신 요청을 모아서 처리하고 원래 요청을 한 번 재시도한다. 로그아웃이나 계정 변경 이후 도착한 이전 응답은 반영하지 않는다. 웹 로그아웃은 POST를 사용한다.
5. 로그인하지 않은 일반 웹과 구버전 앱은 기존 익명 경로를 유지한다. 구버전 앱이 주입한 토큰이 있으면 별도로 저장된 익명 토큰보다 우선한다.

## 로그인 필수 앱

1. 앱은 `POST /auth/student/oauth/app/start`에 제공사와 S256 챌린지를 보낸다. 검증값은 앱만 보관한다.
2. 시스템 브라우저가 `/login/app`을 거쳐 제공사로 이동한다. HTTPS 콜백은 앱 요청일 때만 `/auth/student/oauth/app/complete`로 인가 코드를 보낸다. 브라우저에는 앱 세션을 저장하지 않는다.
3. 앱은 `moadongapp://auth`로 받은 일회성 티켓과 검증값을 `/auth/student/oauth/app/exchange`에 보낸다. 세션은 앱 보안 저장소에 보관한다. 취소하면 앱이 `/auth/student/oauth/app/cancel`을 호출한다.
4. 새 웹뷰는 `MoadongSession/1` 또는 앱의 세션 주입 표시로 구분한다. `src/apis/auth/appSession.ts`가 접근 토큰 요청과 로그아웃을 앱에 전달한다. 앱이 갱신을 담당하며 웹뷰는 익명 토큰을 새로 발급하지 않는다.
5. 첫 로그인에서 기존 설치의 구독과 계정 구독을 합친다. 알림 토큰 발급이 늦어져도 다른 로그인 계정으로 기존 선택을 넘기지 않는다.

## 전환 순서

- 서버가 앱 API와 웹 로그아웃 GET·POST를 모두 지원하는지 확인한 뒤 웹 콜백과 웹뷰를 반영한다.
- `VITE_KAKAO_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`, `VITE_APPLE_CLIENT_ID`는 웹에서 제공사별 URL을 만드는 데 사용한다.
- `VITE_STUDENT_WEB_HOME_ONLY`는 기본적으로 꺼져 있다. 앱의 공유 링크 복귀를 검증하기 전에는 활성화하지 않는다. 기존 웹의 POST 전환을 확인한 후에만 GET 제거를 별도로 진행한다.

[학생 웹 공개 범위와 앱 로그인 정책](../../../../docs/superpowers/specs/2026-12-31-student-login-policy-design.md)

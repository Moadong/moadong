# utils — 공용 유틸리티 & SDK 초기화

`src/utils/`에 공용 유틸리티 함수 모음:

- `formatRelativeDateTime.ts` - 오늘은 시각("오후 2:30"), 과거는 날짜("2024.01.15")
- `formatTimeAgo.ts` - 항상 경과 시간으로 표시 ("5일 전"). 우체통 목록/상세에서 사용
- `recruitmentDateParser.ts` - 모집 기간 파싱
- `debounce.ts` - 디바운스 함수
- `createUuid.ts` - UUID v4 생성. 구형 Android 웹뷰에는 `crypto.randomUUID`가 없어 `getRandomValues`로 폴백한다. `crypto.randomUUID()`를 직접 부르면 ESLint(`no-restricted-syntax`)가 막는다
- `getApplicantName.ts` - 지원자 답변 중 이름 질문(`NAME_QUESTION_ID`)의 답. 이름 질문은 순서를 바꿀 수 있어 `answers[0]`으로 읽으면 안 된다. 지원자 목록·상세·이름 검색·정렬에서 사용
- `filterAndSortApplicants.ts` - 지원자 목록 상태 필터·이름 검색·이름순/최신순 정렬. `useApplicantList`가 쓰고, 훅은 API 모듈(`import.meta`)을 끌고 와 Jest로 못 불러오므로 테스트는 이 함수로 한다
- `cdnImage.ts` - `cdn.moadong.com`·`banner.moadong.com` 이미지를 용도별 크기의 Cloudflare 변환 URL로 바꿈(변환은 이미지의 호스트 자신의 `/cdn-cgi/image/`로 요청). 메인 배너는 `banner` 용도(2360, scale-down)로 데스크톱·모바일 웹·웹뷰를 모두 맡는다. 다른 호스트는 그대로. 모달 전체보기(`modal`)는 긴 변 1840px로 줄인다. 4:3 사진까지 AVIF로 나가고, 정사각형에 가까운 큰 사진은 면적이 AVIF 한도를 넘어 WebP로 나간다. 변환이 실패하면 원본으로 돌아간다: 변환 주소의 `onerror=redirect`(Cloudflare가 원본으로 307)와, 변환 자체가 꺼진 경우를 위해 `<img onError={fallbackToOriginal(원본)}>`(지금 `src`가 이미 원본이면 더 바꾸지 않아 무한 재시도가 없고, `<img>`가 재사용돼 `src`가 바뀌어도 새 이미지가 다시 폴백한다). CSS 배경(동아리 카드 로고)은 `onerror=redirect`만 적용된다
- `validateSocialLink.ts` - SNS 링크 유효성 검사
- `isInAppWebView.ts` - 인앱 WebView 감지 (UA의 `MoadongApp`)
- `isIOS.ts` - UA로 iOS 기기 판별. 스토어 링크 분기 등에 사용
- `appStoreLink.ts` - 기기별 스토어 링크. `getAppStoreLink(진입점)`은 Play 스토어 링크의 `referrer`에 `utm_source=moadong_web`·`utm_campaign=<진입점>`을 실어 Play Console에서 설치 경로를 나눠 보게 한다. 새 설치 진입점을 만들면 `AppStoreEntry`에 이름을 더한다. iOS 링크는 아직 진입점을 싣지 않는다(App Store Connect 캠페인 링크의 계정 토큰 `pt`가 필요)
- `getDeviceLocale.ts` - 기기 언어 설정 조회 (앱 주입 `window.deviceLocale` → `navigator.language` 폴백)
- `webviewBridge.ts` - 네이티브 앱과 통신
- `initSDK.ts` - 외부 SDK 초기화
- `sentryEnvironment.ts` - 접속 도메인 기준 Sentry environment
- `reloadOnStaleChunk.ts` - 배포 직후 옛 탭에서 지연 청크 로드가 실패하면(`vite:preloadError`) 한 번 새로고침해 새 버전을 받게 한다. `index.tsx`가 렌더 전에 건다. `preventDefault`는 부르지 않는다(부르면 `React.lazy`가 undefined를 받아 원인이 TypeError로 가려진다). 60초 안에 다시 실패하면 새로고침하지 않고 에러 화면으로 넘기며, 마지막 새로고침 시각은 sessionStorage(`STORAGE_KEYS.STALE_CHUNK_RELOADED_AT`)에 둔다. sessionStorage를 못 쓰면 가드를 걸 수 없어 새로고침하지 않는다. 자동 새로고침을 건너뛰어도 그 에러 객체(`event.payload`, Vite가 그대로 다시 던져 바운더리가 받는 객체와 같다)를 기록해 두고, `ContentErrorFallback`·`GlobalErrorFallback`(OAuth 콜백·학생 로그인처럼 라우트 바운더리 없는 화면)의 "다시 시도"는 `isChunkLoadError(error)`면 바운더리 초기화 대신 현재 주소로 새로고침한다(`React.lazy`는 실패를 영구 저장해 초기화만으로는 같은 에러가 다시 난다)
- `shouldPersistQuery.ts` - React Query 캐시 중 localStorage에 저장할 쿼리 판정(`App.tsx`의 `shouldDehydrateQuery`). 성공 상태이고 키 첫 칸이 `PERSISTED_QUERY_ROOTS`에 있을 때만 저장한다. 상세(`clubDetail`)는 루트가 달라 저장되지 않으므로, 상세 키를 `clubs` 아래로 옮기면 여기에 예외를 넣어야 한다

## 외부 서비스 통합

- **Mixpanel**: 사용자 분석 및 이벤트 트래킹
- **Sentry**: 에러 모니터링 및 성능 추적
- **Clarity**: 세션 분석 (Microsoft Clarity)
- **Kakao·Google OAuth**: 학생 로그인(`studentAuth.ts`, `constants/oauthClient.ts`). 카카오 인앱 브라우저 처리는 `useOpenAppFromKakao.ts`. 카카오 SDK(공유 등)는 쓰지 않는다
- **Naver Map**: 동아리방 위치 지도 (네이버 클라우드 플랫폼)

Mixpanel·Sentry·Clarity는 `initSDK.ts`의 함수로 초기화한다(Mixpanel·Clarity는 `index.tsx`, Sentry는 `instrument.ts`가 호출).
Sentry만 `src/instrument.ts`를 거쳐 `index.tsx`의 첫 import에서 init한다. pageload 스팬과 웹 바이탈·에러 수집을 일찍 시작하기 위해서다(`AppRoutes`의 `Sentry.wrapUseRoutesV7`는 v11부터 렌더 시점에 클라이언트를 읽어 평가 순서와 무관하다). 연동에는 react-router의 `useLocation`·`matchRoutes`를 그대로 넘긴다(한글 동아리명 URL의 라우트 이름은 SDK 11.10.0부터 SDK가 처리). span 스트리밍 대신 트랜잭션 모델(`traceLifecycle: 'static'`)을 쓰고, IP 등 사용자 정보는 `dataCollection: { userInfo: false }`로 끈다(근거는 `initSDK.ts` 주석). 모든 Sentry 이벤트에는 `webview` 태그가 붙는다. Sentry `environment`는 빌드 MODE가 아니라 접속 도메인으로 정한다(`www.moadong.com`=production, localhost=development, 그 외 Vercel 프리뷰 등=preview). 성능 트랜잭션은 전량 수집한다(`tracesSampleRate: 1.0`, 근거는 `initSDK.ts` 주석).
슈퍼 속성 등록은 테스트할 수 있게 `registerMixpanelSuperProperties.ts`로 분리돼 있다(`initSDK.ts`는 `import.meta.env` 때문에 Jest로 테스트하지 못함).
`mixpanel-browser`는 `config/vite.config.ts`의 별칭으로 core 로더(`mixpanel-browser/src/loaders/loader-module-core`)를 불러온다. 기본 진입점은 쓰지 않는 세션 리플레이(rrweb)까지 번들에 넣어 analytics 청크가 gzip 46KB에서 139KB로 커진다. 세션 리플레이나 런타임 타기팅 플래그를 켜려면 이 별칭부터 바꾼다.
Mixpanel Feature Flags는 지연 재측정에만 켜 두었다(`initSDK.ts`의 `flags` 옵션, `flagDeliveryCheck.ts`가 페이지 로드마다 `Flag Delivery Checked`와, SDK가 `get_variant`에서 보내는 `$experiment_started`까지 이벤트 2건). 실험 배정에는 쓰지 않으며, 측정이 끝나면 둘을 함께 지운다.
Mixpanel Super Property는 `initializeMixpanel()`에서 `mixpanel.register()`로 1회 등록한다 (`$os_version`, `device_locale`, `is_webview`, `device_pixel_ratio`). `device_pixel_ratio`는 init 시점의 `window.devicePixelRatio` 한 번뿐이라 이후 확대·축소나 모니터 이동은 반영하지 않는다. `is_webview`는 웹·앱 웹뷰를 구분하는 유일한 값이다(메인 `page_name`을 나누지 않음).
`device_locale`은 앱이 웹뷰 콘텐츠 로드 **전에** `window.deviceLocale`을 주입해야 정확하며, 주입이 없으면 `navigator.language`로 폴백한다. Naver Map은 `loadNaverMapScript.ts`로 동적 로드(SDK init 아님). 각각 환경 변수 필요 (→ [frontend/CLAUDE.md](../../CLAUDE.md) 환경 변수 참고).

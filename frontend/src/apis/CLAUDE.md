# apis — API 레이어 & 인증

## API 레이어 패턴

API는 `src/apis/utils/apiHelpers.ts`의 헬퍼 함수를 사용하는 일관된 패턴을 따름:

- `handleResponse<T>()` - 응답 파싱, `{ data: {...} }` 형식 자동 언래핑
- `secureFetch()` - 인증된 요청, **401 시 토큰 자동 갱신** (`src/apis/auth/secureFetch.ts`)
- `studentFetch()` - 익명 학생 토큰 요청 (`src/apis/auth/studentFetch.ts`). 우체통 전용
- `getServerErrorMessage(error, fallback)` - 서버 원본 에러 문구 추출 (`src/apis/utils/getServerErrorMessage.ts`). `handleResponse`가 `error.message`를 호출부 기본 문구로 덮어쓰기 때문에 원본은 `error.data.message`에 남는다. 그걸 되꺼내는 짝. 폴백 문구는 화면마다 달라 인자로 받는다
- `fetchWithTimeout()` - 타임아웃(기본 10s) 붙은 fetch 래퍼 (`src/apis/utils/fetchWithTimeout.ts`). 타임아웃/네트워크 실패를 `NetworkError`로 변환, 호출부 signal 병합 지원. API 호출은 raw `fetch` 대신 이걸 사용 (예외: SSE 스트림, S3 presigned 업로드, `clubDetailDuration.ts`의 체류 시간 기록 POST. 페이지를 떠나는 중에도 요청이 끝까지 가도록 `keepalive: true`를 쓴다)

- 도메인별 API 함수는 이 디렉토리에 둔다 (club, auth, application, applicants). 페이지나 컴포넌트 안에 직접 분산시키지 않는다.
- 쿼리 키는 `src/constants/queryKeys.ts`에 중앙 관리.

## 이미지 업로드 (presigned PUT)

- R2 PUT은 `image.ts`의 `uploadToStorage(presignedUrl, file, requiredHeaders)` 하나만 쓴다. 커버·로고·활동사진·홍보·피드백·프로필이 모두 이 함수를 거친다
- `requiredHeaders`는 서버가 서명에 넣은 헤더라 응답 값을 그대로 넘긴다. `Content-Type`을 `file.type`으로 다시 만들면 presign 때 보낸 값과 어긋날 때 R2가 403 `SignatureDoesNotMatch`로 거절한다(#2097). 서버가 서명 헤더를 더 붙여도 프론트 코드는 바꿀 필요가 없다. 다만 새 헤더 이름은 R2 버킷 CORS `AllowedHeaders`에 있어야 preflight를 통과하고, `Content-Length`처럼 fetch가 금지한 헤더는 브라우저가 무시하고 직접 붙인다
- R2로 바로 나가는 요청이라 `secureFetch`를 쓰지 않는다. Authorization이 붙으면 서명 검증에 걸린다

## 인증 플로우

- JWT는 localStorage에 저장 (`accessToken` 키, `src/constants/storageKeys.ts`에서 관리)
- 리프레시 토큰은 쿠키로 처리 (`credentials: 'include'`)
- `secureFetch()`가 1차 요청 → 401이면 `refreshAccessToken()`으로 토큰 재발급 후 재요청. refresh 실패 시 토큰을 지우고 `REFRESH_FAILED` 에러. 재요청 실패(네트워크 오류 등)는 refresh 실패가 아니라서 새 토큰을 지우지 않고 그 에러를 그대로 던진다
- 저장된 관리자 `clubId`(zustand persist)는 토큰과 따로 남는다. 공개 화면에서 관리자 UI를 띄울 땐 저장값 대신 `useVerifiedAdminClubId`로 토큰 기준 확인값을 쓴다
- 재요청도 호출부가 넘긴 headers를 그대로 쓴다. 예전엔 재요청에만 `Content-Type: application/json`을 강제해서 FormData(multipart)를 보내면 브라우저가 붙인 boundary가 덮여 재요청이 깨졌다. 지금은 multipart 호출부가 없지만(홍보 이미지도 presigned로 올린다) 재시도 경로는 1차와 같은 요청이어야 하므로 유지한다. JSON 호출부는 전부 직접 `Content-Type: application/json`을 넘긴다
- 어드민 라우트는 `PrivateRoute` 컴포넌트로 보호

### 익명 학생 토큰 (우체통)

우체통은 로그인 없이 쓰지만 '내가 보낸 편지'를 구분해야 해서 별도 토큰을 쓴다.

- `POST /auth/student`로 발급, localStorage `studentAccessToken`에 저장
- 만료가 없어 refresh 흐름이 없다. 저장된 토큰이 무효할 때(서명 키 교체 등)만 401에서 한 번 재발급 후 재시도
- 발급은 `issueStudentTokenOnce()`로 합친다. 발급마다 새 UUID라 동시 요청이 각자 발급받으면 학생 신원이 갈린다
- **재발급에는 거부된 토큰의 `sub`를 실어 보낸다** (`{ sub }`). 신원이 토큰 안에만 있어서, 안 보내면 서명 키를 한 번 교체할 때 전 사용자가 같은 날 편지함을 잃는다. 서버는 UUIDv4 형식만 받으므로 `getTokenSubject()`가 형식을 확인하고, 아니면 sub 없이 새 신원으로 발급받는다

## 실시간 업데이트 (SSE)

지원자 상태 업데이트는 SSE(Server-Sent Events)로 처리. 관련 파일:

- `src/apis/clubSSE.ts` - SSE 연결
- `src/hooks/useApplicantSSE.ts` - 구독 훅
- `src/store/useAdminClubStore.ts` - 상태 관리 (Zustand)

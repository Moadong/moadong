# constants — 상수 관리

여러 파일이 공유하는 상수는 이 디렉토리에서 중앙 관리. 한 파일에서만 쓰는 상수는 그 파일 상단에 둔다. 문자열 하드코딩 금지.

- `queryKeys.ts` - React Query 쿼리 키 (도메인.액션 형식)
- `storageKeys.ts` - localStorage 키 (`accessToken`, `studentAccessToken`, `hasConsentedPersonalInfo`, `MOADONG_QUERY_CACHE`). sessionStorage 키도 여기 두고 주석에 `(sessionStorage)`를 붙인다(`STALE_CHUNK_RELOADED_AT`)
- `status.ts` - 지원 상태 목록 `AVAILABLE_STATUSES` (SUBMITTED, INTERVIEW_SCHEDULED, ACCEPTED, DECLINED). enum `ApplicationStatus`는 `src/types/applicants.ts`
- `eventName.ts` - Mixpanel 이벤트명 (`USER_EVENT` 학생, `ADMIN_EVENT` 관리자, `PAGE_EVENT` + `PAGE_VIEW` 페이지뷰). 값은 영문, 상수마다 한글 JSDoc (규칙: `docs/features/analytics/mixpanel-naming-convention.md`). `QUIZ_*`·`RECOMMENDED_CLUB_CLICKED`는 평화축제 퀴즈(`festival`)와 상시 동아리 유형 테스트(`quiz: club_type`)가 같이 쓰므로 지우지 않는다. 평화축제 전용인 `PEACE_*_PAGE`만 제거 대상
- `api.ts` - API 엔드포인트 URL
- `snsConfig.ts` - SNS 플랫폼 설정
- `applicationForm.ts` - 지원서 폼 설정. `NAME_QUESTION_ID`(이름 질문 id 1)는 편집 화면의 수정 불가 판정과 지원자 화면의 이름 표시·검색·정렬(`utils/getApplicantName.ts`)이 함께 쓴다. 이름 질문은 순서를 바꿀 수 있어 위치로 찾지 않는다
- `uploadLimit.ts` - 파일 업로드 제한
- `adminFieldLimits.ts` - 어드민 탭 텍스트 필드 최대 글자수 (ClubInfo, ClubIntro, Recruit, Account)
- `adminFieldPlaceholders.ts` - 어드민 탭 텍스트 필드 placeholder 문자열 (ClubInfoEditTab, ClubIntroEditTab 데스크탑/모바일 공유)
- `calendarEventColors.ts` - 커스텀 캘린더 이벤트 색상 팔레트 / 순서 / 기본값
- `calendarEvent.ts` - 커스텀 캘린더 이벤트 기본값 (`DEFAULT_CUSTOM_EVENT_TYPE`)
- `moadongClub.ts` - 팀원 모집 지원서를 받는 모아동 동아리 id (`MOADONG_CLUB_ID`). 모집 포지션 페이지는 지원 경로를, 지원서 페이지는 제출 후 `/recruit`로 돌려보낼지를 이 값으로 정한다

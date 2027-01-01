export const STORAGE_KEYS = {
  ACCESS_TOKEN: 'accessToken',
  ADMIN_LOGIN_INCOMPLETE: 'adminLoginIncomplete',
  ADMIN_PASSWORD_CHANGE: 'adminPasswordChange',
  ADMIN_REFRESH_LEASE: 'adminRefreshLease',
  ADMIN_SESSION_EPOCH: 'adminSessionEpoch',
  ADMIN_TOKEN_ROTATION: 'adminTokenRotation',
  /** 우체통용 익명 학생 토큰. 만료가 없어 refresh 흐름 대신 401 시 재발급만 한다 */
  STUDENT_ACCESS_TOKEN: 'studentAccessToken',
  /** 소셜 로그인(카카오·구글)으로 인증된 학생 OAuth 토큰 */
  STUDENT_LOGIN_ACCESS_TOKEN: 'studentLoginAccessToken',
  /** 소셜 로그인 시작 시 저장하는 OAuth provider. 콜백에서 읽고 제거한다 */
  STUDENT_OAUTH_PROVIDER: 'studentOAuthProvider',
  /** 소셜 로그인 CSRF 방어용 state. 콜백에서 검증 후 제거한다 */
  STUDENT_OAUTH_STATE: 'studentOAuthState',
  STUDENT_WITHDRAWAL_STATE: 'studentWithdrawalState',
  STUDENT_APP_STATE: 'studentAppState',
  FEEDBACK_PROMPT_ANONYMOUS_ID: 'moadong.feedbackPrompt.anonymousClientId',
  /** 만족도 모달 노출 조건. 둘 중 하나가 임계값에 닿으면 묻는다 (미룬 뒤에는 방문일만) */
  VISIT_DAY_COUNT: 'visitDayCount',
  CLUB_VIEW_COUNT: 'clubViewCount',
  /** 같은 날 여러 번 켜도 방문일이 한 번만 오르게 하는 기준 */
  LAST_VISIT_DATE: 'lastVisitDate',
  /** 답을 했으면 다시 묻지 않는다 */
  SATISFACTION_ANSWERED: 'satisfactionAnswered',
  /** 한 번 미뤘으면 동아리 조회 수로는 다시 묻지 않고 방문일만 본다 */
  SATISFACTION_SNOOZED: 'satisfactionSnoozed',
  HAS_CONSENTED_PERSONAL_INFO: 'hasConsentedPersonalInfo',
  QUERY_CACHE: 'MOADONG_QUERY_CACHE',
  /** 관리자 로그인 시 귀속된 동아리 ID. 새로고침 후에도 관리자 UI 유지에 사용 */
  ADMIN_CLUB_ID: 'adminClubId',
  /** 디자인 피드백 툴바. `?design=1`로 켜고 `?design=0`으로 끈다 */
  DESIGN_FEEDBACK: 'designFeedback',
  /** AI 지원서 초안 코치마크를 이미 봤는지. 확인하거나 버튼을 누르면 다시 보이지 않는다 */
  AI_DRAFT_COACHMARK_SEEN: 'aiDraftCoachmarkSeen',
  /** (sessionStorage) 지연 청크 로드 실패로 마지막에 새로고침한 시각. 새로고침이 반복되지 않게 막는다 */
  STALE_CHUNK_RELOADED_AT: 'staleChunkReloadedAt',
} as const;

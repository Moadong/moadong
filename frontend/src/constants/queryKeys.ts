export const queryKeys = {
  googleCalendar: {
    all: ['googleCalendar'] as const,
    calendars: () => ['googleCalendar', 'calendars'] as const,
    events: (calendarId: string, timeMin: string, timeMax: string) =>
      ['googleCalendar', 'events', calendarId, timeMin, timeMax] as const,
  },
  customCalendarEvents: {
    all: ['customCalendarEvents'] as const,
    list: () => ['customCalendarEvents', 'list'] as const,
  },
  notionCalendar: {
    all: ['notionCalendar'] as const,
    databases: () => ['notionCalendar', 'databases'] as const,
    pages: () => ['notionCalendar', 'pages'] as const,
  },
  hiddenCalendarEvents: {
    all: ['hiddenCalendarEvents'] as const,
    list: () => ['hiddenCalendarEvents', 'list'] as const,
  },
  applicants: {
    all: ['clubApplicants'] as const,
    detail: (applicationFormId: string) =>
      ['clubApplicants', applicationFormId] as const,
  },
  // 양식 변경은 관리자·학생 양쪽에 반영하고 관리자 세션 종료 시에는 공개 상세를 보존한다.
  publicApplication: {
    all: ['applicationForm', 'publicDetail'] as const,
    detail: (clubId: string, formId: string) =>
      [...queryKeys.publicApplication.all, clubId, formId] as const,
  },
  application: {
    all: ['applicationForm'] as const,
    detail: (clubId: string, applicationFormId: string) =>
      ['applicationForm', clubId, applicationFormId] as const,
    aiDraftQuotas: (clubId: string) =>
      ['applicationForm', 'aiDraftQuota', clubId] as const,
    aiDraftQuota: (clubId: string, resetAt: number) =>
      [...queryKeys.application.aiDraftQuotas(clubId), resetAt] as const,
  },
  club: {
    all: ['clubs'] as const,
    allDetails: ['clubDetail'] as const,
    detail: (clubParam: string) => ['clubDetail', clubParam] as const,
    /** 공개 캘린더 키는 동아리 이름·id 어느 쪽으로도 만들어져, 관리자 화면은 이 접두사로 한꺼번에 무효화한다 */
    allCalendarEvents: ['clubCalendarEvents'] as const,
    calendarEvents: (clubParam: string) =>
      ['clubCalendarEvents', clubParam] as const,
    list: (
      keyword: string,
      recruitmentStatus: string,
      category: string,
      division: string,
    ) => ['clubs', keyword, recruitmentStatus, category, division] as const,
  },
  auth: {
    /** 저장된 clubId별로 나눈다. 다른 계정으로 다시 로그인하면 이전 확인 결과를 쓰지 않는다 */
    adminClubId: (storedClubId: string, revision = 0) =>
      ['auth', 'adminClubId', storedClubId, revision] as const,
  },
  promotion: {
    all: ['promotions'] as const,
    list: () => ['promotions', 'list'] as const,
  },
  feedback: {
    all: ['feedback'] as const,
    /** 카테고리별로 나뉜 받은 편지 목록을 한 번에 무효화하는 접두사 */
    receivedAll: ['feedback', 'received'] as const,
    received: (category?: string) =>
      ['feedback', 'received', category ?? 'ALL'] as const,
    /** 읽음 처리 시 목록만 무효화하려고 상세는 'received' 접두사를 쓰지 않는다 */
    receivedDetail: (letterId: string) =>
      ['feedback', 'letter', letterId] as const,
    sent: () => ['feedback', 'sent'] as const,
    sentDetail: (feedbackId: string) =>
      ['feedback', 'sent', 'detail', feedbackId] as const,
  },
  banner: {
    all: ['banner'] as const,
    list: (type: 'WEB' | 'APP_HOME' | 'WEB_MOBILE') =>
      ['banner', type] as const,
  },
  game: {
    all: ['game'] as const,
    ranking: () => ['game', 'ranking'] as const,
  },
  runner: {
    all: ['runner'] as const,
    leaderboards: ['runner', 'leaderboard'] as const,
    leaderboard: (week: number) => ['runner', 'leaderboard', week] as const,
    lastWeek: (week: number) => ['runner', 'lastWeek', week] as const,
  },
  statistics: {
    overview: (startDate: string, endDate: string) =>
      ['statistics', 'overview', startDate, endDate] as const,
    trend: (startDate: string, endDate: string) =>
      ['statistics', 'trend', startDate, endDate] as const,
    searchKeywords: (startDate: string, endDate: string, limit: number) =>
      ['statistics', 'searchKeywords', startDate, endDate, limit] as const,
  },
  studentProfile: {
    all: ['studentProfile'] as const,
    profile: () => ['studentProfile', 'profile'] as const,
  },
} as const;

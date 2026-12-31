import {
  BEST_SCORE_KEY,
  BEST_SCORE_RUN_TOKEN_KEY,
  expireSession,
  expireUnsavedBestScore,
  getInitialBestScore,
  getRunTokenExpiresAt,
  markScoreSaved,
  NICKNAME_KEY,
  refreshSessionExpiry,
  removeStoredBestScore,
  SAVED_SCORE_KEY,
} from './runnerSession';

const SESSION_ID_KEY = 'sessionId';
const SESSION_EXPIRES_KEY = 'sessionExpiresAt';
const LEGACY_BEST_SCORE_KEY = 'runner_best_score';

// 2026-12-13 23:30 KST
const BEFORE_MIDNIGHT_KST = Date.UTC(2026, 11, 13, 14, 30);
// 2026-12-14 00:10 KST
const AFTER_MIDNIGHT_KST = Date.UTC(2026, 11, 13, 15, 10);

const seedTodayRecord = () => {
  localStorage.setItem(SESSION_ID_KEY, 'sid');
  localStorage.setItem(BEST_SCORE_KEY, '500');
  localStorage.setItem(BEST_SCORE_RUN_TOKEN_KEY, 'tok');
  localStorage.setItem(SAVED_SCORE_KEY, '500');
};

describe('expireSession', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('자정이 지나면 닉네임이 없어도 최고점·토큰·저장 점수를 지운다', () => {
    jest.setSystemTime(BEFORE_MIDNIGHT_KST);
    seedTodayRecord();
    refreshSessionExpiry();

    jest.setSystemTime(AFTER_MIDNIGHT_KST);
    expireSession();

    expect(localStorage.getItem(BEST_SCORE_KEY)).toBeNull();
    expect(localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(SAVED_SCORE_KEY)).toBeNull();
    expect(localStorage.getItem(SESSION_ID_KEY)).toBeNull();
    expect(localStorage.getItem(SESSION_EXPIRES_KEY)).toBeNull();
  });

  it('자정이 지나면 닉네임도 지운다', () => {
    jest.setSystemTime(BEFORE_MIDNIGHT_KST);
    seedTodayRecord();
    localStorage.setItem(NICKNAME_KEY, '러너');
    refreshSessionExpiry();

    jest.setSystemTime(AFTER_MIDNIGHT_KST);
    expireSession();

    expect(localStorage.getItem(NICKNAME_KEY)).toBeNull();
  });

  it('한국 시간 자정 정각부터 이전 날짜 기록이 만료된다', () => {
    jest.setSystemTime(BEFORE_MIDNIGHT_KST);
    seedTodayRecord();
    refreshSessionExpiry();
    jest.setSystemTime(Date.UTC(2026, 11, 13, 15));
    expireSession();
    expect(localStorage.getItem(SESSION_ID_KEY)).toBeNull();
  });

  it('자정 전이면 그대로 둔다', () => {
    jest.setSystemTime(BEFORE_MIDNIGHT_KST);
    seedTodayRecord();
    localStorage.setItem(NICKNAME_KEY, '러너');
    refreshSessionExpiry();

    jest.setSystemTime(BEFORE_MIDNIGHT_KST + 20 * 60 * 1000);
    expireSession();

    expect(localStorage.getItem(NICKNAME_KEY)).toBe('러너');
    expect(localStorage.getItem(BEST_SCORE_KEY)).toBe('500');
    expect(localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY)).toBe('tok');
    expect(localStorage.getItem(SAVED_SCORE_KEY)).toBe('500');
    expect(localStorage.getItem(SESSION_ID_KEY)).toBe('sid');
  });

  it.each([
    [BEST_SCORE_KEY, '500'],
    [NICKNAME_KEY, '러너'],
    [LEGACY_BEST_SCORE_KEY, '300'],
  ])(
    '만료 시각 없이 %s가 남아 있으면 날짜를 알 수 없어 지운다',
    (key, value) => {
      localStorage.setItem(SESSION_ID_KEY, 'sid');
      localStorage.setItem(key, value);

      expireSession();

      expect(localStorage.getItem(key)).toBeNull();
      expect(localStorage.getItem(SESSION_ID_KEY)).toBeNull();
    },
  );

  it('기록이 없으면 sessionId를 건드리지 않는다', () => {
    localStorage.setItem(SESSION_ID_KEY, 'sid');

    expireSession();

    expect(localStorage.getItem(SESSION_ID_KEY)).toBe('sid');
  });
});

describe('expireUnsavedBestScore', () => {
  const NOW = Date.UTC(2026, 11, 13, 5, 0);
  const HOUR = 60 * 60 * 1000;

  const seed = (issuedAgoMs: number, best: string, saved?: string) => {
    localStorage.setItem(BEST_SCORE_KEY, best);
    localStorage.setItem(BEST_SCORE_RUN_TOKEN_KEY, `${NOW - issuedAgoMs}.sig`);
    if (saved) localStorage.setItem(SAVED_SCORE_KEY, saved);
  };

  beforeEach(() => {
    localStorage.clear();
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('마감이 지났고 저장되지 않은 최고점과 토큰을 지운다', () => {
    seed(2 * HOUR, '500');

    expireUnsavedBestScore();

    expect(localStorage.getItem(BEST_SCORE_KEY)).toBeNull();
    expect(localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY)).toBeNull();
  });

  it('마감이 지났어도 이미 저장된 최고점은 남긴다', () => {
    seed(2 * HOUR, '500', '500');

    expireUnsavedBestScore();

    expect(localStorage.getItem(BEST_SCORE_KEY)).toBe('500');
  });

  it('더 낮은 점수가 저장돼 있으면 최고점을 그 점수로 되돌리고 토큰을 지운다', () => {
    seed(2 * HOUR, '500', '400');

    expireUnsavedBestScore();

    expect(localStorage.getItem(BEST_SCORE_KEY)).toBe('400');
    expect(localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY)).toBeNull();
  });

  it('getInitialBestScore는 만료된 미저장 기록을 정리한 뒤 읽는다', () => {
    seed(2 * HOUR, '500', '400');

    expect(getInitialBestScore()).toBe(400);
  });

  it('마감 전이면 남긴다', () => {
    seed(30 * 60 * 1000, '500');

    expireUnsavedBestScore();

    expect(localStorage.getItem(BEST_SCORE_KEY)).toBe('500');
    expect(localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY)).not.toBeNull();
  });

  it('토큰이 없는 최고점은 남긴다', () => {
    localStorage.setItem(BEST_SCORE_KEY, '500');

    expireUnsavedBestScore();

    expect(localStorage.getItem(BEST_SCORE_KEY)).toBe('500');
  });
});

describe('markScoreSaved', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(SESSION_ID_KEY, 'sid');
  });

  it('같은 세션이면 저장 점수를 남긴다', () => {
    markScoreSaved(700, 'sid');

    expect(localStorage.getItem(SAVED_SCORE_KEY)).toBe('700');
  });

  it('응답이 역순으로 와도 더 높은 저장 점수를 낮추지 않는다', () => {
    markScoreSaved(900, 'sid');
    markScoreSaved(800, 'sid');

    expect(localStorage.getItem(SAVED_SCORE_KEY)).toBe('900');
  });

  it('자정에 세션이 바뀐 뒤 도착한 어제 응답은 새 세션에 쓰지 않는다', () => {
    localStorage.setItem(SESSION_ID_KEY, 'today-sid');

    markScoreSaved(700, 'yesterday-sid');

    expect(localStorage.getItem(SAVED_SCORE_KEY)).toBeNull();
  });
});

describe('removeStoredBestScore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('저장된 기록이 거절된 점수면 점수와 토큰을 지운다', () => {
    localStorage.setItem(BEST_SCORE_KEY, '100');
    localStorage.setItem(BEST_SCORE_RUN_TOKEN_KEY, 'tok-a');

    removeStoredBestScore(100);

    expect(localStorage.getItem(BEST_SCORE_KEY)).toBeNull();
    expect(localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY)).toBeNull();
  });

  it('다른 탭이 다른 기록을 써 뒀으면 그 기록과 토큰을 남긴다', () => {
    localStorage.setItem(BEST_SCORE_KEY, '150');
    localStorage.setItem(BEST_SCORE_RUN_TOKEN_KEY, 'tok-b');

    removeStoredBestScore(100);

    expect(localStorage.getItem(BEST_SCORE_KEY)).toBe('150');
    expect(localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY)).toBe('tok-b');
  });
});

describe('getRunTokenExpiresAt', () => {
  it('발급 시각에 1시간을 더한 시각을 돌려준다', () => {
    const issuedAt = Date.UTC(2026, 11, 13, 5, 0);

    expect(getRunTokenExpiresAt(`${issuedAt}.c2lnbmF0dXJl`)).toBe(
      issuedAt + 60 * 60 * 1000,
    );
  });

  it.each([null, '', 'abc.sig', '.sig', '-5.sig'])(
    '토큰이 없거나 형식이 다르면(%p) null이다',
    (token) => {
      expect(getRunTokenExpiresAt(token)).toBeNull();
    },
  );
});

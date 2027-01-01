import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import {
  getRunnerLastWeekChampions,
  getRunnerLeaderboard,
  patchRunnerNickname,
  postRunnerRun,
  postRunnerScore,
} from '@/apis/runner';
import { ApiError } from '@/errors';
import { theme } from '@/styles/theme';
import { useRunnerGame } from './hooks/useRunnerGame';
import RunnerGamePage from './RunnerGamePage';
import { refreshSessionExpiry } from './runnerSession';

jest.mock('@/hooks/Mixpanel/useTrackPageView', () => jest.fn());
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/apis/runner', () => ({
  getRunnerLeaderboard: jest.fn(),
  getRunnerLastWeekChampions: jest.fn(),
  postRunnerScore: jest.fn(),
  postRunnerRun: jest.fn(),
  patchRunnerNickname: jest.fn(),
}));
jest.mock('./utils/runnerAssets', () => ({ loadAsset: () => null }));
jest.mock('./runnerAudio');
jest.mock('@/assets/images/runner/char_run_0.webp', () => 'char.webp');
jest.mock('@/assets/images/runner/obstacle_card_F.webp', () => 'card.webp');
jest.mock('@/assets/images/runner/obstacle_cat.webp', () => 'cat.webp');
jest.mock('./runnerCanvas', () => ({
  ...jest.requireActual('./runnerCanvas'),
  drawBackground: jest.fn(),
  drawCharacter: jest.fn(),
  drawHUD: jest.fn(),
  drawItem: jest.fn(),
  drawMilestoneText: jest.fn(),
  drawNightTint: jest.fn(),
  drawObstacle: jest.fn(),
  drawOverlay: jest.fn(),
  drawSpeedText: jest.fn(),
}));

const monday = Date.parse('2027-01-04T00:00:00+09:00');
const entries = (nickname: string) => [{ rank: 1, nickname, score: 100 }];
const current = jest.mocked(getRunnerLeaderboard);
const previous = jest.mocked(getRunnerLastWeekChampions);
const save = jest.mocked(postRunnerScore);
const advance = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};
const play = () =>
  fireEvent.pointerDown(
    screen.getByRole('img', { name: '모아동 런너 게임 화면' }),
  );

async function openPage(saved = 1000, registered = true, best = 1000) {
  if (registered) localStorage.setItem('runner_nickname', 'tester');
  localStorage.setItem('sessionId', 'old');
  localStorage.setItem('bestScore', String(best));
  localStorage.setItem('runner_saved_score', String(saved));
  refreshSessionExpiry();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={theme}>
        <RunnerGamePage />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await advance(10);
  return client;
}

const scrollIntoView = jest.fn();
const originalScroll = Object.getOwnPropertyDescriptor(
  Element.prototype,
  'scrollIntoView',
);

beforeAll(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterAll(() => {
  if (originalScroll)
    Object.defineProperty(Element.prototype, 'scrollIntoView', originalScroll);
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

beforeEach(() => {
  jest.useFakeTimers({ now: monday - 1000 });
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: jest.fn(),
  } as unknown as CanvasRenderingContext2D);
  current
    .mockResolvedValue(entries('새주'))
    .mockResolvedValueOnce(entries('이전주'));
  previous
    .mockResolvedValue(entries('새챔피언'))
    .mockResolvedValueOnce(entries('이전챔피언'));
  jest.mocked(postRunnerRun).mockResolvedValue({ runToken: 'current-run' });
  save.mockResolvedValue(undefined);
});
afterEach(() => {
  onlineManager.setOnline(true);
  localStorage.clear();
  jest.restoreAllMocks();
  jest.resetAllMocks();
  jest.useRealTimers();
});

it('월요일 자정에 두 주차가 분리되고 늦게 온 이전 응답도 표시하지 않는다', async () => {
  let resolve!: (rows: ReturnType<typeof entries>) => void;
  current
    .mockReset()
    .mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      }),
    )
    .mockResolvedValue(entries('새주'));
  const client = await openPage();
  expect(screen.getByText('이전챔피언')).toBeTruthy();
  await advance(1000);
  await advance(10);
  expect(screen.getByText('새주')).toBeTruthy();
  expect(screen.getByText('새챔피언')).toBeTruthy();
  resolve(entries('늦은순위'));
  await advance(10);
  expect(screen.queryByText('늦은순위')).toBeNull();
  expect(client.getQueryCache().getAll()).toHaveLength(4);
});

it.each(['pageshow', 'focus', 'visibilitychange'])(
  '%s 복귀 시 타이머가 밀려도 주차를 다시 확인한다',
  async (event) => {
    await openPage();
    jest.setSystemTime(monday + 5000);
    fireEvent(
      event === 'visibilitychange' ? document : window,
      Object.assign(new Event(event), { persisted: true }),
    );
    await advance(15);
    expect(screen.getByText('새주')).toBeTruthy();
    expect(screen.getByText('새챔피언')).toBeTruthy();
  },
);

it.each([0, 1])(
  '자정을 걸쳐 끝난 판의 토큰과 낮은 점수를 새 날짜에 한 번만 제출한다 (월요일 + %i일)',
  async (offset) => {
    jest.setSystemTime(monday - 1000 + offset * 86400000);
    await openPage();
    play();
    await advance(600);
    expect(postRunnerRun).toHaveBeenCalledTimes(1);
    await advance(6000);
    expect(save).toHaveBeenCalledTimes(1);
    const [request] = save.mock.calls[0];
    expect(request.score).toBeGreaterThan(0);
    expect(request.score).toBeLessThan(1000);
    expect(request.sessionId).not.toBe('old');
    expect(request.runToken).toBe('current-run');
    expect(request.nickname).toBe('tester');
    expect(localStorage.getItem('runner_saved_score')).toBe(
      String(request.score),
    );
    expect(postRunnerRun).toHaveBeenCalledTimes(1);
    expect(previous).toHaveBeenCalledTimes(offset === 0 ? 2 : 1);
  },
);

it('같은 주에 복귀해도 두 목록을 다시 확인하고 기존 캐시 키를 재사용한다', async () => {
  const client = await openPage();
  await advance(500);
  fireEvent.focus(window);
  await advance(10);
  expect(screen.getByText('새주')).toBeTruthy();
  expect(screen.getByText('새챔피언')).toBeTruthy();
  expect(client.getQueryCache().getAll()).toHaveLength(2);
  expect(save).not.toHaveBeenCalled();
});

it('일시정지한 판은 다음 날 직접 재개할 때까지 유지하며 토큰을 재발급하지 않는다', async () => {
  await openPage();
  play();
  await advance(500);
  fireEvent.blur(window);
  await advance(7000);
  expect(save).not.toHaveBeenCalled();
  play();
  await advance(6000);
  expect(postRunnerRun).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0][0].runToken).toBe('current-run');
});

it.each(['success', 'rejected'])(
  '자정 전 요청의 지연 응답(%s)이 새 세션의 기록에 영향을 주지 않는다',
  async (outcome) => {
    let finish!: () => void;
    save.mockReturnValueOnce(
      new Promise<void>((resolve, reject) => {
        finish = () =>
          outcome === 'success'
            ? resolve()
            : reject(new ApiError(400, 'Bad Request', '990-3'));
      }),
    );
    await openPage(0);
    expect(save).toHaveBeenCalledTimes(1);
    await advance(1100);
    expect(localStorage.getItem('sessionId')).not.toBe('old');
    finish();
    await advance(15);
    expect(localStorage.getItem('runner_saved_score')).toBeNull();
    expect(previous).toHaveBeenCalledTimes(outcome === 'success' ? 3 : 2);
    expect(screen.queryByText(/시간이 지나 이 기록/)).toBeNull();
    play();
    await advance(6000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0].score).toBeLessThan(1000);
    expect(localStorage.getItem('runner_saved_score')).toBe(
      String(save.mock.calls[1][0].score),
    );
  },
);

it('이전 세션의 닉네임 변경 응답으로 새 날짜의 닉네임을 바꾸지 않는다', async () => {
  let finish!: () => void;
  jest.mocked(patchRunnerNickname).mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  await openPage();
  fireEvent.click(screen.getByText('변경'));
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'changed' },
  });
  fireEvent.click(screen.getByText('확인'));
  await advance(1100);
  expect(patchRunnerNickname).toHaveBeenCalledTimes(1);
  finish();
  await advance(10);
  expect(localStorage.getItem('runner_nickname')).toBe('tester');
  expect(previous).toHaveBeenCalledTimes(3);
});

it('다른 탭이 먼저 저장한 오늘의 세션과 최고점을 유지한다', async () => {
  await openPage();
  jest.setSystemTime(monday + 100);
  localStorage.setItem('sessionId', 'new-tab');
  localStorage.setItem('bestScore', '444');
  localStorage.setItem('runner_saved_score', '444');
  refreshSessionExpiry();
  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
  await advance(20);
  play();
  await advance(6000);
  expect(localStorage.getItem('sessionId')).toBe('new-tab');
  expect(localStorage.getItem('bestScore')).toBe('444');
  expect(save).not.toHaveBeenCalled();
});

it.each(['same', 'midnight', 'replaced'])(
  '오프라인 대기 중인 닉네임은 같은 세션에서만 전송한다 (%s)',
  async (mode) => {
    const client = await openPage();
    onlineManager.setOnline(false);
    fireEvent.click(screen.getByText('변경'));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'changed' },
    });
    fireEvent.click(screen.getByText('확인'));
    await advance(20);
    expect(client.isMutating()).toBe(1);
    expect(patchRunnerNickname).not.toHaveBeenCalled();
    if (mode === 'midnight') await advance(1100);
    if (mode === 'replaced') localStorage.setItem('sessionId', 'other');
    act(() => onlineManager.setOnline(true));
    await advance(30);
    expect(patchRunnerNickname).toHaveBeenCalledTimes(mode === 'same' ? 1 : 0);
    if (mode === 'same')
      expect(jest.mocked(patchRunnerNickname).mock.calls[0][0]).toEqual({
        oldNickname: 'tester',
        newNickname: 'changed',
        sessionId: 'old',
      });
  },
);

it.each(['same', 'midnight', 'replaced'])(
  '오프라인 대기 중인 신기록은 같은 세션에서만 전송한다 (%s)',
  async (mode) => {
    jest.setSystemTime(monday - 10000);
    const client = await openPage(0, true, 0);
    play();
    await advance(100);
    onlineManager.setOnline(false);
    await advance(6000);
    expect(save).not.toHaveBeenCalled();
    expect(client.isMutating()).toBe(1);
    if (mode === 'midnight') await advance(5000);
    if (mode === 'replaced') localStorage.setItem('sessionId', 'other');
    act(() => onlineManager.setOnline(true));
    await advance(30);
    expect(client.isMutating()).toBe(0);
    expect(save).toHaveBeenCalledTimes(mode === 'same' ? 1 : 0);
    if (mode === 'same')
      expect(save.mock.calls[0][0]).not.toHaveProperty('day');
  },
);

it('오프라인 시작 후 이미 끝난 판의 토큰을 뒤늦게 발급하지 않는다', async () => {
  await openPage();
  onlineManager.setOnline(false);
  play();
  await advance(6000);
  act(() => onlineManager.setOnline(true));
  await advance(30);
  expect(postRunnerRun).not.toHaveBeenCalled();
});

it.each([0, 30, 60, 90])(
  '닉네임 마감은 한국 자정과 토큰 만료 중 빠른 시각이다 (자정 %i분 전 발급)',
  async (minutes) => {
    jest.setSystemTime(monday - Math.max(1, minutes) * 60000 + 100);
    if (minutes)
      localStorage.setItem(
        'bestScoreRunToken',
        String(monday - minutes * 60000) + '.token',
      );
    await openPage(0, false);
    expect(
      screen.getByText(
        minutes > 60 ? /11:30까지 닉네임/ : /오늘 자정 전까지 닉네임/,
      ),
    ).toBeTruthy();
  },
);

it('첫 조회 직후의 focus는 병합하고 500ms부터 두 목록을 다시 조회한다', async () => {
  await openPage();
  await advance(489);
  fireEvent.focus(window);
  expect(current).toHaveBeenCalledTimes(1);
  expect(previous).toHaveBeenCalledTimes(1);
  await advance(1);
  fireEvent.focus(window);
  await advance(10);
  expect(current).toHaveBeenCalledTimes(2);
  expect(previous).toHaveBeenCalledTimes(2);
  expect(save).not.toHaveBeenCalled();
});

it('첫 pageshow는 건너뛰고 100ms 간격의 복귀 이벤트는 한 번만 조회한다', async () => {
  jest.setSystemTime(monday - 5000);
  await openPage();
  await advance(500);
  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: false }));
  await advance(20);
  expect(current).toHaveBeenCalledTimes(1);
  fireEvent(document, new Event('visibilitychange'));
  await advance(100);
  fireEvent.focus(window);
  await advance(100);
  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
  await advance(100);
  expect(current).toHaveBeenCalledTimes(2);
  expect(previous).toHaveBeenCalledTimes(2);
  await advance(300);
  fireEvent.focus(window);
  await advance(20);
  expect(current).toHaveBeenCalledTimes(3);
  expect(previous).toHaveBeenCalledTimes(3);
});

it('복귀 직후 월요일이 되면 새 키로 한 번씩 조회하고 후속 focus는 병합한다', async () => {
  await openPage();
  await advance(850);
  fireEvent.focus(window);
  await advance(200);
  fireEvent.focus(window);
  await advance(20);
  expect(current).toHaveBeenCalledTimes(3);
  expect(previous).toHaveBeenCalledTimes(3);
  expect(localStorage.getItem('sessionId')).not.toBe('old');
});

it('월요일 첫 챔피언 조회가 저장 성공보다 늦게 끝나도 확정 순위를 유지한다', async () => {
  let finishSave!: () => void;
  let finishInitial!: (rows: ReturnType<typeof entries>) => void;
  save.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finishSave = resolve;
    }),
  );
  previous
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finishInitial = resolve;
      }),
    )
    .mockResolvedValue(entries('확정순위'));
  await openPage(0);
  await advance(1100);
  expect(previous).toHaveBeenCalledTimes(2);
  finishSave();
  await advance(30);
  expect(screen.getByText('확정순위')).toBeTruthy();
  finishInitial(entries('저장전순위'));
  await advance(30);
  expect(screen.queryByText('저장전순위')).toBeNull();
  expect(screen.getByText('확정순위')).toBeTruthy();
});

it.each(['midnight', 'focus', 'visibilitychange', 'pageshow'])(
  '랭킹을 표시하지 않아도 게임 세션은 날짜를 갱신한다 (%s)',
  async (trigger) => {
    const client = new QueryClient();
    const { result, unmount } = renderHook(useRunnerGame, {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    const initial = result.current.sessionId;
    if (trigger === 'midnight') {
      await advance(1000);
    } else {
      jest.setSystemTime(monday + 100);
      fireEvent(
        trigger === 'visibilitychange' ? document : window,
        Object.assign(new Event(trigger), { persisted: true }),
      );
    }
    expect(result.current.day).toBe(monday);
    expect(result.current.sessionId).not.toBe(initial);
    expect(current).not.toHaveBeenCalled();
    expect(previous).not.toHaveBeenCalled();
    const renewed = result.current.sessionId;
    unmount();
    await advance(86400000);
    fireEvent.focus(window);
    expect(localStorage.getItem('sessionId')).toBe(renewed);
  },
);

it('닉네임 중복 시 최고점과 토큰을 보존하고 새 닉네임으로 한 번만 재제출한다', async () => {
  const token = `${Date.now() - 100000}.test`;
  localStorage.setItem('bestScoreRunToken', token);
  save.mockRejectedValueOnce(new ApiError(409, 'Conflict', '990-1'));
  jest
    .mocked(patchRunnerNickname)
    .mockRejectedValueOnce(new ApiError(404, 'Not Found', '990-2'));
  await openPage(0);
  const alert = screen.getByRole('alert');
  expect(alert.textContent).toMatch(/이미 사용 중인 닉네임/);
  expect(scrollIntoView).toHaveBeenCalledTimes(1);
  expect(scrollIntoView.mock.contexts[0]).toBe(alert.parentElement);
  expect(scrollIntoView).toHaveBeenCalledWith({
    block: 'nearest',
    behavior: 'smooth',
  });
  expect(localStorage.getItem('bestScore')).toBe('1000');
  expect(localStorage.getItem('bestScoreRunToken')).toBe(token);
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: ' tester ' } });
  fireEvent.click(screen.getByText('확인'));
  await advance(20);
  expect(save).toHaveBeenCalledTimes(1);
  expect(patchRunnerNickname).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'newname' } });
  fireEvent.click(screen.getByText('확인'));
  await advance(50);
  expect(save).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenLastCalledWith({
    nickname: 'newname',
    sessionId: 'old',
    score: 1000,
    runToken: token,
  });
  expect(localStorage.getItem('runner_saved_score')).toBe('1000');
  expect(screen.queryByText(/이미 사용 중인 닉네임/)).toBeNull();
});

it('이미 닉네임을 바꾼 뒤 도착한 중복 응답도 새 닉네임으로 한 번만 재시도한다', async () => {
  let reject!: (error: Error) => void;
  save.mockReturnValueOnce(
    new Promise<void>((_, fail) => {
      reject = fail;
    }),
  );
  jest.mocked(patchRunnerNickname).mockResolvedValueOnce(undefined);
  await openPage(0);
  fireEvent.click(screen.getByText('변경'));
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'changed' },
  });
  fireEvent.click(screen.getByText('확인'));
  await advance(20);
  expect(save).toHaveBeenCalledTimes(1);
  reject(new ApiError(409, 'Conflict', '990-1'));
  await advance(20);
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[1][0]).toMatchObject({
    nickname: 'changed',
    score: 1000,
  });
});

it.each(['990-3', '990-4'])(
  '재제출 시 %s로 거절된 기록은 버리고 다시 보내지 않는다',
  async (code) => {
    localStorage.setItem('bestScoreRunToken', `${Date.now() - 100000}.test`);
    save
      .mockRejectedValueOnce(new ApiError(409, 'Conflict', '990-1'))
      .mockRejectedValueOnce(new ApiError(400, 'Bad Request', code));
    jest.mocked(patchRunnerNickname).mockResolvedValueOnce(undefined);
    await openPage(0);
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'second' },
    });
    fireEvent.click(screen.getByText('확인'));
    await advance(50);
    expect(save).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem('bestScore')).toBeNull();
    expect(localStorage.getItem('bestScoreRunToken')).toBeNull();
    expect(screen.queryByText(/이미 사용 중인 닉네임/)).toBeNull();
  },
);

it('닉네임 충돌 후 자정이 지나면 어제 최고점을 보내지 않고 새 세션의 기록을 제출한다', async () => {
  save.mockRejectedValueOnce(new ApiError(409, 'Conflict', '990-1'));
  await openPage(0);
  expect(screen.getByText(/이미 사용 중인 닉네임/)).toBeTruthy();
  await advance(1100);
  expect(screen.queryByText(/이미 사용 중인 닉네임/)).toBeNull();
  expect(save).toHaveBeenCalledTimes(1);
  play();
  await advance(6000);
  expect(save).toHaveBeenCalledTimes(2);
  const request = save.mock.calls[1][0];
  expect(request.sessionId).not.toBe('old');
  expect(request.score).toBeLessThan(1000);
  expect(request.runToken).toBe('current-run');
});

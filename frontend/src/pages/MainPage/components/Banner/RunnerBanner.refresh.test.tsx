import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react';
import { queryKeys } from '@/constants/queryKeys';
import { DAY_MS, runnerWeekStart } from '@/utils/runnerTime';
import RunnerBanner from './RunnerBanner';

jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/hooks/useNavigator', () => () => jest.fn());

// 실제 웹 컴포넌트를 그리되 jsdom에 없는 관찰자와 글꼴 로딩만 대체한다.
beforeAll(() => {
  Object.defineProperty(document, 'fonts', {
    value: { load: async () => [] },
    configurable: true,
  });
  Object.assign(window, {
    matchMedia: () => ({ matches: true }),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IntersectionObserver: class {
      constructor(
        private notify: (entries: { isIntersecting: boolean }[]) => void,
      ) {}
      observe() {
        this.notify([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  });
});

const monday = Date.parse('2027-01-04T00:00:00+09:00');
const weeklyUrl = 'https://test.invalid/api/runner/leaderboard/this-week';
const rows = (nickname: string) => [{ rank: 1, nickname, score: 100 }];
const response = (nickname: string | null, status = 200) => ({
  status,
  body: JSON.stringify({ data: nickname === null ? [] : rows(nickname) }),
  headers: { 'content-type': 'application/json' },
});

function delayNextResponse() {
  let finish!: (value: ReturnType<typeof response>) => void;
  const pending = new Promise<ReturnType<typeof response>>((resolve) => {
    finish = resolve;
  });
  fetchMock.mockResponseOnce(() => pending);
  return finish;
}

const requests = () => fetchMock.mock.calls.map(([url]) => url);
function expectBannerMessage(message: string) {
  const root = document.querySelector('winner-banner')?.shadowRoot;
  expect(root?.querySelector('.tag')?.textContent).toBe(message);
  expect(root?.querySelector('.ban')?.getAttribute('aria-label')).toBe(message);
}
const winners = () =>
  document.querySelector<
    HTMLElement & { winners?: { nickname: string; score: number }[] }
  >('winner-banner')?.winners;

async function advance(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

async function openBanner() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <RunnerBanner />
    </QueryClientProvider>,
  );
  await advance(10);
  return { client, unmount };
}

beforeEach(() => {
  jest.useFakeTimers({ now: monday - 1000 });
  fetchMock.resetMocks();
  fetchMock.mockResponse(async () => response('새순위'));
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('일간 1위와 주간 1위가 다르면 이번 주 순위만 표시한다', async () => {
  fetchMock.mockResponse(async ({ url }) =>
    response(url === weeklyUrl ? '주간' : '일간'),
  );
  await openBanner();
  expect(winners()).toEqual([{ nickname: '주간', score: 100 }]);
  expect(requests()).toEqual([weeklyUrl]);
});

it('새 주차를 조회하는 동안에는 로딩을 표시하고 빈 배열이 확정된 후에만 1등을 안내한다', async () => {
  await openBanner();
  const finish = delayNextResponse();
  await advance(monday - Date.now());
  await advance(0);
  expectBannerMessage('랭킹 불러오는 중');
  finish(response(null));
  await advance(10);
  expectBannerMessage('지금 달리면 바로 1등!');
});

it('새 주차 조회 실패 시 순위를 단정하지 않고 다음 복귀에서 회복한다', async () => {
  await openBanner();
  fetchMock.mockResponseOnce('{}', { status: 400 });
  jest.setSystemTime(monday);
  fireEvent.focus(window);
  await advance(10);
  expectBannerMessage('모아동 러너에 도전!');
  await advance(500);
  fireEvent.focus(window);
  await advance(10);
  expect(winners()).toEqual([{ nickname: '새순위', score: 100 }]);
});

it('같은 주 재조회가 실패해도 기존 순위를 유지하고 다음 성공 응답으로 교체한다', async () => {
  jest.setSystemTime(monday);
  fetchMock.mockResponseOnce(async () => response('기존순위'));
  const { client } = await openBanner();
  const finish = delayNextResponse();
  await advance(500);
  fireEvent.focus(window);
  await advance(10);
  expect(winners()).toEqual([{ nickname: '기존순위', score: 100 }]);

  finish(response(null, 503));
  await advance(10);
  expect(
    client.getQueryState(queryKeys.runner.leaderboard(monday)),
  ).toMatchObject({
    status: 'error',
    data: rows('기존순위'),
  });
  expect(winners()).toEqual([{ nickname: '기존순위', score: 100 }]);
  const root = document.querySelector('winner-banner')?.shadowRoot;
  expect(root?.querySelector('.tag')?.textContent).toBe('이번 주 랭킹');
  expect(root?.querySelector('.ban')?.getAttribute('aria-label')).toContain(
    '1등 기존순위 100점',
  );

  await advance(500);
  fireEvent.focus(window);
  await advance(10);
  expect(winners()).toEqual([{ nickname: '새순위', score: 100 }]);
  expect(requests()).toEqual([weeklyUrl, weeklyUrl, weeklyUrl]);
});

it('통신 오류로 유지한 순위는 새 주차의 조회까지 실패하면 표시하지 않는다', async () => {
  await openBanner();
  fetchMock.mockRejectOnce(new TypeError('Failed to fetch'));
  await advance(500);
  fireEvent.focus(window);
  await advance(10);
  expect(winners()).toEqual([{ nickname: '새순위', score: 100 }]);

  fetchMock.mockResponseOnce('{}', { status: 400 });
  await advance(monday - Date.now());
  await advance(0);
  expectBannerMessage('모아동 러너에 도전!');
  expect(winners()).toEqual([]);
  expect(requests()).toEqual([weeklyUrl, weeklyUrl, weeklyUrl]);
});

it('빈 순위 캐시가 있어도 재조회 중이거나 실패하면 1등을 안내하지 않는다', async () => {
  jest.setSystemTime(monday);
  fetchMock.mockResponseOnce(async () => response(null));
  await openBanner();
  expectBannerMessage('지금 달리면 바로 1등!');
  const finish = delayNextResponse();
  await advance(500);
  fireEvent.focus(window);
  await advance(10);
  expectBannerMessage('랭킹 불러오는 중');
  finish(response(null, 400));
  await advance(10);
  expectBannerMessage('모아동 러너에 도전!');
});

it('첫 응답에 500ms 이상 걸리면 응답 직후에도 복귀 조회를 허용한다', async () => {
  jest.setSystemTime(monday);
  const finish = delayNextResponse();
  await openBanner();
  await advance(1100);
  finish(response('첫순위'));
  await advance(10);
  expect(winners()).toEqual([{ nickname: '첫순위', score: 100 }]);
  fireEvent.focus(window);
  await advance(10);
  expect(winners()).toEqual([{ nickname: '새순위', score: 100 }]);
  expect(requests()).toEqual([weeklyUrl, weeklyUrl]);
});

it('월요일 자정에 한 번 갱신하고 직후의 복귀와 이전 주 지연 응답을 처리한다', async () => {
  const finish = delayNextResponse();
  const { client } = await openBanner();
  await advance(monday - Date.now());
  expect(requests()).toEqual([weeklyUrl, weeklyUrl]);
  // 새 키로 렌더링한 뒤 예약된 쿼리 결과 알림까지 처리한다.
  await advance(0);
  expect(winners()).toEqual([{ nickname: '새순위', score: 100 }]);
  fireEvent.focus(window);
  await advance(10);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  finish(response('이전주'));
  await advance(10);
  expect(requests()).toEqual([weeklyUrl, weeklyUrl]);
  expect(winners()).toEqual([{ nickname: '새순위', score: 100 }]);
  expect(client.getQueryData(queryKeys.runner.leaderboard(monday))).toEqual(
    rows('새순위'),
  );
  expect(
    client.getQueryData(
      queryKeys.runner.leaderboard(runnerWeekStart(monday - 1)),
    ),
  ).toEqual(rows('이전주'));
});

it.each(['visibilitychange', 'focus', 'pageshow'])(
  '%s 복귀 시 자정 타이머가 밀려도 새 주차로 전환한다',
  async (event) => {
    fetchMock.mockResponseOnce(async () => response('이전주'));
    await openBanner();
    expect(winners()).toEqual([{ nickname: '이전주', score: 100 }]);
    jest.setSystemTime(monday + 1000);
    fireEvent(
      event === 'visibilitychange' ? document : window,
      Object.assign(new Event(event), { persisted: true }),
    );
    await advance(10);
    expect(winners()).toEqual([{ nickname: '새순위', score: 100 }]);
    fireEvent.focus(window);
    await advance(10);
    expect(requests()).toEqual([weeklyUrl, weeklyUrl]);
  },
);

it('최초 조회와 복귀 후 각각 499ms까지 병합하고 500ms에 재조회한다', async () => {
  jest.setSystemTime(monday);
  fetchMock.mockResponseOnce(async () => response('첫순위'));
  await openBanner();
  await advance(489);
  fireEvent.focus(window);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await advance(1);
  fireEvent(document, new Event('visibilitychange'));
  await advance(499);
  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(winners()).toEqual([{ nickname: '새순위', score: 100 }]);
  await advance(1);
  fireEvent.focus(window);
  await advance(10);
  expect(requests()).toEqual([weeklyUrl, weeklyUrl, weeklyUrl]);
});

it('진행 중인 복귀 조회는 500ms가 지나도 취소하거나 중복 요청하지 않는다', async () => {
  jest.setSystemTime(monday);
  await openBanner();
  const finish = delayNextResponse();
  await advance(500);
  fireEvent.focus(window);
  await advance(600);
  fireEvent.focus(window);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  finish(response('완료'));
  await advance(10);
  expect(winners()).toEqual([{ nickname: '완료', score: 100 }]);
  expect(requests()).toEqual([weeklyUrl, weeklyUrl]);
});

it('평일 자정과 숨김 상태, 최초 pageshow, 배너 해제 후에는 재조회하지 않는다', async () => {
  jest.setSystemTime(monday + DAY_MS - 1000);
  const { unmount } = await openBanner();
  await advance(1000);
  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: false }));
  const state = jest
    .spyOn(document, 'visibilityState', 'get')
    .mockReturnValue('hidden');
  fireEvent.focus(window);
  fireEvent(document, new Event('visibilitychange'));
  state.mockRestore();
  unmount();
  fireEvent.focus(window);
  await advance(10);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

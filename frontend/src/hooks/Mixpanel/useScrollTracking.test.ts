import { useLocation, useNavigationType } from 'react-router-dom';
import { act, renderHook } from '@testing-library/react';
import mixpanel from 'mixpanel-browser';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import useScrollTracking from './useScrollTracking';

jest.mock('mixpanel-browser', () => ({
  track: jest.fn(),
}));

jest.mock('react-router-dom', () => ({
  useLocation: jest.fn(),
  useNavigationType: jest.fn(),
}));

const VIEWPORT = 800;

const setLayout = ({
  scrollHeight,
  scrollY,
}: {
  scrollHeight: number;
  scrollY: number;
}) => {
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: scrollHeight,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: VIEWPORT,
  });
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    value: scrollY,
  });
};

const scrollTo = (scrollY: number) => {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    value: scrollY,
  });
  act(() => {
    window.dispatchEvent(new Event('scroll'));
  });
};

const trackedDepths = () =>
  (mixpanel.track as jest.Mock).mock.calls
    .filter(([name]) => name === USER_EVENT.SCROLL_DEPTH_REACHED)
    .map(([, props]) => props.depth_percent);

describe('useScrollTracking', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useLocation as jest.Mock).mockReturnValue({ pathname: '/' });
    (useNavigationType as jest.Mock).mockReturnValue('PUSH');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('스크롤하지 않은 첫 화면에서는 아무 마일스톤도 보내지 않는다', () => {
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    renderHook(() => useScrollTracking(PAGE_VIEW.MAIN_PAGE));

    expect(trackedDepths()).toEqual([]);
  });

  it('측정을 시작한 위치를 0%로 삼아, 내려가 있던 위치만으로는 보내지 않는다', () => {
    // 시작 위치 1000, 최대 scrollY 2000 → 남은 거리 1000px
    setLayout({ scrollHeight: 2800, scrollY: 1000 });
    renderHook(() => useScrollTracking(PAGE_VIEW.MAIN_PAGE));

    expect(trackedDepths()).toEqual([]);

    scrollTo(1250);

    expect(trackedDepths()).toEqual([25]);
  });

  it('깊이는 스크롤 가능한 거리 대비 scrollY로 계산하고, 마일스톤마다 한 번만 보낸다', () => {
    // 스크롤 가능한 거리 = 2800 - 800 = 2000px
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    renderHook(() => useScrollTracking(PAGE_VIEW.MAIN_PAGE));

    scrollTo(490); // 24.5% → 반올림 25
    scrollTo(600);
    scrollTo(1000);

    expect(trackedDepths()).toEqual([25, 50]);
  });

  it('한 번에 여러 마일스톤을 넘으면 넘은 것을 모두 보낸다', () => {
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    renderHook(() => useScrollTracking(PAGE_VIEW.MAIN_PAGE));

    scrollTo(2000);

    expect(trackedDepths()).toEqual([25, 50, 75, 100]);
  });

  it('스크롤할 거리가 없는 짧은 페이지는 아무것도 보내지 않는다', () => {
    setLayout({ scrollHeight: VIEWPORT, scrollY: 0 });
    renderHook(() => useScrollTracking(PAGE_VIEW.RECRUIT_PAGE));

    // iOS 바운스 등으로 scrollY가 잠깐 생겨도 x/0 = Infinity로 전부 찍히면 안 된다
    scrollTo(5);

    expect(trackedDepths()).toEqual([]);
  });

  it('스크롤 거리가 짧은 페이지는 조금만 내려도 25%가 찍힌다', () => {
    // 스크롤 가능한 거리 40px → 10px이 25%
    setLayout({ scrollHeight: VIEWPORT + 40, scrollY: 0 });
    renderHook(() => useScrollTracking(PAGE_VIEW.RECRUIT_PAGE));

    scrollTo(10);

    expect(trackedDepths()).toEqual([25]);
  });

  it('page_name과 전환기용 page에 같은 페이지 값을 담는다', () => {
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    renderHook(() => useScrollTracking(PAGE_VIEW.CLUB_DETAIL_PAGE));

    scrollTo(500);

    expect(mixpanel.track).toHaveBeenCalledWith(
      USER_EVENT.SCROLL_DEPTH_REACHED,
      expect.objectContaining({
        depth_percent: 25,
        scroll_y: 500,
        page_name: 'club_detail',
        page: 'club_detail',
      }),
    );
  });

  it('동아리 정보를 넘기면 club_id·club_name을 붙이고, 늦게 와도 도달 기록은 유지한다', () => {
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    const { rerender } = renderHook(
      ({ clubId, clubName }: { clubId?: string; clubName?: string }) =>
        useScrollTracking(PAGE_VIEW.CLUB_DETAIL_PAGE, { clubId, clubName }),
      { initialProps: {} },
    );

    rerender({ clubId: 'club-1', clubName: '모아동' });
    scrollTo(500);
    scrollTo(1000);

    expect(trackedDepths()).toEqual([25, 50]);
    expect(mixpanel.track).toHaveBeenLastCalledWith(
      USER_EVENT.SCROLL_DEPTH_REACHED,
      expect.objectContaining({
        depth_percent: 50,
        club_id: 'club-1',
        club_name: '모아동',
      }),
    );
  });

  it('탭이 바뀌면 그 위치부터 탭을 다시 재고 tab을 붙인다', () => {
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    const { rerender } = renderHook(
      ({ tab }: { tab: string }) =>
        useScrollTracking(PAGE_VIEW.CLUB_DETAIL_PAGE, { tab }),
      { initialProps: { tab: 'intro' } },
    );

    scrollTo(1000);
    rerender({ tab: 'photos' });

    // 탭만 바꾼 순간에는 새 탭의 마일스톤을 보내지 않는다
    expect(trackedDepths()).toEqual([25, 50]);

    scrollTo(1250);

    expect(trackedDepths()).toEqual([25, 50, 25]);
    expect(mixpanel.track).toHaveBeenLastCalledWith(
      USER_EVENT.SCROLL_DEPTH_REACHED,
      expect.objectContaining({ depth_percent: 25, tab: 'photos' }),
    );
  });

  it('탭 전환 뒤 위로 스크롤되면 올라간 지점부터 다시 잰다', () => {
    setLayout({ scrollHeight: 4000, scrollY: 0 });
    const { rerender } = renderHook(
      ({ tab }: { tab: string }) =>
        useScrollTracking(PAGE_VIEW.CLUB_DETAIL_PAGE, { tab }),
      { initialProps: { tab: 'intro' } },
    );

    scrollTo(3000);
    // 상단 바 탭을 누르면 탭이 바뀌고 본문 상단(400)으로 올라간다. 새 탭은 더 짧다
    setLayout({ scrollHeight: 2800, scrollY: 3000 });
    rerender({ tab: 'photos' });
    scrollTo(400);

    // 최대 scrollY 2000, 시작 위치 400 → 남은 거리 1600px
    scrollTo(800);

    expect(trackedDepths()).toEqual([25, 50, 75, 25]);
    expect(mixpanel.track).toHaveBeenLastCalledWith(
      USER_EVENT.SCROLL_DEPTH_REACHED,
      expect.objectContaining({ depth_percent: 25, tab: 'photos' }),
    );
  });

  it('뒤로가기로 들어와 브라우저가 위치를 복원하면, 직접 조작하기 전까지는 보내지 않는다', () => {
    (useNavigationType as jest.Mock).mockReturnValue('POP');
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    renderHook(() => useScrollTracking(PAGE_VIEW.MAIN_PAGE));

    // 브라우저 복원: 입력 없이 1200까지 내려간다 (시작 위치 기준이었다면 60%)
    scrollTo(1200);

    expect(trackedDepths()).toEqual([]);

    // 사용자가 휠로 이어서 내린다. 남은 거리 800px 중 200px → 25%
    act(() => {
      window.dispatchEvent(new Event('wheel'));
    });
    scrollTo(1400);

    expect(trackedDepths()).toEqual([25]);
  });

  it('마일스톤을 찍은 뒤 위로 올라가도 시작 위치를 바꾸지 않는다', () => {
    // 시작 위치 1000, 최대 2000 → 남은 거리 1000px
    setLayout({ scrollHeight: 2800, scrollY: 1000 });
    renderHook(() => useScrollTracking(PAGE_VIEW.MAIN_PAGE));

    scrollTo(1250); // 25%
    scrollTo(0); // 위로 끝까지
    scrollTo(1400); // 1000 기준 40% — 0 기준이었다면 70%라 50이 찍혔을 것

    expect(trackedDepths()).toEqual([25]);
  });

  it('POP 진입이라도 입력 없이 일정 시간이 지나면 측정을 시작한다', () => {
    jest.useFakeTimers();
    (useNavigationType as jest.Mock).mockReturnValue('POP');
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    renderHook(() => useScrollTracking(PAGE_VIEW.MAIN_PAGE));

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    // 스크롤바 드래그처럼 입력 이벤트 없이 내려간다
    scrollTo(500);

    expect(trackedDepths()).toEqual([25]);
  });

  it('같은 탭을 다시 눌러 내비게이션 종류만 바뀌면 측정을 다시 시작하지 않는다', () => {
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    const { rerender } = renderHook(() =>
      useScrollTracking(PAGE_VIEW.CLUB_DETAIL_PAGE, { tab: 'intro' }),
    );

    scrollTo(500); // 25%
    // 같은 탭을 다시 누르면 setSearchParams(replace)로 REPLACE가 된다
    (useNavigationType as jest.Mock).mockReturnValue('REPLACE');
    rerender();
    // 다시 시작했다면 500 기준 27%라 25가 또 찍힌다. 0 기준 45%라 새로 찍힐 것은 없다
    scrollTo(900);

    expect(trackedDepths()).toEqual([25]);
  });

  it('마운트된 채로 뒤로가기(경로 변경 + POP)가 오면 복원 위치에서 다시 찍지 않는다', () => {
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    const { rerender } = renderHook(() =>
      useScrollTracking(PAGE_VIEW.CLUB_DETAIL_PAGE),
    );

    // 다른 동아리 상세로 뒤로가기: 경로와 내비게이션 종류가 같은 커밋에서 바뀐다
    (useLocation as jest.Mock).mockReturnValue({
      pathname: '/clubDetail/@other',
    });
    (useNavigationType as jest.Mock).mockReturnValue('POP');
    rerender();
    scrollTo(1200); // 브라우저 복원

    expect(trackedDepths()).toEqual([]);
  });

  it('같은 컴포넌트로 경로가 바뀌면 도달 기록을 비우고 다시 보낸다', () => {
    setLayout({ scrollHeight: 2800, scrollY: 0 });
    const { rerender } = renderHook(() =>
      useScrollTracking(PAGE_VIEW.CLUB_DETAIL_PAGE),
    );

    scrollTo(500);
    scrollTo(0);
    (useLocation as jest.Mock).mockReturnValue({
      pathname: '/clubDetail/@other',
    });
    rerender();
    scrollTo(500);

    expect(trackedDepths()).toEqual([25, 25]);
  });
});

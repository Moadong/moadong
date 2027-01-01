import { act, fireEvent, renderHook } from '@testing-library/react';
import { DAY_MS, runnerDayStart } from '@/utils/runnerTime';
import { useRunnerDayRollover } from './useRunnerDayRollover';

const monday = Date.parse('2027-01-04T00:00:00+09:00');

afterEach(() => {
  jest.useRealTimers();
});

it.each(['mount', 'focus'])(
  '%s 동기화 도중 자정을 넘으면 다음 날까지 기다리지 않고 날짜를 재확인한다',
  (trigger) => {
    jest.useFakeTimers({ now: monday - (trigger === 'mount' ? 1 : 1000) });
    const days: number[] = [];
    const syncDay = () => {
      days.push(runnerDayStart());
      if (Date.now() === monday - 1) jest.setSystemTime(monday);
    };
    const { unmount } = renderHook(() => useRunnerDayRollover(syncDay));
    if (trigger === 'focus') {
      days.length = 0;
      jest.setSystemTime(monday - 1);
      fireEvent.focus(window);
    }

    expect(days).toEqual([monday - DAY_MS]);
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(days).toEqual([monday - DAY_MS, monday]);
    expect(jest.getTimerCount()).toBe(1);
    unmount();
    fireEvent.focus(window);
    expect(jest.getTimerCount()).toBe(0);
  },
);

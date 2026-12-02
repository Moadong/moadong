import { act, renderHook } from '@testing-library/react';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import useClubTypeCloset from './useClubTypeCloset';

const KEY = STORAGE_KEYS.CLUB_TYPE_CLOSET;
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? 'null');

describe('useClubTypeCloset', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('처음에는 아무것도 열려 있지 않다', () => {
    const { result } = renderHook(() => useClubTypeCloset());

    expect(result.current.unlocked).toEqual([]);
    expect(result.current.equipped).toEqual([]);
  });

  it('처음 열 때만 true를 돌려주고, 열면서 한 번 입힌다', () => {
    const { result } = renderHook(() => useClubTypeCloset());

    let first = false;
    act(() => {
      first = result.current.unlock('badge');
    });
    expect(first).toBe(true);
    expect(result.current.unlocked).toEqual(['badge']);
    expect(result.current.equipped).toEqual(['badge']);

    // 벗은 뒤 다시 열어도 다시 입히지 않는다
    act(() => {
      result.current.toggleEquipped('badge');
    });
    let second = true;
    act(() => {
      second = result.current.unlock('badge');
    });
    expect(second).toBe(false);
    expect(result.current.unlocked).toEqual(['badge']);
    expect(result.current.equipped).toEqual([]);
  });

  it('잠긴 아이템은 입힐 수 없다', () => {
    const { result } = renderHook(() => useClubTypeCloset());

    let next: boolean | null = true;
    act(() => {
      next = result.current.toggleEquipped('cap');
    });

    expect(next).toBeNull();
    expect(result.current.equipped).toEqual([]);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('열린 아이템은 눌러서 벗고 다시 입는다', () => {
    const { result } = renderHook(() => useClubTypeCloset());
    act(() => {
      result.current.unlock('bag');
    });

    let next: boolean | null = null;
    act(() => {
      next = result.current.toggleEquipped('bag');
    });
    expect(next).toBe(false);
    expect(result.current.equipped).toEqual([]);

    act(() => {
      next = result.current.toggleEquipped('bag');
    });
    expect(next).toBe(true);
    expect(result.current.equipped).toEqual(['bag']);
  });

  it('저장한 상태를 다시 열 때 그대로 읽는다', () => {
    const { result, unmount } = renderHook(() => useClubTypeCloset());
    act(() => {
      result.current.unlock('cap');
    });
    act(() => {
      result.current.unlock('bag');
    });
    act(() => {
      result.current.toggleEquipped('cap');
    });
    unmount();

    expect(stored()).toEqual({ unlocked: ['cap', 'bag'], equipped: ['bag'] });

    const { result: reloaded } = renderHook(() => useClubTypeCloset());
    expect(reloaded.current.unlocked).toEqual(['bag', 'cap']);
    expect(reloaded.current.equipped).toEqual(['bag']);

    // 새로 열어도 이미 연 아이템은 다시 처음 연 것으로 치지 않는다
    let again = true;
    act(() => {
      again = reloaded.current.unlock('cap');
    });
    expect(again).toBe(false);
  });

  it.each([
    ['JSON이 아닌 값', '{not json'],
    ['배열', '["bag"]'],
    ['null', 'null'],
    ['unlocked가 배열이 아님', '{"unlocked":"bag","equipped":["bag"]}'],
  ])('저장값이 %s이면 버리고 빈 상태로 시작한다', (_, raw) => {
    localStorage.setItem(KEY, raw);

    const { result } = renderHook(() => useClubTypeCloset());

    expect(result.current.unlocked).toEqual([]);
    expect(result.current.equipped).toEqual([]);
  });

  it('모르는 id는 빼고, 열리지 않은 아이템의 착용은 지운다', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        unlocked: ['bag', 'crown', 3],
        equipped: ['bag', 'cap', 'crown'],
      }),
    );

    const { result } = renderHook(() => useClubTypeCloset());

    expect(result.current.unlocked).toEqual(['bag']);
    expect(result.current.equipped).toEqual(['bag']);
  });

  it('저장소가 예외를 던져도 이번 방문 동안은 메모리로 동작한다', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    const { result } = renderHook(() => useClubTypeCloset());
    expect(result.current.unlocked).toEqual([]);

    let first = false;
    act(() => {
      first = result.current.unlock('badge');
    });
    expect(first).toBe(true);
    expect(result.current.equipped).toEqual(['badge']);

    let again = true;
    act(() => {
      again = result.current.unlock('badge');
    });
    expect(again).toBe(false);
  });

  it('다른 탭이 그사이 연 아이템을 지우지 않고, 그 아이템은 다시 처음 열린 것으로 치지 않는다', () => {
    const { result } = renderHook(() => useClubTypeCloset());
    // 이 탭이 마운트된 뒤 다른 탭이 가방을 열었다
    localStorage.setItem(
      STORAGE_KEYS.CLUB_TYPE_CLOSET,
      JSON.stringify({ unlocked: ['bag'], equipped: ['bag'] }),
    );

    act(() => {
      result.current.unlock('cap');
    });
    let isFirst = true;
    act(() => {
      isFirst = result.current.unlock('bag');
    });

    expect(isFirst).toBe(false);
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEYS.CLUB_TYPE_CLOSET) ?? '{}')
        .unlocked,
    ).toEqual(expect.arrayContaining(['bag', 'cap']));
  });
});

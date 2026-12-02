import { useState } from 'react';
import { STORAGE_KEYS } from '@/constants/storageKeys';

/** 그리는 순서이기도 하다. 가방끈이 배지·학사모 아래로 지나가게 가방을 먼저 그린다 */
export const CLOSET_ITEM_IDS = ['bag', 'badge', 'cap'] as const;
export type ClosetItemId = (typeof CLOSET_ITEM_IDS)[number];

interface Closet {
  unlocked: ClosetItemId[];
  /** 늘 unlocked의 부분집합이다 */
  equipped: ClosetItemId[];
}

const EMPTY: Closet = { unlocked: [], equipped: [] };

/** 저장값을 믿지 않는다. 형식이 틀리면 버리고, 모르는 id는 빼고, 열리지 않은 착용은 지운다 */
const parseCloset = (raw: string | null): Closet => {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return EMPTY;
    const { unlocked, equipped } = data as Record<string, unknown>;
    if (!Array.isArray(unlocked)) return EMPTY;
    const safeUnlocked = CLOSET_ITEM_IDS.filter((id) => unlocked.includes(id));
    const safeEquipped = Array.isArray(equipped)
      ? safeUnlocked.filter((id) => equipped.includes(id))
      : [];
    return { unlocked: safeUnlocked, equipped: safeEquipped };
  } catch {
    return EMPTY;
  }
};

// Safari 사생활 보호 모드처럼 저장소 접근이 예외를 던지면 이번 방문 동안 메모리로만 쓴다
const readCloset = (): Closet => {
  try {
    return parseCloset(localStorage.getItem(STORAGE_KEYS.CLUB_TYPE_CLOSET));
  } catch {
    return EMPTY;
  }
};

const writeCloset = (closet: Closet) => {
  try {
    localStorage.setItem(STORAGE_KEYS.CLUB_TYPE_CLOSET, JSON.stringify(closet));
  } catch {
    // 저장만 못 할 뿐 화면은 그대로 동작한다
  }
};

/**
 * 동아리 유형 테스트 결과의 캐릭터 꾸미기 아이템. 열기·착용·저장을 이 훅에만 둔다.
 * 나중에 로그인 사용자의 서버 저장으로 바꿀 때 이 파일만 갈아 끼우면 된다.
 */
const useClubTypeCloset = () => {
  const [closet, setCloset] = useState<Closet>(readCloset);

  const save = (next: Closet) => {
    setCloset(next);
    writeCloset(next);
  };

  /**
   * 다른 탭이 그사이 저장한 아이템까지 합친 현재 상태. 이 탭이 마운트 때 읽은 값만 쓰면
   * 다른 탭에서 연 아이템을 덮어써 지우고, 그 아이템의 열림 이벤트가 다시 나간다.
   * 저장소를 못 읽으면 빈 상태와 합쳐지므로 이 탭의 메모리 상태 그대로다.
   */
  const latest = (): Closet => {
    const stored = readCloset();
    const unlocked = [...new Set([...closet.unlocked, ...stored.unlocked])];
    return {
      unlocked,
      equipped: [...new Set([...closet.equipped, ...stored.equipped])].filter(
        (id) => unlocked.includes(id),
      ),
    };
  };

  /**
   * 처음 열 때만 true를 돌려준다. 바뀐 모습이 바로 보이게 처음 열 때 한 번 입혀 둔다.
   * 이미 열린 아이템이면 착용 상태를 건드리지 않는다.
   */
  const unlock = (id: ClosetItemId) => {
    const current = latest();
    if (current.unlocked.includes(id)) {
      save(current);
      return false;
    }
    save({
      unlocked: [...current.unlocked, id],
      equipped: [...current.equipped, id],
    });
    return true;
  };

  /** 바뀐 착용 상태를 돌려준다. 잠긴 아이템이면 아무것도 바꾸지 않고 null */
  const toggleEquipped = (id: ClosetItemId) => {
    const current = latest();
    if (!current.unlocked.includes(id)) return null;
    const isEquipped = !current.equipped.includes(id);
    save({
      unlocked: current.unlocked,
      equipped: isEquipped
        ? [...current.equipped, id]
        : current.equipped.filter((item) => item !== id),
    });
    return isEquipped;
  };

  return {
    unlocked: closet.unlocked,
    equipped: closet.equipped,
    unlock,
    toggleEquipped,
  };
};

export default useClubTypeCloset;

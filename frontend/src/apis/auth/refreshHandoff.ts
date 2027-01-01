import { STORAGE_KEYS } from '@/constants/storageKeys';
import {
  AuthCheckUnavailable,
  currentSessionToken,
  retryRotation,
  verifiedOwner,
} from './adminSession';
import {
  fallbackWaitMs,
  handoffName,
  handoffStore,
  propagationWaitMs,
} from './handoffStore';

const rejectionWaitMs = 800;
const pollIntervalMs = 20;
const rotation = () => localStorage.getItem(STORAGE_KEYS.ADMIN_TOKEN_ROTATION);
export const refreshSnapshot = () => ({
  startedAt: Date.now(),
  from: rotation(),
  epoch: localStorage.getItem(STORAGE_KEYS.ADMIN_SESSION_EPOCH),
});
type Snapshot = ReturnType<typeof refreshSnapshot>;
type Markers = Omit<Snapshot, 'startedAt'>;

// 최신 인계 기록 하나만 유지한다. 토큰, 사용자 ID, 초안은 기록하거나 전송하지 않는다.
interface Completion extends Markers {
  to: string;
  completed: number;
  sameToken: boolean;
}

const completionStore = (write?: Completion) =>
  handoffStore<Completion>('latest', write);

// 요청 전에 완료된 기록은 완료 후 propagationWaitMs가 지나기 전까지만 유효하다.
// startedAt을 지정하면 요청 시작 이후 완료된 기록은 최초 401이 늦게 도착해도 유효하다.
function validTime(time: unknown, startedAt?: number): time is number {
  if (typeof time !== 'number' || !Number.isSafeInteger(time)) return false;
  const now = Date.now();
  if (time > now) return false;
  if (startedAt !== undefined && time >= startedAt) return true;
  return now - time < propagationWaitMs;
}

type Pending = Markers & { pending: number };

// 잠금 요청 전에 구독한다. 알림이 유실돼도 잠금 획득 뒤 완료 기록을 읽는다.
export function observeRefresh({ startedAt, ...snapshot }: Snapshot) {
  let channel: BroadcastChannel | undefined;
  let completed: Completion | undefined;
  let peerStarted = false;
  const validCompletion = (record: Completion) =>
    validTime(record.completed, record.sameToken ? startedAt : undefined);
  const accept = (record?: Completion | Pending | null) => {
    if (
      !record ||
      typeof record !== 'object' ||
      record.epoch !== snapshot.epoch ||
      record.from !== snapshot.from
    )
      return;
    if ('pending' in record) {
      if (validTime(record.pending)) peerStarted = true;
      return;
    }
    if (
      validCompletion(record) &&
      typeof record.to === 'string' &&
      record.to.trim() &&
      record.to !== record.from &&
      typeof record.sameToken === 'boolean' &&
      (!completed || record.completed >= completed.completed)
    ) {
      completed = record;
    }
  };
  try {
    channel = new BroadcastChannel(handoffName);
    channel.onmessage = (event) => accept(event.data);
  } catch {
    // 지원하지 않는 웹뷰에서는 저장소를 직접 확인한다.
  }

  function notify(record: Completion | Pending) {
    try {
      channel?.postMessage(record);
    } catch {
      // 알림 전송 실패가 검증된 갱신 결과를 무효화하지 않도록 한다.
    }
  }

  function waitMsFor(rejected: boolean, record: Completion | null | undefined) {
    // 구버전 로그인에는 세션 식별자가 없어 늦은 응답을 전파 제한 시간까지 기다린다.
    if (rejected) return snapshot.epoch ? rejectionWaitMs : propagationWaitMs;
    if (record === undefined) return fallbackWaitMs;
    return 0;
  }

  async function reuse(
    revision: number,
    previous: string | null,
    rejected = false,
  ) {
    const record = await completionStore();
    accept(record);
    const waitMs = waitMsFor(rejected, record);
    const start = performance.now();
    let checkedAgain = false;
    while (true) {
      if ((await currentSessionToken(revision)) !== previous) return true;
      const marker = rotation();
      if (
        completed?.sameToken &&
        validCompletion(completed) &&
        marker === completed.to &&
        verifiedOwner()
      ) {
        // 접근 토큰이 동일하면 storage 이벤트가 오지 않는다. 이 탭에서도 소유자를 확인한다.
        await retryRotation();
        await currentSessionToken(revision);
        if (rotation() === marker && verifiedOwner()) return true;
      }
      const elapsed = performance.now() - start;
      const changed = !!completed || marker !== snapshot.from;
      if (elapsed >= waitMs && rejected && !checkedAgain && !changed) {
        // 채널을 사용할 수 없거나 알림을 놓쳤어도 세션을 지우기 직전에 한 번 더 확인한다.
        checkedAgain = true;
        accept(await completionStore());
        continue;
      }
      const contended = changed || peerStarted;
      const limit = contended
        ? (rejected ? waitMs : 0) + propagationWaitMs
        : waitMs;
      if (elapsed >= limit || (completed && !validCompletion(completed))) {
        // 진행 또는 완료 근거가 남았는데 확인할 수 없으면 세션 삭제와 재전송을 모두 막는다.
        if (contended) throw new AuthCheckUnavailable();
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
  }

  return {
    reuse,
    announce: () => notify({ ...snapshot, pending: Date.now() }),
    async publish(to: string, sameToken: boolean) {
      const record = { ...snapshot, to, sameToken, completed: Date.now() };
      notify(record);
      await completionStore(record);
    },
    close: () => channel?.close(),
  };
}

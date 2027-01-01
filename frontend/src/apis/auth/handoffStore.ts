export const handoffName = 'moadong-admin-refresh';

export const fallbackWaitMs = 250;
export const propagationWaitMs = 1000;
const storeTimeoutMs = 300;

// undefined는 저장소 사용 불가, null은 아직 완료 기록이 없는 경우다.
export function handoffStore<T>(
  key: 'latest' | 'session',
  write?: T,
): Promise<T | null | undefined> {
  return new Promise((resolve) => {
    let db: IDBDatabase | undefined;
    let ended = false;
    const finish = (result?: T | null) => {
      ended = true;
      clearTimeout(timer);
      db?.close();
      resolve(result);
    };
    let transaction: IDBTransaction | undefined;
    const timer = setTimeout(() => {
      try {
        transaction?.abort();
      } catch {
        // 이미 커밋 중인 트랜잭션은 취소할 수 없다.
      }
      finish();
    }, storeTimeoutMs);
    try {
      const open = indexedDB.open(handoffName, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('handoff');
      open.onerror = open.onblocked = () => finish();
      open.onsuccess = () => {
        db = open.result;
        if (ended) return db.close();
        try {
          const tx = db.transaction(
            'handoff',
            write ? 'readwrite' : 'readonly',
          );
          transaction = tx;
          const store = tx.objectStore('handoff');
          const request = write ? store.put(write, key) : store.get(key);
          tx.onabort = () => finish();
          // 다음 탭이 잠금을 받기 전에 트랜잭션 완료까지 기다린다.
          tx.oncomplete = () => finish(write ?? request.result ?? null);
        } catch {
          finish();
        }
      };
    } catch {
      finish();
    }
  });
}

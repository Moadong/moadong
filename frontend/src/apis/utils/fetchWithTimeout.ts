import { NetworkError } from '@/errors';

export const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * AbortController 기반 타임아웃을 붙인 fetch 래퍼.
 * - 응답이 timeoutMs 안에 오지 않으면 요청을 중단하고 NetworkError를 던진다.
 *   (서버 워커가 죽어 응답이 멈추는 경우 무한 로딩을 방지)
 * - 네트워크 연결 자체가 실패(TypeError)한 경우도 NetworkError로 변환해
 *   에러 바운더리/Sentry가 일관되게 처리할 수 있게 한다.
 */
export const fetchWithTimeout = (
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
) => fetchAndReadWithTimeout(input, init, timeoutMs, (response) => response);

// 갱신 잠금을 잡고 읽는 응답은 본문 소비가 끝날 때까지 같은 취소 신호를 유지한다.
export const fetchJsonWithTimeout = <T>(
  input: RequestInfo | URL,
  init: RequestInit,
  readErrorStatuses: readonly number[] = [],
) =>
  fetchAndReadWithTimeout(input, init, DEFAULT_TIMEOUT_MS, async (response) => {
    const body: T | null =
      response.ok || readErrorStatuses.includes(response.status)
        ? await response.json().catch(() => null)
        : null;
    return { response, body };
  });

export async function fetchAndReadWithTimeout<T>(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  read: (response: Response) => T | Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  // 호출부가 넘긴 signal(컴포넌트 언마운트 등)을 타임아웃 signal과 병합한다.
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort);
    }
  }

  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    const result = await read(response);
    // 본문 파서가 중단 예외를 빈 응답으로 처리해도 시간 초과를 성공으로 반환하지 않는다.
    if (controller.signal.aborted)
      throw new DOMException('timeout', 'AbortError');
    return result;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      // 호출부의 의도된 취소는 타임아웃이 아니므로 원본 에러를 그대로 전파한다.
      if (externalSignal?.aborted) {
        throw error;
      }
      throw new NetworkError(
        '요청 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.',
      );
    }
    // fetch는 네트워크 연결 실패(서버 다운, 커넥션 거부 등) 시 TypeError를 던진다.
    if (error instanceof TypeError) {
      throw new NetworkError();
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

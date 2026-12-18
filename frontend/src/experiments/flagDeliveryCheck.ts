import mixpanel from 'mixpanel-browser';
import { DIAGNOSTIC_EVENT } from '@/constants/eventName';
import isInAppWebView from '@/utils/isInAppWebView';

/**
 * Mixpanel Feature Flags 지연 재측정용 일회성 체크. UI에 영향을 주지 않는다.
 *
 * 2026-08 측정(SDK 2.73.0, n=108명)은 fetch p90 819ms라 플래그 배정을 접고 해시 배정을 택했다.
 * 그 뒤 SDK 2.79.0부터 variant를 IndexedDB에 저장해 재방문자는 fetch 전에 받을 수 있어 다시 잰다.
 * 확인하려는 것:
 * - `ready_ms`: 페이지 시작(navigation start)부터 variant가 손에 들어올 때까지. 첫 화면 실험에 쓸 수 있는지를 가른다
 * - `wait_ms`: 이 함수가 부른 뒤 기다린 시간(지난번 `fetch_ms`와 같은 정의)
 * - `variant_source`: network(첫 방문·저장 만료) / persistence(저장된 값) / fallback(못 받음) 비율
 * - 웹뷰 첫 방문은 identify로 distinct_id가 바뀌어 SDK가 저장값을 지우고 다시 받는다(2.87.0). `is_webview`로 나눠 본다
 *
 * 판단이 끝나면 이 파일, `DIAGNOSTIC_EVENT`, `initSDK.ts`의 `flags` 설정, Mixpanel의 `flag_delivery_check`를 함께 지운다.
 */
const FLAG_KEY = 'flag_delivery_check';
const FALLBACK_VARIANT = { key: 'fallback', value: null };
const ANONYMOUS_ID_PREFIX = '$device:';

export const runFlagDeliveryCheck = async () => {
  // Mixpanel이 초기화되지 않으면(토큰 없음) flags가 없다
  if (!mixpanel.flags) return;

  const calledAt = performance.now();

  try {
    const variant = await mixpanel.flags.get_variant(
      FLAG_KEY,
      FALLBACK_VARIANT,
    );
    const now = performance.now();
    mixpanel.track(DIAGNOSTIC_EVENT.FLAG_DELIVERY_CHECKED, {
      flag_key: FLAG_KEY,
      variant: variant.key,
      variant_source: variant.variant_source,
      fallback_reason: variant.fallback_reason,
      persisted_age_ms:
        variant.persisted_at_in_ms === undefined
          ? undefined
          : Date.now() - variant.persisted_at_in_ms,
      wait_ms: Math.round(now - calledAt),
      ready_ms: Math.round(now),
      is_webview: isInAppWebView(),
      is_identified: !String(mixpanel.get_distinct_id() ?? '').startsWith(
        ANONYMOUS_ID_PREFIX,
      ),
    });
  } catch (error) {
    // 측정 코드가 화면을 깨뜨리면 안 된다
    console.warn('Flag delivery check failed', error);
  }
};

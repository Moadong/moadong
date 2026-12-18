import mixpanel from 'mixpanel-browser';
import { USER_EVENT } from '@/constants/eventName';

/**
 * A/B 실험 하나의 정의. 실험 파일에 모듈 상수로 둔다.
 *
 * `key`는 배정 해시의 salt, Mixpanel `Experiment name`, 그룹을 담는 super property 이름을 겸한다.
 * 그래서 실험마다 달라야 하고, 실험이 진행 중일 때 바꾸면 모든 사용자의 그룹이 다시 뽑힌다.
 * `variants`의 첫 칸을 control로 둔다.
 */
export interface Experiment<V extends string = string> {
  key: string;
  variants: readonly [V, ...V[]];
}

/**
 * FNV-1a 32비트 뒤에 murmur3 fmix32를 붙인 해시. 같은 입력이면 기기·브라우저와 상관없이 같은 값을 낸다.
 * FNV-1a만 쓰면 홀수 곱셈이 최하위 비트를 섞지 못해 `% 2`가 입력 글자들의 패리티가 된다.
 * 앱 session_id처럼 끝이 무작위면 반반이 나오지만, 순차 번호처럼 규칙적인 id에서는 45:55로 쏠린다.
 * fmix32가 상위 비트를 아래로 섞어 id 모양과 상관없이 고르게 나뉘게 한다.
 */
const hashString = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
};

/** 실험 key를 salt로 섞어, 같은 사용자라도 실험끼리는 서로 독립으로 배정된다 */
export const assignVariant = <V extends string>(
  experiment: Experiment<V>,
  distinctId: string,
): V =>
  experiment.variants[
    hashString(`${experiment.key}:${distinctId}`) % experiment.variants.length
  ];

/**
 * 현재 사용자의 그룹. 배정은 저장하지 않고 Mixpanel distinct_id에서 매번 계산한다.
 *
 * - 앱 웹뷰: distinct_id가 앱이 설치 때 만든 session_id(`initSDK.ts`의 identify)라 웹 저장소가 비워져도
 *   그룹이 유지된다. 앱 재설치, 또는 웹 distinct_id를 앱의 `user:<sub>`로 맞추는 작업(앱
 *   docs/MIXPANEL_IDENTITY_DECISION.md B안)을 하면 다시 뽑힌다. B안은 진행 중인 실험이 없을 때 한다.
 * - 웹: Mixpanel이 브라우저 저장소에 둔 익명 id라, 저장소가 지워지면(Safari ITP 7일 등) 다시 뽑힌다.
 *
 * Mixpanel이 초기화되지 않아 distinct_id를 못 읽으면 null을 돌려 실험에서 뺀다.
 * 호출하는 쪽은 null이면 지금 UI(control과 같은 화면)를 보여 준다.
 */
export const getVariant = <V extends string>(
  experiment: Experiment<V>,
): V | null => {
  try {
    const distinctId: unknown = mixpanel.get_distinct_id();
    if (typeof distinctId !== 'string' || distinctId === '') return null;
    return assignVariant(experiment, distinctId);
  } catch {
    return null;
  }
};

const exposedInThisPageLoad = new Set<string>();

/**
 * 사용자가 실험 화면을 실제로 본 시점에 부른다. 배정만 되고 화면을 안 본 사용자가 분석에 섞이지 않게,
 * 앱을 연 시점이 아니라 실험 대상 화면이나 영역이 보인 시점이어야 한다.
 *
 * 그룹을 super property로 등록한 뒤 Mixpanel 실험 노출 이벤트(`$experiment_started`)를 보낸다.
 * 등록이 먼저라 노출 이벤트와 이후 모든 이벤트에 그룹이 붙는다.
 * 같은 실험은 페이지 로드당 한 번만 보낸다. 사용자 단위의 첫 노출은 분석에서 사용자별 첫 이벤트로 잡는다.
 */
export const trackExposure = <V extends string>(
  experiment: Experiment<V>,
  variant: V,
) => {
  if (exposedInThisPageLoad.has(experiment.key)) return;
  exposedInThisPageLoad.add(experiment.key);

  try {
    mixpanel.register({ [experiment.key]: variant });
    mixpanel.track(USER_EVENT.EXPERIMENT_STARTED, {
      'Experiment name': experiment.key,
      'Variant name': variant,
    });
  } catch (error) {
    console.warn('Failed to track experiment exposure', experiment.key, error);
  }
};

/** 테스트에서 페이지 로드를 새로 시작한 것처럼 만든다 */
export const resetExposureForTest = () => {
  exposedInThisPageLoad.clear();
};

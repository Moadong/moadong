import { useEffect, useState } from 'react';
import { getVariant, trackExposure, type Experiment } from './experiment';

/**
 * 실험 그룹과, 노출을 잴 영역에 달 ref를 돌려준다. 영역이 화면에 처음 들어온 순간 노출을 보낸다.
 *
 * `enabled`는 실험 대상 조건이다(예: 앱 웹뷰이고 카드가 있음). 조건 밖의 사용자는 배정하지 않아
 * 분석 모집단에 섞이지 않는다. 그룹이 null이면 지금 UI를 보여 준다.
 * 노출 영역은 모든 그룹에서 같은 위치에서 시작해야 한다. 한 그룹만 늦게 보이면 노출 시점이 그룹마다 달라진다.
 * 뷰포트에 닿기만 하면(threshold 0) 노출로 친다. 목록처럼 큰 영역은 절반이 보일 일이 없기 때문이다.
 * IntersectionObserver는 가림을 모른다. 메인 팝업 같은 오버레이에 덮여 있어도 노출로 잡히므로,
 * 오버레이가 그룹마다 다르게 뜨면 `enabled`를 오버레이가 닫힌 뒤로 미룬다. 모든 그룹에 똑같이 뜨면 편향이 아니라 희석이다.
 *
 * 화면 진입 자체가 노출이면(예: 상세 페이지 기본 탭) 이 훅 대신 `getVariant`·`trackExposure`를 직접 쓴다.
 */
const useExperimentExposure = <V extends string>(
  experiment: Experiment<V>,
  enabled: boolean,
) => {
  const variant = enabled ? getVariant(experiment) : null;
  const [element, setElement] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!variant || !element) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      trackExposure(experiment, variant);
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [experiment, variant, element]);

  return { variant, exposureRef: setElement };
};

export default useExperimentExposure;

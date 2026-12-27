import mixpanel from 'mixpanel-browser';

/**
 * 끝난 실험이 남긴 흔적을 지운다. `index.tsx`가 Mixpanel 초기화 직후 부른다.
 *
 * `trackExposure`가 등록한 super property는 mixpanel이 자기 localStorage에 영구 보관하므로 실험 코드를
 * 지우는 것만으로는 사라지지 않는다. unregister를 부르지 않으면 실험이 끝난 뒤에도 기존 방문자의 모든
 * 이벤트에 그룹이 계속 따라붙어 데이터가 오염된다.
 * 실험을 끝낼 때 그 실험의 `key`를 아래 목록에 더한다. 기존 방문자가 한 번씩 재방문하면 역할이 끝나므로
 * 두어 릴리스 뒤 목록에서 빼도 된다.
 */
const RETIRED_SUPER_PROPERTIES = [
  // main_redesign (2026-09, 로컬 배정 시절의 실험과 그 보조 속성)
  'main_redesign',
  'experiment_storage_blocked',
  'experiment_definition_changed',
];

/** 로컬 배정 시절(main_redesign)에 그룹을 적어 두던 localStorage 키. 지금 배정은 저장하지 않는다 */
const RETIRED_ASSIGNMENT_KEY = 'moadong_experiments';

export const cleanupRetiredExperiments = () => {
  try {
    RETIRED_SUPER_PROPERTIES.forEach((property) =>
      mixpanel.unregister(property),
    );
  } catch {
    // 토큰이 없어 Mixpanel이 초기화되지 않으면 unregister가 던진다. 렌더 전 최상위 호출이라 삼키지 않으면 흰 화면이 된다
  }

  try {
    localStorage.removeItem(RETIRED_ASSIGNMENT_KEY);
  } catch {
    // 저장소 접근이 막힌 방문에는 지울 배정도 없다
  }
};

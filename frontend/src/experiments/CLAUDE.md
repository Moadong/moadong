# experiments — A/B 실험 배정·노출

실험 결과는 Mixpanel Experiments 리포트(노출 이벤트 기반)나 super property로 나눈 Insights·Funnels로 본다. 판정 지표와 결과는 팀 노션 "실험·결정 로그"에 착수 전에 적는다.

- `experiment.ts` - 실험 정의(`Experiment`)와 배정·노출
  - `getVariant(experiment)`: Mixpanel distinct_id와 실험 `key`의 해시로 그룹을 정한다. 저장하지 않고 매번 계산하므로 동기이고 지연이 없다. distinct_id를 못 읽으면 null(실험 제외, 지금 UI). Mixpanel Feature Flags는 저장된 값이 없으면 받는 데 중앙값 760ms, p90 1,411ms가 걸려(2026-12 실측, SDK 2.87) 쓰지 않는다
  - `trackExposure(experiment, variant)`: super property `{[key]: variant}` 등록 후 `$experiment_started`(`Experiment name`·`Variant name`) 전송, 실험별로 페이지 로드당 한 번. 배정 시점이 아니라 사용자가 실험 화면을 실제로 본 시점에 부른다
- `useExperimentExposure.ts` - 영역이 화면에 들어온 순간 노출을 보내는 훅. `{ variant, exposureRef }`를 돌려준다. 화면 진입 자체가 노출이면 훅 대신 `getVariant`·`trackExposure`를 직접 쓴다
- `cleanupRetiredExperiments.ts` - 끝난 실험의 super property를 지운다(`index.tsx`가 호출)

## 실험 추가·종료

1. 실험 파일에 `const X: Experiment<'control' | 'treatment'> = { key: 'x_v1', variants: ['control', 'treatment'] }`처럼 정의한다. `key`는 snake_case로 하고 실험마다 다르게 둔다(배정 salt를 겸해 같은 `key`면 두 실험의 그룹이 같아진다). 진행 중에 `key`를 바꾸면 전원이 다시 배정된다
2. 실험 대상이 아닌 사용자에게는 `getVariant`를 부르지 않는다(`enabled=false`). 모집단이 분석 단위와 같아야 한다
3. 노출 영역은 모든 그룹에서 같은 위치에서 시작해야 한다
4. 끝낼 때: 실험 코드를 지우고 `key`를 `cleanupRetiredExperiments.ts`의 목록에 더한다

## 배정이 바뀌는 경우 (분석 때 확인)

- 앱 웹뷰: distinct_id가 앱 session_id(`utils/initSDK.ts`의 identify)라 웹 저장소가 비워져도 유지된다. 다시 뽑히는 경우는 앱 재설치, 앱의 AsyncStorage 읽기·쓰기 실패(앱이 저장 안 되는 일회용 id를 써서 실행마다 다시 뽑힌다), 웹 distinct_id를 앱의 `user:<sub>`로 맞추는 작업(앱 `docs/MIXPANEL_IDENTITY_DECISION.md` B안)이다. B안은 진행 중인 실험이 없을 때 한다
- super property는 영구 저장이라, 다시 뽑힌 사용자의 다음 페이지 로드에서는 노출 영역을 보기 전까지 옛 그룹이 이벤트에 붙는다. 그룹별 전환은 super property가 아니라 노출 이벤트(`$experiment_started`) 기준으로 나눈다
- 웹: Mixpanel 익명 id라 저장소가 지워지면(Safari ITP 7일 등) 다시 뽑힌다. 웹 재방문자 비중이 큰 실험은 기간을 짧게 잡거나 이 오염을 한계로 적는다
- 웹과 앱을 오가는 사람은 distinct_id가 달라 두 그룹에 걸칠 수 있다

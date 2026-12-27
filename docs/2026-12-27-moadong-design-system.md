# 모아동 웹 디자인 시스템 개선 계획서

**2026.12.27 · 6주차 A·B 로컬 커밋 완료 · 7주차 모션 시안 검토 중 · 총 9주 예정**
**목표**　관리자가 새 비밀번호를 입력하다 오류가 나면 어느 칸을 어떻게 고쳐야 하는지 알 수 있게 한다. 이 과정에서 검증한 색상·배치·상호작용 규칙을 다른 폼과 버튼으로 확장한다.

**설계 방향**　테마는 색상의 용도, 공통 입력란은 안내 문구 배치와 접근성 연결, 화면은 비밀번호 검증과 저장을 담당한다. 두 입력 유형은 색상과 접근성 규칙을 공유한다. 공통 Field 추출은 보류했다.

**기술 환경**　React 19 · TypeScript · styled-components · Jest · Testing Library · Storybook · Chromatic · Figma
**기준**　[모아동 develop-fe 분석 시점](https://github.com/Moadong/moadong/tree/cdbd9ba998410f8fe91e758e6d0e2947e3fc7aab/frontend) · [기존 버튼 이전 설계](https://github.com/Moadong/moadong/blob/cdbd9ba99/docs/superpowers/specs/2026-10-06-button-design-system-design.md) · [SEED 설계 사례](https://seed-design.io/updates/how-seed-evolved) · [WCAG 텍스트 대비](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

## 현재 상태와 다음 작업

**기존 저장소 유지.** 6~9주차도 [Moadong/moadong의 frontend](../frontend/)에서 진행한다. 전용 저장소와 패키지는 만들지 않는다. [프로젝트 지침](../AGENTS.md)과 Node 22.12.0을 기준으로 한다.

- 1~3주차는 [첫 통합 PR #2632](https://github.com/Moadong/moadong/pull/2632)로 develop-fe에 병합했다. 4주차 버튼 시각 개선은 feature/design-system의 b037ab733까지 반영했다. 두 번째 develop-fe 통합 PR은 아직 열지 않았다. 운영 배포는 확인하지 않았다.
- 5주차 공용 Button 이전 대상은 0곳이다. 6주차에는 [원본 Figma](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong)와 실제 구현을 비교했다. [팀 개선 시안](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color)은 원본과 자동 동기화되지 않는다.
- 6주차는 `feat/spacing-radius`에서 기존 값 토큰화(`26164d541`)와 승인된 세 가지 변경(`a944b5b58`)을 분리했다. 통합 브랜치 병합 전이다.
- **다음 작업**은 7주차 버튼 모션 비교 시안을 검토하고 적용할 동작과 범위를 정하는 일이다. 제품 코드와 Storybook은 결정 후 변경한다.

### 통합 브랜치에 반영한 작업

| 작업 | 이슈 · PR | 병합 커밋 | 확인 자료 |
|---|---|---|---|
| 1주차 · Semantic Color B안 | [#2624](https://github.com/Moadong/moadong/issues/2624) · [#2625](https://github.com/Moadong/moadong/pull/2625) | `fe8b33e79` | [토큰 문서](../frontend/src/styles/DesignTokens.mdx) · [Figma 색상 가이드](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=5-12) · [변수 값](../frontend/src/styles/theme/semanticColors.ts) |
| 2주차 · 공통 InputField | [#2626](https://github.com/Moadong/moadong/issues/2626) · [#2627](https://github.com/Moadong/moadong/pull/2627) | `ce2eff387` | [Figma 상태별 시안](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=6-53) · [Storybook 스토리](../frontend/src/components/common/InputField/InputField.stories.tsx) |
| 2주차 · 관리자 비밀번호 수정 | [#2628](https://github.com/Moadong/moadong/issues/2628) · [#2629](https://github.com/Moadong/moadong/pull/2629) | `6bb56c833` | [변경 전 코드](https://github.com/Moadong/moadong/tree/cdbd9ba998410f8fe91e758e6d0e2947e3fc7aab/frontend/src/pages/AdminPage/tabs/AccountEditTab) · [변경 후 코드](../frontend/src/pages/AdminPage/tabs/AccountEditTab/) |
| 3주차 · 소개 정보 수정 | [#2630](https://github.com/Moadong/moadong/issues/2630) · [#2631](https://github.com/Moadong/moadong/pull/2631) | `8b0fdd8a7` | [CustomTextArea](../frontend/src/components/common/CustomTextArea/) |
| 1~3주차 · develop-fe 통합 | [#2632](https://github.com/Moadong/moadong/pull/2632) | `6769f85b9` | 비밀번호·소개 정보 수정 |
| 4주차 · 관리자 버튼 A안 | [#2635](https://github.com/Moadong/moadong/issues/2635) · [#2636](https://github.com/Moadong/moadong/pull/2636) | `b037ab733` | [버튼 상태](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=58-103) · [적용 화면](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=64-2) |

**로컬 참고 자료**　기존 작업 환경의 `docs/` 기준 `../../../outputs/`에 색상 비교(`semantic-color-preview.html`), 변수 값(`semantic-B.json`), 입력란 상태(`inputfield-states.html`), 변경 전 보고서(`password-audit.html`), 변경 후 화면(`admin-password-preview.html`)이 있다. 이 파일들은 저장소에 포함하지 않았다.

**다음 세션 첫 요청 예시**

> 7주차 버튼 모션 비교부터 이어가자. 현재 동작과 A·B안의 차이를 확인하고 적용 범위를 결정하자.

## 1. 무엇을 언제 결정할까

| 주차 | 핵심 질문 | 작업 결과 | 다음 단계로 넘어가는 기준 |
|---|---|---|---|
| 1주 | 오류 문구가 실제 배경에서 읽히는가? | 전후 화면, 색상 조합표, 텍스트 토큰 | 적용한 일반 텍스트 조합이 모두 4.5:1 이상 |
| 2주 | 작은 화면에서 오류 두 개를 구분하고 수정할 수 있는가? | 비밀번호 변경 화면, 입력란 상태별 스토리 | 겹침·잘림이 없고 오류가 해당 입력에만 연결됨 |
| 3주 | 여러 줄 입력에도 같은 규칙이 필요한가? | 두 입력 유형 비교표, 공통화 결정 | 공통 규칙과 각 입력 유형의 고유 동작을 테스트로 구분 |
| 4주 | 어떤 버튼을 함께 관리할 수 있는가? | 최신 사용처 목록, 시안 대조표 | 이전 가능·보류·제외 수의 합이 조사 대상 수와 일치 |
| 5주 | 이전해도 화면과 동작이 유지되는가? | 첫 버튼 묶음 이전 또는 보류 근거 | 이전한 사용처의 렌더·동작 검증 또는 적격 0건 근거와 저장소 결정 기록 |
| 6주 | 어떤 간격과 곡률에 공통 이름을 붙일까? | 폼·버튼에 적용한 토큰과 사용 예 | 동일 값으로 치환한 곳의 의도하지 않은 시각 변화 0건 |
| 7주 | 누름과 취소에 어떤 피드백이 필요한가? | 버튼 모션 비교 데모와 동작 명세 | 키보드·터치·모션 감소 환경에서 동작 확인 |
| 8주 | 팀원이 문서만 보고 같은 품질을 만들 수 있는가? | 재사용 관찰 기록과 문서 개선 | 추가 CSS·질문·작업 시간과 원인을 기록 |
| 9주 | 무엇을 자동화할 가치가 있는가? | 검증 도구 한 가지 또는 보류 근거, 사례 보고서 | 같은 과제로 전후 비교하고 유지 비용까지 설명 |

**저장소 운영 원칙**　5주차에 기존 저장소 유지를 결정했다. 외부 도입 수요나 독립 배포 필요가 생기면 아래 조건으로 재검토한다.

### 브랜치와 병합 전략

`develop-fe`의 `cdbd9ba99`에서 통합 브랜치 `feature/design-system`을 만들었다. 작업 브랜치는 앞선 변경이 반영된 통합 브랜치에서 분기하고 같은 통합 브랜치로 PR을 올린다.

| 순서 | 작업 브랜치 | 상태 | 검토 범위 |
|---|---|---|---|
| 1 | `feat/semantic-color` | 병합 완료 | B안 13개 역할, 대비 테스트, Storybook 토큰 문서 |
| 2 | `feat/input-field` | 병합 완료 | 입력 상태와 접근성, 기존 사용처 호환성 |
| 3 | `feat/admin-password` | 병합 완료 | PC·모바일 비밀번호 수정 화면과 저장 동작 |
| 4 | `feat/text-area` | 병합 완료 | 여러 줄 입력 비교와 검증, Field 추출 여부 결정 |
| 5 | `feat/button` | 통합 브랜치 병합 완료 | 관리자 버튼 시각 개선 · 공용 이전 0곳 |
| 6 | `feat/spacing-radius` | 로컬 커밋 완료 | 기존 값 토큰화 및 세 가지 조정 |
| 7 | `feat/motion` | 7주차 | 누름·취소·모션 감소 |

- 작업별 이슈와 PR 양쪽에 `🥕 Design System` 라벨을 붙이고 PR 첫 줄에 `Close #이슈번호`를 쓴다. 시안과 전후 화면 또는 토큰 표, 검증 결과와 미확인 범위를 첨부한다. 자동 검사 상태와 실제 리뷰 댓글을 모두 확인한 뒤 병합한다.

- 통합 브랜치에 주기적으로 최신 `develop-fe`를 병합한다. 각 묶음을 올리기 전에 통합 상태에서 타입 검사, 관련 테스트, Storybook 빌드와 시각 검증을 다시 수행한다. 통합 브랜치 대상 PR에서 Chromatic이 실행되지 않으면 로컬 Storybook 확인 결과를 기록한다.
- 첫 통합은 #2632로 완료했다. 다음 통합 전 최신 develop-fe를 반영하고 #2636의 시각 개선을 검증한다. 6~7번 통합은 7주차 말에 검토한다. 병합과 운영 배포는 별도로 기록한다.

## 2. 변경 전 기준과 작업 범위

| 기준 커밋 `cdbd9ba99`에서 확인한 사실 | 당시 확인 과제 |
|---|---|
| 흰 배경을 가정한 오류·성공·글자 수 문구 대비는 각각 3.22:1, 3.51:1, 1.73:1 | 실제 렌더링 배경, 글꼴 크기, Figma 지정값 |
| 오류 문구가 절대 위치와 한 줄 표시를 사용한다. 계정 편집 화면이 데스크톱 10px, 모바일 16px을 별도로 확보한다. | 두 오류가 동시에 나타날 때와 글자 확대 시 실제 겹침 여부 |
| InputField 사용 표현 15곳 중 10곳이 관리자 화면이다. | 각 사용처의 외부 여백 보정과 라벨 제공 방식 |
| styled.button 표현 168곳, 저장된 버튼 목록 205항목 | 정의와 사용처의 단위가 다르므로 이전율은 재조사 후 계산 |

위 표는 변경 전 정적 분석이다. 개선 후 검증 결과는 3절과 5절에 기록했다. 실제 사용자 장애나 운영 배포 효과는 측정하지 않았다.

- **유지할 것**　모아동 브랜드 팔레트, 비밀번호 정책과 검증 시점, 저장 API, 추적 이벤트, 공개된 입력 속성의 호환성.
- **제외할 것**　네이티브 앱, 전면 리브랜딩, 전체 컴포넌트 일괄 교체, 신규 토큰 서버나 MCP 구축.
- **작업 방식**　실행 시 executing-plans 또는 subagent-driven-development로 아래 체크리스트를 진행한다. 각 변경은 실패 재현 → 최소 수정 → 재검증 → 독립 커밋 순서로 진행한다. 문서의 경로와 명령은 기존 저장소의 `frontend/` 기준이다.
- **판단 원칙**　SEED에서는 설계 근거와 검증 방법을 참고한다. 색상과 치수는 모아동 화면으로 결정한다. 기존 결정을 바꾸면 이유와 영향을 기록한다.

## 3. 첫 3주 실행 체크리스트

### 1주차 A · 시안과 실제 화면 대조

- [x] [원본 회원 정보 관리 시안](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=6592-18948)과 `cdbd9ba99`의 비밀번호 수정 화면을 비교했다. 원본의 아이디 표시는 추가하지 않았고 기존 비밀번호 보기 기능은 유지했다.
- [x] 변경 전 보고서(`password-audit.html`)에 320·390·1280px의 기본, 첫 칸 오류, 두 칸 오류, 입력 수정 완료 상태를 기록했다. 인증과 저장 요청을 제외한 로컬 Chromium 렌더링이다. 테스트 계정으로 저장하지 않았다.
- [x] 루트 글자 크기 200%에서 첫 오류 문구가 다음 입력란과 모바일 9px, PC 7px 겹쳤다. 안내의 고정 위치와 한 줄 제한을 없애고 문구 길이에 따라 높이가 늘어나는 방식을 적용했다.
- [ ] 고정 여백안과 가변 높이안의 Figma 비교 자료, 각 상태의 줄 수·간격과 버튼 이동량 기록은 미완료다. 색상 B안 비교와 구분한다.
- [ ] 다섯 검증 항목 중 전체 화면 확대와 여러 줄 입력의 비교 결과를 아래 표에 보완한다.

| 검증 항목 | 확인한 결과 | 남은 확인 |
|---|---|---|
| 두 칸 오류 | 각 입력란이 자신의 오류 설명만 참조한다. | VoiceOver 실제 낭독 |
| 한 칸 수정 | 수정한 칸만 기본 안내로 돌아가는 테스트가 통과했다. | 실기기에서 오류 전환 확인 |
| 긴 한글 안내와 확대 | InputField 단독으로 루트 글자 크기 200%에서 줄바꿈과 겹침을 확인했다. | 최종 화면 전체 확대와 저장 버튼 간격 |
| 오류와 글자 수 | InputField에서 동시 표시와 설명 연결을 확인했다. | CustomTextArea는 상단 카운터와 하단 설명을 분리했다. 실기기 낭독은 미확인 |
| 보기·숨기기 | 값과 이름 유지, 입력란별 토글 구분을 테스트했다. | 실기기 키보드와 함께 확인 |

### 1주차 B · Semantic Color 기반 구축 (PR 1)

**기준**　[Figma B안](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc?node-id=5-12) · `feat/semantic-color` → `feature/design-system`

- [x] 기존 팔레트 값은 보존하고 Gray/650, Gray/750, Red/700을 `src/styles/theme/colors.ts`에 추가한다. Figma Gray/850은 웹 gray[900]을 사용한다.
- [x] `src/styles/theme/semanticColors.ts`에 fg 6개, bg 3개, stroke 4개를 정의하고 `theme/index.ts`에서 노출한다.
- [x] `src/styles/theme/semanticColors.test.ts`에서 13개 색상 매핑과 실제 사용 조합 10개의 대비를 검사한다. 일반 텍스트는 4.5:1, 필수 경계는 3:1을 반올림 전에 판정한다.
- [x] `src/styles/DesignTokens.mdx`에 색상 견본, 용도, 허용 배경 및 보조 구분선 제한을 기록한다.
- [x] #2627에서 공통 입력란에 적용하고 #2629에서 관리자 화면을 검증했다. 성공·글자 수 전용 색상은 이번 B안에 포함하지 않는다.

```sh
npm test -- --runInBand --coverage=false --runTestsByPath src/styles/theme/semanticColors.test.ts
```

### 2주차 · 관리자 비밀번호 변경 화면

**Figma**　[PC 기본](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=8-46) · [PC 오류](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=8-128) · [모바일 기본](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=8-103) · [모바일 오류](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=8-187)

- [x] [InputField](../frontend/src/components/common/InputField/)에 `variant="semantic"`을 추가했다. 기존 사용처는 기본값 `legacy`를 유지한다. Storybook에는 기본·포커스·입력 완료·오류·오류와 포커스·비활성·읽기 전용과 긴 오류 및 글자 수 예시를 담았다.
- [x] 보이는 라벨과 입력을 연결했다. `useId`로 만든 ID를 이용해 표시 중인 설명과 글자 수만 `aria-describedby`에 연결하고, 오류가 사라질 때 `aria-invalid`를 해제한다.
- [x] [AccountEditTab](../frontend/src/pages/AdminPage/tabs/AccountEditTab/)에서 PC와 모바일 폼을 통합했다. 별도 모바일 파일과 오류 여백 보정을 제거했다. PC는 제출 시 검증하고 모바일은 조건 충족과 두 값 일치 시에만 하단 버튼을 활성화한다.
- [x] 320×568에서 재입력란을 가리던 운영진 문의 버튼을 이 화면에서만 안내 문구의 링크로 옮겼다. 높이 600px 이하 모바일에서는 상단 여백을 줄였다.
- [x] #2629에서 Harry 5건과 CodeRabbit 2건을 반영했다. 공통 하단 영역 재사용, 클릭과 Enter 제출 조건 통일, 문의 상수 이동과 경로별 테스트, 저장 중 편집 차단, 실패 후 같은 값으로 재제출까지 검증했다.
- [x] 최종 작업 커밋 `2c7ac6cf7`에서 Jest 146개 스위트 1,149개 테스트, 타입 검사, 변경 파일 ESLint·Prettier가 통과했다. Harry와 Vercel이 통과했고 CodeRabbit의 두 댓글은 해결 처리됐다. 한도 때문에 마지막 커밋의 CodeRabbit 재검사는 생략됐다.
- [x] 로컬 Chromium에서 320·390·700·701·1280·1440px의 기본·두 칸 오류·수정 완료와 Enter 제출을 확인했다. API와 사용자 정보는 모의 데이터로 대체했다.
- [ ] Figma 재조회 제한으로 기존 캡처와 시안 제작 수치를 사용했다. 최신 원본과 최종 화면의 차이, VoiceOver, 실기기 웹뷰·키보드, 브라우저 전체 확대는 별도 확인한다. 실제 계정 비밀번호는 변경하지 않았다.

### 3주차 · 여러 줄 입력과 첫 통합

- [x] [소개 정보 수정](../frontend/src/pages/AdminPage/tabs/ClubIntroEditTab/)의 소개·활동·인재상·혜택에 [CustomTextArea](../frontend/src/components/common/CustomTextArea/)의 semantic 스타일을 적용했다. [상태별 시안](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=22-102) · [PC](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=29-98) · [모바일](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=30-114)
- [x] 공통 Field 추출을 보류했다. InputField는 하단 글자 수와 비밀번호 보기, TextArea는 상단 글자 수와 자동 높이·지우기를 담당한다. 색상과 라벨·설명 연결 규칙은 공유한다.

| 경로 | 변경 전 | 변경 후 |
|---|---|---|
| PC | filled 4곳 | semantic 4곳, 라벨 오른쪽 글자 수와 하단 안내 |
| 모바일·태블릿 | ClearableTextArea 4곳과 별도 라벨 | semantic 4곳, 지운 뒤 포커스 복원, 문의 링크를 FAQ 아래로 이동 |
| 지원서 편집·학생 답변 | outlined 또는 filled | 기존 스타일 유지, 읽기 전용이면 지우기 숨김 |

**#2632 검증 기록**　Jest 148개 스위트 1,163건, 타입 검사와 Storybook 빌드 통과. 700↔701px 전환 시 값·태그 유지와 저장 실패 후 재시도를 검증했다. 모의 API로 320·375·390·700·701·1280px에서 글자 크기 두 배와 최대 길이 입력 시 라벨·카운터가 겹치지 않았다. 실제 서버 저장, 실기기 키보드·웹뷰·VoiceOver는 미확인이다.

## 4. 4~9주차 진행 기록과 계획

### 4주차 · 버튼 분류와 관리자 버튼 개선

- [x] b037ab733 기준으로 `npm run button:inventory`를 임시 사본에서 실행했다. 저장된 205곳에서 ID 기준 16곳이 빠지고 49곳이 추가돼 238곳이다. 정의 185개, 스타일 키 171개다. 공용 Button 직접 사용 14회는 별도 지표다. 저장소의 sites.json은 갱신하지 않았다.
- [x] [기존 이전 설계](superpowers/specs/2026-10-06-button-design-system-design.md)에 따라 두 도메인 이상에서 반복되는 정적 후보 15곳을 확인했다. 지우기·삭제 5곳과 더보기 3곳은 이미 관리자 공통 버튼이다. 전체 선택·선택지 삭제·정렬·설정 행 5곳은 초기화 스타일만 같고 지도 2곳은 미리보기 카드다.

| 판정 | 수 | 근거 |
|---|---:|---|
| 이전 가능 | 0 | 두 도메인 이상에서 재사용할 수 있고 원본·렌더·공용 스타일이 일치하는 새 묶음 없음 |
| 보류 | 4 | 항목 추가 루트, AI 초안, 일정 저장, 학기 추가 |
| 이번 이전 제외 | 234 | 단일 도메인 182, 오류 테스트 11, 공용 Button 기반 9, 기능 전용 9, 관리자 공통 8, 윤곽형 공통 7, 데모 6, 지도 카드 2 |
| 합계 | 238 | 정적 사용처 기준. 전체 화면 시각 검증 건수가 아니다. |

**#2636은 시각 개선 작업이다.** 관리자 항목 추가 5곳은 내부 루트 1곳으로 집계했다. PC AI 초안 1곳과 소개 데모 2곳까지 합친 변경 범위는 JSX 8곳이다. 시맨틱 색상은 13개에서 16개로 늘었다. 항목 추가·AI 기본 문구 대비는 각각 2.67→7.08, 3.22→18.88로 개선했다. PR에서 모의 응답으로 중복 생성 차단·소진·실패 복구를 확인했다. 실제 AI 서버와 앱 웹뷰는 미검증이다.

### 5주차 · 이전 대상 확정

- [x] 관리자 7곳을 비교했다. 기본·모집 정보 저장, 비밀번호 변경, 활동사진·지원서 관리 저장은 이미 공용 Button을 쓴다. 나머지 일정 저장은 원본과 규격이 다르고 학기 추가는 화면 전용 원본을 확인하지 못했다. 아래 표에 차이를 기록했다.
- [x] **적격 0곳, 실제 이전 0곳.** 계획의 후보 없음 조건에 따라 이전을 종료했다. 항목 추가와 AI 초안은 각각 37px 채움형과 40px 윤곽형으로 상태도 다르다. 별도 제품 도메인에서 같은 규격과 동작을 요구할 때 재검토한다.
- 공용 Button 신규 테스트와 포커스·비활성 스토리 보강, 이전 전후 렌더·동작 검증은 수행하지 않았다. 향후 이전 시 먼저 `frontend/src/components/common/Button/Button.test.tsx`를 작성해 기본 type·명시적 submit·disabled 클릭 차단을 검증한다. `frontend/`에서 `npm run test:scripts`와 `npm test -- --runInBand --coverage=false --runTestsByPath src/components/common/Button/Button.test.tsx`를 실행하고 Storybook에서 긴 문구·포커스·비활성 상태를 확인한다.

### 5주차 · 기존 저장소 유지 결정

| 판단 기준 | 근거 |
|---|---|
| 재사용 수요 | 새 입력 스타일은 관리자 비밀번호·소개 정보 수정에 적용했다. 다른 프로젝트의 확정된 도입 항목과 일정은 확인되지 않았다. |
| 분리 가능성 | 색상 토큰은 팔레트만 참조한다. 입력란·버튼은 서비스 API나 라우터에 직접 의존하지 않지만 SVG, 테마, DOM 기반 높이 조절 등 웹 의존성이 있다. |
| 독립 배포 | 입력란에 semantic 선택지를 추가하고 기존 기본값과 공용 Button 인터페이스를 유지했다. 독립 버전으로 해결할 충돌이 확인되지 않아 화면과 함께 검증·복구하는 방식을 유지한다. |
| 운영 비용 | 현행 Storybook·Chromatic은 frontend 기준이다. 전용 패키지 배포·호환성·문서 담당자와 소비처 업데이트 절차가 확인되지 않았다. |

다른 프로젝트의 도입 항목·일정이 확정되거나 독립 버전 관리가 필요한 사례가 발생하면 재검토한다. 배포·문서 담당자와 호환성·업데이트·복구 절차를 먼저 정한다. 앱에서 색상만 필요하면 토큰 공유부터 검증한다.

### 6주차 · 간격과 모서리

**변경 전 기준**　 원본 Figma ‘페이지 최종’의 프레임과 b037ab733의 실제 컴포넌트·관련 컨테이너를 Chrome에서 분리 렌더링한 결과다. PC 1280px에서 본문 폭 852px, 모바일 터치 에뮬레이션 375px에서 안전 영역 0을 사용했다. 단위는 px이며 안쪽 여백은 세로·가로, 하단 영역 여백은 위·좌우·아래 순이다. 입력 내용의 시작 위치에는 테두리를 포함했다.

| 원본과 측정 대상 | 원본 Figma | 변경 전 구현 | 해석 |
|---|---|---|---|
| [PC 비밀번호 입력](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=6592-18959) | 높이 46, 반경 10, 왼쪽 18 | 높이 48, 반경 8, 왼쪽 16 | 보기 버튼을 포함한 외곽 기준 |
| PC 비밀번호 배치 | 입력 상자 사이 10, 마지막 상자와 제출 사이 10 | 라벨·입력·안내 사이 9, 묶음 사이 24, 마지막 안내 뒤 38 | 원본에는 개별 라벨·도움말이 없다. 현재 기본 상태의 상자 사이 약 86.4, 마지막 상자와 제출 사이 약 69.4를 고정 간격으로 쓰지 않는다. |
| [PC 비밀번호 변경 버튼](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=6592-18978) | 높이 46, 반경 10 | 높이 48, 반경 10 | 입력란과 버튼의 반경이 다르다. |
| [모바일 소개·활동 빈 입력](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=10495-13504) | 폭 335, 높이 54, 반경 14, 안쪽 16·18 | 폭 335, 높이 76, 반경 8, 안쪽 14·16 | 구현은 두 줄 기준이며 CSS 패딩 13·15에 테두리 1을 더했다. |
| 모바일 소개·활동 배치 | 헤더→입력 8, 항목 사이 16 | 헤더→입력 9, 항목 사이 16 | 라벨과 글자 수를 포함한 헤더 기준 |
| [모바일 빈 FAQ 카드](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=10496-14871) | 안쪽 16·18, 설명→버튼 8, 반경 14 | 안쪽 16·18, 설명→버튼 8, 반경 14 | 카드와 입력란을 구분한다. |
| [FAQ 추가](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=11029-11456) | 91×37, 반경 14, 아이콘 간격 6 | 98×37, 반경 14, 아이콘 간격 6 | 구현은 최소 폭 98 |
| [기본](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=6592-17571)·[모집](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=6592-17498) 정보 저장 | 둘 다 135×42, 반경 10 | 각각 150×42, 135×42, 반경 10 | 고정 폭과 중앙 정렬을 고려해 CSS 패딩만으로 시각 차이를 판단하지 않는다. |
| [활동사진 저장](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=10496-15394) | 영역 10·20·20, 버튼 335×50, 반경 10 | 영역 10·20·20, 버튼 335×50, 반경 14 | 바깥 여백 일치 |
| [지원서 관리 저장](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=10615-25016) | 335×50, 반경 10 | 335×50, 반경 14 | 원본 캡처가 잘려 노드 속성만 대조 |
| [일정 저장](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=11203-32958) | 영역 10·24·20, 버튼 327×50, 반경 10 | 영역 10·24·20, 버튼 327×52, 반경 14 | 영역 높이는 80→82 |
| [학기 추가 참고용 공통 시안](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong?node-id=10614-11808) | 327×50, 반경 10 | 335×50, 반경 10 | 화면 전용 시안이 없어 위반으로 판정하지 않는다. 기본 HTML 타입도 확인이 필요하다. |

#### A · 기존 값 토큰화 (`26164d541`)

- [x] [간격](../frontend/src/styles/theme/spacing.ts) 6개와 [반경](../frontend/src/styles/theme/radius.ts) 3개를 테마와 [Storybook 토큰 문서](../frontend/src/styles/DesignTokens.mdx)에 연결했다.
- [x] 라벨·안내 간격은 9px 토큰을 공유하고 입력 묶음·관리자 섹션 간격은 각각 16px로 분리했다. 각 역할을 따로 조정할 수 있다. 입력 좌우 여백은 15px, 하단 영역 위·아래는 10·20px, 입력·버튼·하단 버튼 반경은 8·10·14px로 유지했다.
- [x] Chrome에서 너비 320·375·700·701·1280px마다 9개 상태를 비교했다. 총 45건의 픽셀과 배치가 일치했다.

#### B · [승인한 변경안 3개](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=108-152) 적용 (`a944b5b58`)

| 대상 | 변경 | 유지한 범위와 이유 |
|---|---|---|
| 공통 InputField·CustomTextArea의 시맨틱 입력란 | 라벨 간격 9 → 8px | 안내 문구·글자 수 간격은 9px로 두어 라벨 조정이 다른 간격에 전파되지 않게 했다. |
| 500px 이하 관리자 저장 버튼 | 반경 14 → 10px (`radius.mobileSave`) | 하단 영역의 저장용 변형 9곳과 일정 추가 시트만 원본에 맞췄다. 501px 이상과 학생용 하단 버튼, 화면별 좌우 여백과 높이는 유지했다. |
| 700px 초과 기본 정보 수정 저장 버튼 | 폭 150 → 135px | 모집 정보와 원본 규격을 맞추고 오른쪽 정렬과 높이 42px는 유지했다. |

- [x] Chrome에서 모의 데이터를 사용한 탭과 관련 컴포넌트를 320·375·500·501·700·701·1280px에서 대조했다. 73건 중 35건은 승인된 스타일만 적용한 기대 화면과, 38건은 이전 화면과 일치했다. 701px의 3건은 기준 CSS를 첫 렌더 전에 적용해 세 번 다시 비교했다.
- [x] Jest 147개 스위트 1,134건, 타입 검사, 변경한 TS 파일의 린트·포맷 검사와 Storybook 빌드를 통과했다.
- 실기기 안전 영역·키보드, 앱 웹뷰, 실제 서버 저장 및 비교 대상 밖의 화면은 검증하지 않았다.

### 7주차 · 누름 피드백

- [x] [테마 전환](../frontend/src/styles/theme/transitions.ts)은 150·300·500ms다. [공용 Button](../frontend/src/components/common/Button/Button.tsx)은 배경색에 200ms를 직접 지정한다. 기본값은 크기 변화가 없다. `animated`를 명시한 8곳은 관리자 6곳과 학생 지원서·프로필 설정이다.
- [x] 기존 `animated`는 호버 시 400ms 동안 100 → 105 → 100%로 움직이고 누르면 95%로 줄어든다. Chrome에서 진입 165ms 뒤 누르면 호버 애니메이션이 우선해 약 104%로 확대됐고, 계속 누르면 종료 후 95%가 됐다. 모션 감소 설정에서도 확대됐다. 영역 밖 해제와 터치 취소 에뮬레이션 후 실행은 0회, Enter·Space는 각 1회, 비활성 버튼은 0회였다.
- [x] 제품과 분리한 비교 시안에서 현재안, A안(누를 때만 90ms에 98%로 축소), B안(색상만 변경)을 비교한다. 두 제안은 150ms에 복귀하며 모션 감소 시 색상만 즉시 바꾼다.
- [ ] 시안 선택 후 적용할 사용처를 정하고 기존 버튼과 선택안을 같은 Storybook 스토리에 배치한다.
- [ ] 누른 뒤 영역 밖에서 놓기, 터치 취소, 키보드 실행, disabled, prefers-reduced-motion을 검증한다. 취소 후 축소 상태가 남거나 동작이 두 번 실행되면 적용을 보류한다.
- [ ] 선택한 동작과 제외한 대안의 이유를 Button.stories.tsx와 `docs/features/components/Button.md`에 남긴다.

### 8~9주차 · 팀 도입과 자동화 판단

- [ ] 동료에게 문서만으로 다른 입력 폼을 구성해 보도록 제안한다. 동료 참여가 어려우면 자체 시범 적용으로 명시한다.
- [ ] 추가 CSS, 질문, 검색 시간, 시안 불일치를 기록한다. 기존 `scripts/figma-story-diff/`, `scripts/eslint-rules/`, Chromatic으로 해결 가능한 문제부터 분류한다.
- [ ] 반복 비용이 확인된 한 가지 문제만 자동화한다. 예를 들어 새 색상 조합의 대비 검사가 반복되면 1주차 테스트의 대상 표를 확장한다. 검출 실패 사례와 정상 예시를 함께 테스트한다.
- [ ] 같은 과제로 재검증한다. 반복 비용이 작거나 비교할 근거가 부족하면 자동화를 보류하고 판단 근거를 남긴다.

## 5. 리뷰와 성과 기록

매 변경마다 관련 Jest 테스트, `npm run typecheck`, `npm run build-storybook`을 확인한다. Chromatic에서 스냅샷이 생략되면 로컬 화면을 비교하고 수동 확인으로 기록한다. 문제가 생기면 해당 사용처의 이전부터 되돌릴 수 있도록 테마 추가와 적용을 분리한다.

| 지표 | 계산 방식 | 결과 기록 |
|---|---|---|
| 색상 대비 | 통과 조합 수 / 실제 검사 조합 수 | 흰 배경 오류 문구 3.22:1 → 6.57:1. B안 토큰 테스트 10/10 통과(문자 7, 경계 3) |
| 오류 표시 | 겹침·잘림 건수 / 폭과 상태별 검사 수 | 기존 루트 200%에서 3개 폭 모두 겹침. 개선 후 기본 배율에서 6개 폭 × 3상태의 안내·하단 영역 간격 검사 통과 |
| 접근성 | 이름과 설명 연결 통과 수 / 검사 입력 수 | 두 비밀번호 입력란 모두 자동 검사 통과. 실제 낭독 미확인 |
| 버튼 이전 | 이전 완료 수 / 시안 대조 후 확정한 적격 수 | 적격 0건 · 이전 0건 · 이전율 해당 없음 |
| 팀 재사용 | 추가 스타일 수, 질문 수, 작업 시간 | 참여자 수와 과제 난이도 병기 |

**포트폴리오에 남길 자료**　첫 화면과 문제 증거 → 직접 그린 두 시안 → 선택 기준과 포기한 대안 → Figma와 코드의 대응 관계 → 모바일 동작 영상 → 측정 결과와 한계. 개인 기여와 팀 결정을 구분하고 실제 배포 여부를 표기한다.

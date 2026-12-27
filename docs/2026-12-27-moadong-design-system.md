# 모아동 웹 디자인 시스템 개선 계획서

**2026.12.27 · 2주차 핵심 구현 완료 · 3주차 착수 전 · 총 9주 예정**
**목표**　관리자가 새 비밀번호를 입력하다 오류가 나면 어느 칸을 어떻게 고쳐야 하는지 알 수 있게 한다. 이 과정에서 검증한 색상·배치·상호작용 규칙을 다른 폼과 버튼으로 확장한다.

**설계 방향**　테마는 색상의 용도, 공통 입력란은 안내 문구 배치와 접근성 연결, 화면은 비밀번호 검증과 저장을 담당한다. 두 번째 입력 유형에서도 같은 규칙이 필요할 때 공통 구조를 추출한다.

**기술 환경**　React 19 · TypeScript · styled-components · Jest · Testing Library · Storybook · Chromatic · Figma
**기준**　[모아동 develop-fe 분석 시점](https://github.com/Moadong/moadong/tree/cdbd9ba998410f8fe91e758e6d0e2947e3fc7aab/frontend) · [기존 버튼 이전 설계](https://github.com/Moadong/moadong/blob/cdbd9ba99/docs/superpowers/specs/2026-10-06-button-design-system-design.md) · [SEED 설계 사례](https://seed-design.io/updates/how-seed-evolved) · [WCAG 텍스트 대비](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

## 다음 세션에서 시작할 일

**첫 작업은 관리자 → 소개 정보 수정(`/admin/club-intro`)의 PC·모바일 시안과 실제 구현 비교다.** 화면별로 입력 높이, 줄바꿈, 글자 수, 오류, 지우기 동작을 표로 정리한다. 3주차 시안 제작과 코드 변경은 아직 시작하지 않았다.

- **작업 위치**　[기존 저장소의 프론트엔드](../frontend/) · `frontend/` · Node 22.12.0
- **현재 위치**　`feature/design-system`에 세 PR을 병합했다. 마지막 동기화 커밋은 [6bb56c833](https://github.com/Moadong/moadong/commit/6bb56c8339a93ece71365e67ebd389bf3b70da7e)이다. 첫 `develop-fe` 통합 PR과 운영 배포는 아직 진행하지 않았다.
- **재개 순서**　저장소의 [AGENTS.md](../AGENTS.md)를 읽고 작업 트리와 최신 원격 상태를 확인한다. [모아동 원본 Figma](https://www.figma.com/design/LB4VudDhuIGjFayrm1kge1/moadong)에서 소개 정보 수정 프레임을 먼저 찾는다. [design 팀 디자인 시스템 파일](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color)은 원본과 자동 동기화되지 않는다.
- **주의할 차이**　[PC 화면](../frontend/src/pages/AdminPage/tabs/ClubIntroEditTab/ClubIntroEditTab.tsx)은 `CustomTextArea`, [모바일·태블릿 화면](../frontend/src/pages/AdminPage/tabs/ClubIntroEditTab/ClubIntroEditTabMobile.tsx)은 `ClearableTextArea`를 쓴다. 두 경로를 각각 확인한다.

### 통합 브랜치에 반영한 작업

| 작업 | 이슈 · PR | 병합 커밋 | 확인 자료 |
|---|---|---|---|
| 1주차 · Semantic Color B안 | [#2624](https://github.com/Moadong/moadong/issues/2624) · [#2625](https://github.com/Moadong/moadong/pull/2625) | `fe8b33e79` | [토큰 문서](../frontend/src/styles/DesignTokens.mdx) · [Figma 색상 가이드](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=5-12) · [변수 값](../frontend/src/styles/theme/semanticColors.ts) |
| 2주차 · 공통 InputField | [#2626](https://github.com/Moadong/moadong/issues/2626) · [#2627](https://github.com/Moadong/moadong/pull/2627) | `ce2eff387` | [Figma 상태별 시안](https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=6-53) · [Storybook 스토리](../frontend/src/components/common/InputField/InputField.stories.tsx) |
| 2주차 · 관리자 비밀번호 수정 | [#2628](https://github.com/Moadong/moadong/issues/2628) · [#2629](https://github.com/Moadong/moadong/pull/2629) | `6bb56c833` | [변경 전 코드](https://github.com/Moadong/moadong/tree/cdbd9ba998410f8fe91e758e6d0e2947e3fc7aab/frontend/src/pages/AdminPage/tabs/AccountEditTab) · [변경 후 코드](../frontend/src/pages/AdminPage/tabs/AccountEditTab/) |

**로컬 참고 자료**　기존 작업 환경의 `docs/` 기준 `../../../outputs/`에 색상 비교(`semantic-color-preview.html`), 변수 값(`semantic-B.json`), 입력란 상태(`inputfield-states.html`), 변경 전 보고서(`password-audit.html`), 변경 후 화면(`admin-password-preview.html`)이 있다. 이 파일들은 저장소에 포함하지 않았다.

**다음 세션 첫 요청 예시**

> 이 계획서의 3주차부터 이어가자. 관리자 ‘소개 정보 수정’ 화면의 Figma와 PC·모바일 구현을 비교하고, InputField와 공통으로 쓸 수 있는 규칙과 각 화면에 남길 동작을 정리해줘.

## 1. 무엇을 언제 결정할까

| 주차 | 핵심 질문 | 작업 결과 | 다음 단계로 넘어가는 기준 |
|---|---|---|---|
| 1주 | 오류 문구가 실제 배경에서 읽히는가? | 전후 화면, 색상 조합표, 텍스트 토큰 | 적용한 일반 텍스트 조합이 모두 4.5:1 이상 |
| 2주 | 작은 화면에서 오류 두 개를 구분하고 수정할 수 있는가? | 비밀번호 변경 화면, 입력란 상태별 스토리 | 겹침·잘림이 없고 오류가 해당 입력에만 연결됨 |
| 3주 | 여러 줄 입력에도 같은 규칙이 필요한가? | 두 입력 유형 비교표, 공통화 결정 | 공통 규칙과 각 입력 유형의 고유 동작을 테스트로 구분 |
| 4주 | 어떤 버튼을 함께 관리할 수 있는가? | 최신 사용처 목록, 시안 대조표 | 이전 가능·보류·제외 수의 합이 조사 대상 수와 일치 |
| 5주 | 이전해도 화면과 동작이 유지되는가? | 첫 버튼 묶음 이전 또는 보류 근거 | 이전한 사용처의 렌더·동작 검증 및 저장소 분리 여부 기록 |
| 6주 | 어떤 간격과 곡률에 공통 이름을 붙일까? | 폼·버튼에 적용한 토큰과 사용 예 | 동일 값으로 치환한 곳의 의도하지 않은 시각 변화 0건 |
| 7주 | 누름과 취소에 어떤 피드백이 필요한가? | 버튼 모션 비교 데모와 동작 명세 | 키보드·터치·모션 감소 환경에서 동작 확인 |
| 8주 | 팀원이 문서만 보고 같은 품질을 만들 수 있는가? | 재사용 관찰 기록과 문서 개선 | 추가 CSS·질문·작업 시간과 원인을 기록 |
| 9주 | 무엇을 자동화할 가치가 있는가? | 검증 도구 한 가지 또는 보류 근거, 사례 보고서 | 같은 과제로 전후 비교하고 유지 비용까지 설명 |

**저장소 운영 원칙**　1~5주차 작업은 모두 기존 `Moadong/moadong`의 `frontend/`에서 진행한다. 이 기간에는 별도 저장소를 만들거나 패키지를 분리하지 않는다. 5주차 말에 모아동 조직 내 디자인 시스템 전용 저장소로 분리할지 결정한다.

1~3주를 첫 릴리스 단위로 본다. 버튼 조사와 이후 작업은 첫 릴리스의 결과에 따라 조정한다. 일정은 1인 주도와 디자이너·동료 리뷰를 가정한 추정치다.

### 브랜치와 병합 전략

`develop-fe`의 `cdbd9ba99`에서 통합 브랜치 `feature/design-system`을 만들었다. 작업 브랜치는 앞선 변경이 반영된 통합 브랜치에서 분기하고 같은 통합 브랜치로 PR을 올린다.

| 순서 | 작업 브랜치 | 상태 | 검토 범위 |
|---|---|---|---|
| 1 | `feat/semantic-color` | 병합 완료 | B안 13개 역할, 대비 테스트, Storybook 토큰 문서 |
| 2 | `feat/input-field` | 병합 완료 | 입력 상태와 접근성, 기존 사용처 호환성 |
| 3 | `feat/admin-password` | 병합 완료 | PC·모바일 비밀번호 수정 화면과 저장 동작 |
| 4 | `feat/text-area` | 3주차 제안 · 미생성 | 여러 줄 입력 비교와 검증, Field 추출 여부 결정 |
| 5 | `feat/button` | 4~5주차 | 사용처 분류, 버튼 이전과 전후 비교 |
| 6 | `feat/spacing-radius` | 6주차 | 간격과 곡률 |
| 7 | `feat/motion` | 7주차 | 누름·취소·모션 감소 |

- 작업별 이슈와 PR 양쪽에 `🥕 Design System` 라벨을 붙이고 PR 첫 줄에 `Close #이슈번호`를 쓴다. 시안과 전후 화면 또는 토큰 표, 검증 결과와 미확인 범위를 첨부한다. 자동 검사 상태와 실제 리뷰 댓글을 모두 확인한 뒤 병합한다.

- 통합 브랜치에 주기적으로 최신 `develop-fe`를 병합한다. 각 묶음을 올리기 전에 통합 상태에서 타입 검사, 관련 테스트, Storybook 빌드와 시각 검증을 다시 수행한다. 통합 브랜치 대상 PR에서 Chromatic이 실행되지 않으면 로컬 Storybook 확인 결과를 기록한다.
- **3주차 말**에 1~4번(여러 줄 입력 검증 결과 포함), **5주차 말**에 5번, **7주차 말**에 6~7번을 `feature/design-system`에서 `develop-fe`로 PR을 열어 병합한다. 미완성 변경이 섞이지 않도록 다음 묶음은 직전 묶음의 병합 후 통합한다.
- 병합 후 통합 브랜치를 유지하고 `develop-fe`의 병합 결과를 다시 동기화한다. 5주차 저장소 분리 결정에 따라 후속 경로와 일정을 재검토한다. 병합과 운영 배포는 별도로 기록한다.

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
| 오류와 글자 수 | InputField에서 동시 표시와 설명 연결을 확인했다. | 3주차 CustomTextArea 비교 |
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

### 3주차 · 여러 줄 입력으로 검증

**첫 산출물**　소개 정보 수정 화면의 PC·모바일 비교표. 원본 Figma 프레임 링크와 기준 커밋을 남기고, 시안에 없는 상태는 구현 관찰값과 구분한다.

| 확인할 경로 | 현재 코드에서 확인한 범위 | 다음 세션에서 볼 것 |
|---|---|---|
| PC · `ClubIntroEditTab.tsx` | [CustomTextArea](../frontend/src/components/common/CustomTextArea/CustomTextArea.tsx) 4곳, `filled`와 글자 수 표시 | 라벨 연결, 최대 길이, 자동 높이, 글자 수 위치 |
| 모바일·태블릿 · `ClubIntroEditTabMobile.tsx` | [ClearableTextArea](../frontend/src/pages/AdminPage/components/ClearableTextArea/ClearableTextArea.tsx) 4곳 | 포커스 시 지우기 버튼, 지운 뒤 포커스, 자동 높이와 키보드 |
| 그 외 `CustomTextArea` | `ApplicationEditTab.tsx`, `ShortText.tsx`, `LongText.tsx` 각 1곳 | 관리자 지원서 편집과 지원자 답변의 호환성 |

`CustomTextArea`의 직접 사용처는 총 7곳이다. 모바일의 `ClearableTextArea` 4곳은 별도다. PC의 네 항목은 ‘동아리를 소개할게요’, ‘이런 활동을 해요’, ‘이런 사람이 오면 좋아요’, ‘부원이 되면 이런 혜택이 있어요’다.

- [ ] 먼저 320·390·1280px에서 빈 값, 포커스, 여러 줄, 최대 길이 상태를 비교한다. 화면이 제공하지 않는 긴 오류와 글자 수 동시 표시는 Storybook에서 재현한다.
- [ ] `CustomTextArea.styles.ts`의 절대 위치·한 줄 오류 문구가 실제로 겹치는지 확인한다. 라벨과 입력 연결, 오류 표시와 해제, 글자 수 연결을 `InputField`와 비교한다.
- [ ] 비교 결과를 바탕으로 design 팀 Figma 파일에 여러 줄 입력 시안을 만들고 적용할 상태와 기존 동작을 정한다. 기존 `outlined`와 `filled` 사용처의 차이를 보존한다.
- [ ] 구현 단계에서 최신 통합 브랜치로부터 작업 브랜치를 만든다. `src/components/common/CustomTextArea/`의 `CustomTextArea.test.tsx`를 추가하고 스토리·구현·스타일을 수정한다. Semantic Color를 적용하고 한 줄에서 여러 줄로 늘 때 안내 문구도 함께 이동하는지 확인한다.
- [ ] 라벨·설명·글자 수 배치와 동작이 같을 때만 `src/components/common/Field/Field.tsx` 추출을 검토한다. 비밀번호 보기와 여러 줄 자동 높이 조절은 각 입력란에 둔다. 추출하거나 보류한 근거와 사용처별 전후 표를 남긴다.
- [ ] 두 테스트 묶음이 실제 실행되고 통과하는지 확인한다. 변경분의 이슈와 PR을 연결해 통합 브랜치에 병합한다.

```sh
npm test -- --runInBand --coverage=false InputField.test CustomTextArea.test
```

### 3주차 말 · 첫 통합 PR 전 확인

- [ ] 최신 `develop-fe`와의 차이를 점검하고 통합 브랜치를 동기화한다. 통합 상태에서 아래 명령을 다시 실행한다.
- [ ] Storybook에서 토큰·두 입력 유형을 확인하고 비밀번호 수정과 소개 정보 수정의 PC·모바일 전후를 대조한다. Chromatic이 생략되면 로컬 확인 결과와 미검증 환경을 PR에 기록한다.
- [ ] `feature/design-system` → `develop-fe` 첫 통합 PR을 연다. 병합 결과를 통합 브랜치에 동기화한 뒤 4주차 버튼 조사를 시작한다. 저장소 분리 여부는 5주차 말에 결정한다.

```sh
npm run typecheck
npm test -- --maxWorkers=3 --coverage=false
npm run build-storybook
```

## 4. 4~9주차 후속 작업

### 4~5주차 · 버튼 이전

- [ ] `npm run button:inventory` 실행 전후의 `scripts/button-migration/sites.json` 차이를 확인한다. 관리자 저장·확인 버튼부터 조사하되 다른 도메인에서도 같은 스타일이 있는지 찾는다.
- [ ] 기존 설계대로 서로 다른 도메인 2곳 이상에서 같은 스타일 조합이 확인될 때 공용 후보로 삼는다. 같은 도메인 안에서만 반복되면 해당 기능에 둔다.
- [ ] 화면 시안·현재 렌더·공용 버튼 스타일이 일치하는 곳만 이전한다. 시안 불일치는 별도 목록으로 남긴다. 후보가 없으면 첫 묶음의 조사 결과로 종료한다.
- [ ] `src/components/common/Button/Button.test.tsx`에 기본 type, 명시적 submit, disabled 클릭 차단을 고정한다. `Button.stories.tsx`에 긴 문구·포커스·비활성 상태를 기록한다.
- [ ] `Button.tsx`와 선정한 사용처를 한 묶음씩 변경한다. `npm run test:scripts`와 `npm test -- --runInBand --coverage=false Button.test`를 실행하고 실제 화면의 전후 차이를 대조한다.
- [ ] 이전 대상 수, 실제 이전 수, 제외 사유를 분리한다. 모양 변경과 단순 이전은 별도 PR로 관리한다.

### 5주차 말 · 저장소 분리 여부 결정

- [ ] 1~5주차의 토큰·InputField·Button 적용 결과를 바탕으로 아래 항목을 팀과 검토한다.

| 판단 기준 | 확인할 근거 |
|---|---|
| 재사용 수요 | 다른 프로젝트에서 실제로 사용할 항목과 도입 일정이 있는가? |
| 분리 가능성 | 공통 코드가 모아동 전용 API·라우팅·상태 관리에 얼마나 의존하는가? 최근 사용처 적용 과정에서 공통 속성이 얼마나 자주 바뀌었는가? |
| 독립 배포의 실익 | 서비스와 별도로 버전을 관리하면 해결되는 구체적인 문제가 있는가? |
| 운영 비용 | 패키지 배포·호환성·문서 관리 담당자와 기존 서비스의 업데이트 방법이 정해졌는가? |

- [ ] **기존 저장소 유지** 또는 **별도 저장소 분리** 중 하나를 선택하고 근거와 후속 작업을 기록한다. 실익이나 운영 여건이 불확실하면 기존 저장소를 유지하고 재검토할 조건을 남긴다.

**6주차 이후**　유지하면 아래 일정을 기존 저장소에서 이어간다. 분리하기로 하면 이전할 범위와 배포·복구 절차를 별도 계획으로 정하고 6~9주차 일정과 작업 경로를 조정한다. 이전이 끝날 때까지 기존 저장소를 기준으로 관리한다.

### 6주차 · 간격과 모서리

- [ ] 입력란·버튼에서 같은 역할로 반복되는 간격과 반경을 수집한다. 같은 숫자가 서로 다른 의미로 쓰이면 별도로 기록한다.
- [ ] 채택한 값만 `src/styles/theme/spacing.ts`와 `radius.ts`에 정의하고 theme/index.ts 및 DesignTokens.mdx에 반영한다.
- [ ] 기존 값과 계산된 스타일이 같은지 전후 캡처로 확인한다. 값 자체의 조정은 별도 디자인 검토로 분리한다.

### 7주차 · 누름 피드백

- [ ] `src/styles/theme/transitions.ts`와 Button.tsx의 기존 전환을 비교한다. 기존 animated 버튼과 모션을 줄인 버전을 같은 스토리에 배치한다.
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
| 버튼 이전 | 이전 완료 수 / 시안 대조 후 확정한 적격 수 | 적격 0건이면 해당 없음 |
| 팀 재사용 | 추가 스타일 수, 질문 수, 작업 시간 | 참여자 수와 과제 난이도 병기 |

**포트폴리오에 남길 자료**　첫 화면과 문제 증거 → 직접 그린 두 시안 → 선택 기준과 포기한 대안 → Figma와 코드의 대응 관계 → 모바일 동작 영상 → 측정 결과와 한계. 개인 기여와 팀 결정을 구분하고 실제 배포 여부를 표기한다.

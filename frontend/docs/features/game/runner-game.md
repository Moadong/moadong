# 모아동 런너

Chrome Dino 타입의 무한 달리기 미니게임. `/runner` 경로에서 서빙된다.

## 파일 구조

```
src/pages/RunnerGamePage/
├── RunnerGamePage.tsx           # 페이지 컴포넌트 (JSX + React 상태 연결)
├── RunnerGamePage.styles.ts     # 페이지 레이아웃 styled-components
├── runnerCanvas.ts              # 게임 상수·타입·draw* 순수 함수·충돌 감지
├── utils/
│   └── runnerAssets.ts          # Vite 이미지 로딩을 분리해 Jest에서 로더만 대체
├── runnerAudio.ts               # Web Audio API 효과음 순수 함수
├── components/
│   ├── RunnerLeaderboard/       # 이번 주 랭킹 목록 (카운트다운 포함)
│   └── RunnerChampions/         # 지난주 챔피언 포디엄
└── hooks/
    ├── useRunnerRankings.ts     # 이번 주 랭킹과 지난주 챔피언 조회
    └── useRunnerGame.ts         # 게임 루프, 점프/저장 핸들러, 로컬스토리지 상태
```

메인 배너와 게임 화면은 `src/hooks/useRunnerDayRollover.ts`에서 한국 시간 자정과 화면 복귀 시 날짜를 확인한다. `src/hooks/useRunnerRankingRefresh.ts`는 `src/utils/subscribeRunnerResume.ts`로 복귀 이벤트를 구독하고 중복 조회를 막는다.

## 핵심 구조

- **게임 루프**: `requestAnimationFrame` 기반. `useRunnerGame.ts`의 `useEffect` 안에서 단일 `tick` 함수가 물리 계산·충돌 감지·렌더링을 담당한다.
- **상태 분리**: mutable 게임 상태(`stateRef`)는 `useRef`로 관리해 렌더링을 유발하지 않고, UI에 필요한 값(`bestScore` 등)은 `useState`로 노출한다.
- **순수 함수**: 모든 `draw*` 함수와 `checkCollision`은 `runnerCanvas.ts`에 분리되어 외부에서 canvas context를 넘겨 호출한다.

## 주요 게임 상수 (`runnerCanvas.ts`)

| 상수 | 값 | 의미 |
| --- | --- | --- |
| `W` / `H` | 800 / 458 | 캔버스 내부 해상도(px). CSS `width: 100%`로 늘어남 |
| `GROUND_Y` | 330 | 지면 Y 좌표 (H - 128) |
| `CHAR_X` | 85 | 캐릭터 고정 X 위치 |
| `CHAR_W` / `CHAR_H` | 100 / 150 | 캐릭터 드로잉 크기 |
| `CAT_H` / `CARD_H` | ≈72 / ≈97 | 장애물 높이 — 가로 늘어남(1180/800) 보정으로 계산 |
| `GRAVITY` | 0.7 | 중력 가속도 (px/frame²) |
| `JUMP_V` | -15 | 점프 초속도 (음수 = 위) |
| `INITIAL_SPEED` | 10 | 초기 스크롤 속도 (px/frame) |
| `OBS_SPAWN_MIN_PX` / `MAX_PX` | 350 / 950 | 장애물 간격 범위(px). 프레임 수로 환산해 속도와 무관하게 체감 유지 |
| `SCORE_INTERVAL` | 10 | N 프레임마다 점수 1 증가 |
| `MILESTONE_FLASH_TICKS` | 50 | 100점 단위 달성 시 플래시 지속 프레임 |

## 캔버스 색상

`runnerCanvas.ts`는 `@/styles/theme/colors`를 직접 import해 테마 토큰을 사용한다. 하늘 그라데이션만 테마에 없는 게임 전용 값이다.

| 색상 역할 | 사용 토큰 | 적용 위치 |
| --- | --- | --- |
| HI(최고 점수) 텍스트 | `colors.gray[600]` | `drawHUD` |
| 현재 점수 텍스트 | `colors.gray[800]` | `drawHUD` |
| 마일스톤 플래시 · 100m! 텍스트 | `colors.primary[900]` | `drawHUD`, `drawMilestoneText` |
| 오버레이 배경 | `${colors.base.black}85` (52% 불투명도) | `drawOverlay` |
| 오버레이 메인 텍스트 | `colors.base.white` | `drawOverlay` |
| 오버레이 서브 텍스트 | `${colors.base.white}BF` (75% 불투명도) | `drawOverlay` |
| 하늘 그라데이션 (왼쪽) | `#FAFEFF` (게임 전용 — 테마 없음) | `drawBackground` |
| 하늘 그라데이션 (오른쪽) | `#A5E8F3` (게임 전용 — 테마 없음) | `drawBackground` |

## 가로 늘어남 보정

캔버스 내부는 800×458이지만 CSS로 1180px까지 늘어난다(비율 ×1.475).
장애물 이미지의 세로 높이는 이 비율을 역으로 반영해 계산하므로 화면에서 원본 비율로 보인다.
`CAT_H = round(CAT_W × (1180/800) × (97/150))`, `CARD_H` 도 동일 방식.

## Mixpanel 트래킹

| 위치 | 이벤트 | 속성 | 설명 |
| --- | --- | --- | --- |
| `RunnerGamePage.tsx` | `PAGE_VIEW.RUNNER_GAME_PAGE` (`runner_game`) | - | 페이지 진입·체류시간 (`useTrackPageView`) |
| `useRunnerGame.ts` | `USER_EVENT.RUNNER_GAME_STARTED` | `refresh_rate` | idle/gameover에서 첫 점프로 게임 시작. `refresh_rate`는 최근 rAF 프레임 간격 중앙값으로 추정한 화면 주사율(Hz), 프레임이 10개 미만이면 `null`. 기기 사양이 아니라 rAF가 실제로 돈 빈도라 저전력 모드·웹뷰 스로틀링이면 낮게 찍히고, 반올림으로 59·61, 119·121이 섞이므로 60/90/120/144 구간으로 묶어 본다 |
| `useRunnerGame.ts` | `USER_EVENT.RUNNER_GAME_OVER` | `score` | 장애물 충돌로 게임 종료 |
| `RunnerGamePage.tsx` | `USER_EVENT.RUNNER_SCORE_SAVED` | `score`, `nickname` | 점수 저장 API 성공 |

관련 상수: `src/constants/eventName.ts` — `PAGE_VIEW.RUNNER_GAME_PAGE`, `USER_EVENT.RUNNER_GAME_STARTED`, `USER_EVENT.RUNNER_GAME_OVER`, `USER_EVENT.RUNNER_SCORE_SAVED`

## 주간 랭킹과 일간 세션

- 이번 주 랭킹은 한국 시간 월요일 00시에 바뀐다. 지난주 챔피언은 최대 3명을 표시하고 기록이 없으면 숨긴다.
- 개인 최고점과 제출 이력은 매일 한국 자정에 초기화한다. 열린 화면에서는 닉네임을 이어 쓰며 진행 중이거나 일시정지한 판은 그대로 둔다. 일요일에 시작해 월요일에 끝난 판은 새 세션의 점수와 비교한다.
- 닉네임을 정하지 않은 신기록의 등록 기한은 토큰 발급 후 1시간과 한국 자정 중 이른 시각이다. 토큰 시각을 알 수 없으면 자정을 안내한다.
- 메인 배너는 이번 주 랭킹만 조회하고 게임 화면은 지난주 챔피언도 조회한다. 배너에서는 게임 세션을 갱신하지 않는다.
- 월요일 자정이 지나면 새 주차 키로 조회한다. 같은 주에는 첫 조회와 복귀 조회 후 500ms 미만의 후속 이벤트를 무시하고 진행 중인 요청을 재사용한다.

## API

`src/apis/runner.ts`에서 다음 경로를 사용한다. 주간 경로를 지원하는 백엔드를 먼저 배포한다. 기존 일간 조회 경로는 구버전 클라이언트용으로 유지한다.

- `GET /api/runner/leaderboard/this-week` — 이번 주 랭킹
- `GET /api/runner/leaderboard/last-week` — 지난주 챔피언
- `POST /api/runner/runs` — 게임 시작 토큰 발급
- `POST /api/runner/scores` — 점수 저장 (`{ nickname, score, sessionId, runToken? }`)
- `PATCH /api/runner/scores/nickname` — 닉네임 변경 (`{ oldNickname, newNickname, sessionId }`)

## 고정 타임스텝과 런 토큰

- 시뮬레이션은 주사율과 무관하게 60스텝/초 고정이다(`consumeFixedSteps`, `STEP_MS`). 렌더링만 rAF마다 한다. 점수는 `SCORE_INTERVAL`(10)스텝마다 1점, 즉 6점/초.
- 점수 위조 방지: 게임 시작 시 `POST /api/runner/runs`로 서버 서명 `runToken`을 받고, 최고 점수 제출(`POST /api/runner/scores`) 때 `runToken`을 함께 보낸다. 토큰을 못 받은 판은 토큰 없이 보낸다. BE는 토큰이 무효이거나 발급 후 1시간이 지났으면 `990-3`, 점수가 `floor(경과초 × 6 × 1.1) + 30`을 넘으면 `990-4`(둘 다 400)로 거절한다. 토큰이 없는 제출은 BE 1단계에서는 저장되고, 토큰을 필수로 바꾸는 2단계부터 `990-3`이다. 거절(`990-3`·`990-4`)되면 토스트로 이유를 알리고 `Runner Score Rejected`(`error_code`)를 남긴다.
- 자세한 동작은 `src/pages/RunnerGamePage/CLAUDE.md` 참고.

## 로컬스토리지 키

| 키 | 용도 |
| --- | --- |
| `bestScore` | 최고 점수 (예전 키 `runner_best_score`는 읽은 뒤 옮기고 지운다) |
| `runner_nickname` | 랭킹 등록 닉네임 |
| `bestScoreRunToken` | 최고 점수를 낸 판의 런 토큰 (제출 시 함께 보낸다) |
| `runner_saved_score` | 현재 세션에서 저장에 성공한 최고 점수 |
| `sessionId` | 세션 식별자 |
| `sessionExpiresAt` | 다음 한국 자정의 타임스탬프(ms) |

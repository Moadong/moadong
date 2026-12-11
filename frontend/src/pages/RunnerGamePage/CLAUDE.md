# RunnerGamePage

모아동 런너 — 무한 달리기 게임 페이지.

> 기능 전반 문서: [`docs/features/game/runner-game.md`](../../../../docs/features/game/runner-game.md)

## 파일 구조

```
RunnerGamePage/
├── RunnerGamePage.tsx           # 페이지 컴포넌트. JSX + React 상태 연결만 담당
├── RunnerGamePage.styles.ts     # 페이지 레이아웃 styled-components
├── runnerCanvas.ts              # 게임 상수·타입·draw* 순수 함수·충돌 감지
├── runnerAudio.ts               # Web Audio API 효과음 순수 함수
├── components/
│   ├── RunnerLeaderboard/       # 오늘의 랭킹 목록 (카운트다운 포함)
│   └── RunnerChampions/         # 어제의 챔피언 포디엄
└── hooks/
    └── useRunnerGame.ts         # 게임 루프, 점프/저장 핸들러, 로컬스토리지 상태
```

## 주요 게임 상수 (`runnerCanvas.ts`)

| 상수                          | 값        | 의미                                                               |
| ----------------------------- | --------- | ------------------------------------------------------------------ |
| `W` / `H`                     | 800 / 458 | 캔버스 내부 해상도(px). CSS `width: 100%`로 늘어남                 |
| `GROUND_Y`                    | 330       | 지면 Y 좌표 (H - 128)                                              |
| `CHAR_X`                      | 85        | 캐릭터 고정 X 위치                                                 |
| `CHAR_W` / `CHAR_H`           | 100 / 150 | 캐릭터 드로잉 크기                                                 |
| `CAT_H` / `CARD_H`            | ≈72 / ≈97 | 장애물 높이 — 가로 늘어남(1180/800) 보정으로 계산                  |
| `GRAVITY`                     | 1.1       | 중력 가속도 (px/frame²)                                            |
| `JUMP_V`                      | -16       | 점프 초속도 (음수 = 위)                                            |
| `INITIAL_SPEED`               | 6         | 초기 스크롤 속도 (px/frame)                                        |
| `OBS_SPAWN_MIN_PX` / `MAX_PX` | 350 / 950 | 장애물 간격 범위(px). 프레임 수로 환산해 속도와 무관하게 체감 유지 |
| `SCORE_INTERVAL`              | 10        | N 프레임마다 점수 1 증가                                           |
| `MILESTONE_FLASH_TICKS`       | 50        | 100점 단위 달성 시 플래시 지속 프레임                              |

## 가로 늘어남 보정

캔버스 내부는 800×458이지만 CSS로 1180px까지 늘어난다(비율 ×1.475).  
장애물 이미지의 세로 높이는 이 비율을 역으로 반영해 계산하므로 화면에서 원본 비율로 보인다.  
`CAT_H = round(CAT_W × (1180/800) × (97/150))`, `CARD_H` 도 동일 방식.

## HUD 동작

- `bestScore === 0`이면 `HI` 표시 자체를 그리지 않는다. 첫 판 게임오버 후부터 표시.
- 게임 중 현재 점수가 이전 최고 기록을 넘으면(`isNewBest`) 점수 텍스트가 `colors.secondary[5].main`(주황) + 글로우 효과로 바뀐다. 게임오버 순간 `bestScoreRef`가 갱신되어 효과가 사라진다.
- 100점 단위 마일스톤 달성 시 `colors.primary[900]`으로 깜빡인다.
- 밤 모드에서는 점수·HI 텍스트 색상이 야간 색상(`HUD_SCORE_NIGHT`, `HUD_HI_NIGHT`)으로 lerp된다.

## 낮/밤 사이클 (`runnerCanvas.ts`)

- `SUNSET_SCORE = 100` 미만: 항상 낮(nf = 0)
- 이후 삼각파 반복: 낮→밤 `CYCLE_HALF = 300`점, 밤→낮 300점, 계속 반복
- `getNightFactor(score)` → 0(낮)~1(완전한 밤) 사이 값 반환
- 배경: 원본 수평 그라데이션 위에 수직 오버레이를 `globalAlpha = nf`로 블렌딩
- 별·픽셀아트 달: `nf`에 비례해 나타남/사라짐

## 세션 관리 (`useRunnerGame.ts`)

- 세션은 KST 자정(00:00:00)에 만료된다. 만료 시 닉네임·sessionId·bestScore·sessionExpiresAt 모두 초기화.
- **초기화 순서 중요**: `nickname` state → `sessionId` ref → `bestScore` ref 순으로 초기화해야 한다. `getStoredNickname()`이 만료된 세션을 `clearSession()`으로 지운 뒤 `getOrCreateSessionId()`가 새 UUID를 발급하기 때문이다.
- 닉네임 없이도 bestScore는 localStorage에 계속 누적된다. 닉네임을 설정하는 순간 현재 bestScore가 BE에 제출된다.
- 닉네임 변경 시 PATCH가 404를 반환하면(기록 없음) 로컬만 변경하고 에러를 표시하지 않는다. 다음 게임 종료 시 새 닉네임으로 등록된다.

## 로컬스토리지 키

| 키                 | 용도                                                      |
| ------------------ | --------------------------------------------------------- |
| `bestScore`        | 개인 최고 점수. 세션 만료 시 삭제                         |
| `runner_nickname`  | 랭킹 등록 닉네임. 세션 만료 시 삭제                       |
| `sessionId`        | BE 닉네임 소유권 증명용 UUID. 세션 만료 시 삭제 후 재발급 |
| `sessionExpiresAt` | 세션 만료 UTC 타임스탬프(ms). 다음 KST 자정 기준          |

## BE 에러 코드

| 코드    | 상태 | 의미                                                                      |
| ------- | ---- | ------------------------------------------------------------------------- |
| `990-1` | 409  | 이미 사용 중인 닉네임 (닉네임 설정·변경 시)                               |
| `990-2` | 404  | sessionId가 일치하는 기록 없음 (닉네임 변경 시) — FE에서 로컬만 변경 처리 |

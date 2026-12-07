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

## 가로 늘어남 보정

캔버스 내부는 800×458이지만 CSS로 1180px까지 늘어난다(비율 ×1.475).  
장애물 이미지의 세로 높이는 이 비율을 역으로 반영해 계산하므로 화면에서 원본 비율로 보인다.  
`CAT_H = round(CAT_W × (1180/800) × (97/150))`, `CARD_H` 도 동일 방식.

## 목업 → 실제 API 교체 방법

`src/apis/runner.ts`에 실제 API 호출 코드가 주석으로 남아 있다.

1. `getRunnerLeaderboard` — `return MOCK_LEADERBOARD;` 제거 후 주석 해제
2. `getRunnerYesterdayChampions` — `return MOCK_YESTERDAY_CHAMPIONS;` 제거 후 주석 해제
3. 목 데이터 상수(`MOCK_*`)와 `TODO` 주석 함께 제거

## 로컬스토리지 키

| 키 | 용도 |
| --- | --- |
| `runner_best_score` | 최고 점수 (클라이언트 전용) |
| `runner_nickname` | 랭킹 등록 닉네임 |

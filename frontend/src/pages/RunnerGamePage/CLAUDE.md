# RunnerGamePage

모아동 런너 — 무한 달리기 게임 페이지.

> 기능 전반 문서: [`docs/features/game/runner-game.md`](../../../docs/features/game/runner-game.md)

## 파일 구조

```
RunnerGamePage/
├── RunnerGamePage.tsx           # 페이지 컴포넌트. JSX + React 상태 연결만 담당
├── RunnerGamePage.styles.ts     # 페이지 레이아웃 styled-components
├── runnerCanvas.ts              # 게임 상수·타입·draw* 순수 함수·충돌 감지
├── utils/
│   └── runnerAssets.ts          # Vite 이미지 로딩을 분리해 Jest에서 로더만 대체
├── runnerAudio.ts               # Web Audio API 효과음 순수 함수
├── runnerSession.ts             # 로컬스토리지 세션 키·KST 자정 만료 (runnerSession.test.ts)
├── components/
│   ├── RunnerLeaderboard/       # 이번 주 랭킹 목록 (주간 리셋 카운트다운 포함)
│   └── RunnerChampions/         # 지난 주 챔피언 포디엄
└── hooks/
    ├── useRunnerRankings.ts     # 이번 주 랭킹과 지난주 챔피언 조회
    └── useRunnerGame.ts         # 게임 루프, 점프/저장 핸들러, 로컬스토리지 상태
```

메인 배너와 게임 화면은 `src/hooks/useRunnerDayRollover.ts`에서 한국 시간 자정과 화면 복귀 시 날짜를 확인한다. `src/hooks/useRunnerRankingRefresh.ts`는 `src/utils/subscribeRunnerResume.ts`로 복귀 이벤트를 구독하고 중복 조회를 막는다.

## 주요 게임 상수 (`runnerCanvas.ts`)

| 상수                          | 값        | 의미                                                               |
| ----------------------------- | --------- | ------------------------------------------------------------------ |
| `W` / `H`                     | 800 / 458 | 캔버스 내부 해상도(px). CSS `width: 100%`로 늘어남                 |
| `GROUND_Y`                    | 368       | 지면 Y 좌표 (H - 90)                                              |
| `CHAR_X`                      | 85        | 캐릭터 고정 X 위치                                                 |
| `CHAR_W` / `CHAR_H`           | 100 / 150 | 캐릭터 드로잉 크기                                                 |
| `CAT_W` / `CAT_H`             | 55 / 36   | 고양이 장애물 내부 크기                                            |
| `CARD_W` / `CARD_H`           | 50 / 47   | 카드 장애물 내부 크기                                              |
| `CAT_NATURAL_RATIO`           | 97/150    | 고양이 이미지 자연 비율 (naturalHeight/naturalWidth)               |
| `CARD_NATURAL_RATIO`          | 132/141   | 카드 이미지 자연 비율 (naturalHeight/naturalWidth)                 |
| `MOBILE_OBS_SCALE`            | 1.4       | 모바일(`cssStretchX < 1.2`)에서 장애물 drawH 고정 스케일          |
| `COLLISION_MARGIN`            | 0.2       | 충돌·아이템 수집 히트박스 margin (20%)                            |
| `GRAVITY`                     | 1.1       | 중력 가속도 (px/step²)                                             |
| `JUMP_V`                      | -16       | 점프 초속도 (음수 = 위)                                            |
| `INITIAL_SPEED`               | 6         | 초기 스크롤 속도 (px/step)                                        |
| `MAX_SPEED`                   | 15        | 최대 스크롤 속도. 점수 900에서 도달                                |
| `OBS_SPAWN_MIN_PX` / `MAX_PX` | 350 / 950 | 장애물 간격 범위(px). 프레임 수로 환산해 속도와 무관하게 체감 유지 |
| `STEP_MS`                     | 1000/60   | 시뮬레이션 1스텝 길이(ms). 60스텝/초 고정                                         |
| `MAX_FRAME_DELTA_MS`          | 100       | 한 프레임에서 인정하는 최대 경과 시간(ms)                          |
| `STEP_TOLERANCE_MS`           | 2         | 스텝 경계 허용 오차(ms). 60Hz 타임스탬프 흔들림 흡수               |
| `SCORE_INTERVAL`              | 10        | N 스텝마다 점수 1 증가 (60스텝/초 → 6점/초)                        |
| `MILESTONE_FLASH_TICKS`       | 90        | 100점 단위 달성 시 플래시 지속 프레임 (속도 변화 텍스트도 동일)   |
| `ITEM_SCORE_START`            | 800       | 속도 감소 아이템 출몰 시작 점수                                    |
| `ITEM_W` / `ITEM_H`           | 44 / 44   | 아이템 드로잉 크기(px)                                             |
| `ITEM_Y`                      | `GROUND_Y - CHAR_H - 60` | 아이템 Y 좌표 — 점프해야 닿는 공중 높이          |
| `ITEM_SPAWN_BUFFER_FRAMES`    | 80        | 아이템 스폰 후 장애물 금지 프레임 수                               |

## 고정 타임스텝 게임 루프 (`useRunnerGame.ts`, `consumeFixedSteps`)

- 렌더링은 매 rAF마다 하지만 시뮬레이션(물리·스폰·점수)은 `STEP_MS`(1000/60ms)의 정수 배 스텝으로만 진행한다. 주사율(120/144/240Hz)과 무관하게 게임 속도·점수 증가가 실시간 기준 60스텝/초로 같다. 상수의 `frame`은 모두 `step`을 뜻한다.
- `consumeFixedSteps(accumulatorMs, deltaMs)`가 `{ steps, accumulatorMs }`를 돌려준다. `deltaMs`는 `[0, MAX_FRAME_DELTA_MS]`로 제한해 탭 복귀 시 몰아치지 않는다.
- 스텝 경계는 `STEP_TOLERANCE_MS`만큼 앞당겨 판정한다. 허용 오차가 없으면 60Hz에서 누적값이 경계에 붙어, rAF 타임스탬프가 0.05ms만 흔들려도 프레임 약 25%가 0스텝·2스텝으로 갈라진다(화면 끊김). 이월값은 `[-허용 오차, STEP_MS - 허용 오차)`에 머물러 장기 스텝 수는 실시간과 같다.
- `running`일 때만 누적하고, 그 외 상태에서는 누적값을 0으로 되돌린다(재개·재시작 시 몰아치기 방지). 한 프레임 안에서도 `running`을 벗어나면(게임오버) 남은 스텝을 돌리지 않는다.
- BE가 점수 상한을 `6점/초`(= 60스텝/초 ÷ `SCORE_INTERVAL`)로 검증하므로, 이 루프 속도를 바꾸면 BE 상한도 함께 바꿔야 한다.
- 루프는 최근 프레임 간격 `REFRESH_RATE_SAMPLE_SIZE`(60)개를 `recordFrameDelta`로 `frameDeltasRef`에 모으고, 게임을 시작할 때 `estimateRefreshRate`(중앙값)로 추정한 주사율을 `Runner Game Started`의 `refresh_rate`로 보낸다. 고정 타임스텝 전에는 고주사율 화면에서 게임이 더 빨랐으므로, 느려졌다고 느낄 사용자가 얼마나 되는지 보려는 것이다.

## 속도 공식

```
speed = min(INITIAL_SPEED + floor(score / 100), MAX_SPEED)
```

점수 100마다 1씩 증가, 점수 900(=INITIAL_SPEED + 9 = 15)에서 MAX_SPEED에 도달한다.  
아이템 수집 시 `speed = max(speed - 2, INITIAL_SPEED)`로 2 감소.

## 가로 늘어남 보정

캔버스 내부는 800×458이지만 CSS로 1180px까지 늘어난다(비율 ×1.475).  
장애물·아이템의 `drawH`는 **스폰 시 한 번** 계산해 `Obstacle.drawH`에 저장한다(매 프레임 재계산 없음 — 모바일 떨림 방지).

```
drawH = round(obs.w × getObsDrawScale(cssStretchX) × naturalRatio)
```

- 데스크탑(`cssStretchX ≥ 1.2`): `getObsDrawScale = cssStretchX` → 화면에서 원본 비율로 보임
- 모바일(`cssStretchX < 1.2`): `getObsDrawScale = MOBILE_OBS_SCALE(1.4)` (고정 스케일)

## 속도 감소 아이템 (`item_card_A.webp`)

- **출몰 조건**: 점수 ≥ `ITEM_SCORE_START`(800)이고 100점 단위 마일스톤마다 1개
- **위치**: 화면 오른쪽 끝에서 등장, Y = `GROUND_Y - CHAR_H - 60` (지면 위 공중 — 점프해야 닿는 높이)
- **이동**: 장애물과 동일한 속도로 왼쪽으로 이동
- **수집 판정**: `checkItemCollect` — 20% margin hitbox
- **효과**: `state.speed = max(state.speed - 2, INITIAL_SPEED)` (2 감소)
- **스폰 방식**: 마일스톤 도달 시 `GameState.pendingItem = true`로 플래그 설정 → 다음 자연스러운 장애물 간격에 스폰됨 (장애물 돌발 소멸 없음)
- **스폰 후 버퍼**: `ITEM_SPAWN_BUFFER_FRAMES(80)` 프레임 동안 장애물 스폰 금지 (안전하게 점프해서 수집 가능)
- **중복 방지**: `GameState.lastItemMilestone`으로 같은 마일스톤에 두 번 스폰되지 않도록 관리

## 그리기 순서 (`useRunnerGame.ts` tick)

```
clearRect
drawBackground      ← 하늘·별·달·구름·배경 타일
drawItem            ← 속도 감소 아이템 (배경 위, 캐릭터 아래)
drawObstacle        ← 장애물
drawCharacter       ← 캐릭터
drawNightTint       ← 어두운 오버레이 (캔버스 전체, nightFactor * 0.5 alpha)
drawOverlay         ← idle/gameover/paused 반투명 패널 (running이면 생략)
drawHUD             ← 점수·HI 텍스트
drawMilestoneText   ← 100점 단위 달성 텍스트 (running일 때만)
drawSpeedText       ← 속도 변화 텍스트 "SPEED UP +N" / "SPEED DOWN -N" (speedFlashTick > 0일 때)
```

`drawNightTint`가 배경뿐 아니라 캐릭터·장애물·아이템도 함께 어둡게 처리한다.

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
- `drawNightTint`: 캔버스 전체에 `#050B1F` 색상을 `nf * 0.5` alpha로 덮어 캐릭터·장애물까지 어둡게

## 일시정지 (`useRunnerGame.ts`)

- `GameStatus`는 `'idle' | 'running' | 'gameover' | 'paused'` 4가지.
- **일시정지 트리거**: `visibilitychange`(탭 전환) + `window blur`(분할 화면에서 다른 창 클릭)
- **재개**: 아무 키 입력 또는 캔버스 클릭/터치 (`handleJump`에서 `paused → running`)
- **overlay**: `drawOverlay`의 `'paused'` 케이스 — "PAUSED / PRESS ANY KEY / CLICK TO RESUME"

## 키보드 스크롤 차단

- 게임 `running`/`paused` 중 Space·ArrowUp/Down/Left/Right·PageUp/Down 키는 `e.preventDefault()`로 페이지 스크롤 차단

## 속도 변화 오버레이 (`GameState.speedFlashTick / speedFlashDelta`)

- `speedFlashTick`: 남은 표시 프레임 수. `MILESTONE_FLASH_TICKS`와 동일한 90 프레임
- `speedFlashDelta`: 양수면 속도 증가(SPEED UP), 음수면 속도 감소(SPEED DOWN)
- 아이템 수집 또는 100점 마일스톤 속도 증가 시 세팅됨

## 세션 관리 (`runnerSession.ts`)

- `loadAndRenewRunnerSession()`은 닉네임을 읽으며 만료된 세션을 정리한 뒤 세션 ID와 최고점, 토큰, 저장 점수를 읽는다. 다음 KST 자정을 만료 시각으로 기록한다. 만료된 상태로 새로 진입하면 닉네임도 초기화된다.
- 열린 화면에서 `syncDay()`는 자정 타이머, 화면 복귀, 게임 종료, 닉네임 확인 시 날짜를 검사한다. 날짜가 바뀌면 `loadAndRenewRunnerSession(true)`로 닉네임을 이어 쓰고 새 세션을 읽는다. 다른 탭이 이미 만든 오늘의 세션과 기록은 유지한다.
- 진행 중이거나 일시정지한 판의 상태와 토큰은 유지한다. 종료 시점의 일간 최고점과 비교하고 `submittedScoreRef`도 세션 ID가 바뀌면 해당 세션의 저장 점수로 교체한다.
- 닉네임 없이 신기록을 내면 토큰 만료 시각과 다음 KST 자정 중 먼저 오는 시각을 안내한다. 토큰 시각을 읽을 수 없으면 자정을 표시한다. 화면을 계속 열어 둔 동안 토큰 만료만으로 기록을 지우지는 않는다.
- 로드 시 `expireUnsavedBestScore()`는 토큰이 만료된 미저장 최고점을 저장된 점수로 되돌린다. 저장 점수가 없으면 기록을 지우고, 토큰 없는 기록은 유지한다.
- 닉네임 변경 PATCH가 404(기록 없음)를 반환하면 오류 안내 없이 새 닉네임을 로컬에 반영한다. 닉네임 중복으로 제출하지 못한 최고점이 있으면 새 닉네임으로 즉시 재제출한다.

## 랭킹 갱신과 지연 요청

- `runnerWeekStart`로 구한 이번 주 월요일 KST 00시를 두 목록의 캐시 키에 넣는다. 주가 바뀌면 새 키로 조회하므로 이전 키의 늦은 응답이 현재 화면을 바꾸지 않는다.
- `useRunnerRankings`는 보이는 화면에서 visibilitychange, focus, 뒤로 가기 캐시 복원(pageshow의 persisted)을 처리한다. 게임 훅에서 호출하는 `useRunnerDayRollover`는 랭킹 표시와 독립적으로 복귀할 때마다 날짜를 확인한다. 같은 주의 복귀 조회는 500ms 안에 병합하며 주 변경 직후의 후속 이벤트도 병합한다.
- 시작 토큰은 오프라인에서 대기시키지 않는다. 점수와 닉네임은 요청 당시의 일자와 세션 ID를 보관하고 실제 전송 직전에 다시 비교한다. 같은 세션이면 재연결 시 전송하며 다른 세션이면 중단한다. 일자는 API 본문에 넣지 않는다.
- 이미 전송된 요청은 이전 세션의 성공·거절이 새 개인 기록과 닉네임을 변경하지 않도록 검사한다. 같은 주의 성공은 이번 주 목록을 갱신한다. 주가 바뀐 뒤 성공하면 진행 중인 랭킹 조회를 취소하고 지난주 챔피언까지 다시 조회한다.
- `RunnerGamePage.test.tsx`는 가상 시계와 모의 API로 자정 전후, 오프라인 재연결, 연속 복귀, 응답 순서 역전을 재현한다.

## 런 토큰과 점수 제출

- `startGame()`이 `POST /api/runner/runs`로 그 판의 `runToken`을 받아 ref에 둔다(응답이 늦어 더 새 판이 시작됐다면 무시). 발급이 실패하거나 응답이 게임오버보다 늦어도 게임은 진행되고, 그 판이 신기록이면 토큰 없이 제출된다(늦게 온 토큰은 쓰지 않는다). 2단계부터 이 기록은 990-3으로 거절된다. 첫 장애물이 200스텝(약 3.3초) 뒤에 나와 첫 충돌까지 3초가 넘으므로, 응답이 그보다 늦을 때만 생긴다. 토큰을 미리 받아 두는 방식은 후속으로 남겼다.
- 신기록으로 끝난 판의 토큰을 `bestScoreRunToken`으로 기억하고 localStorage에도 저장한다(토큰 없는 판이 신기록이면 기존 토큰도 지운다).
- `RunnerGamePage`의 제출 effect는 `{ nickname, score, sessionId, runToken }`을 보내고, 토큰이 없으면 `runToken`을 뺀다. BE 1단계(토큰 선택)에서는 토큰 없는 제출도 저장되고, 2단계(토큰 필수)부터는 `990-3`으로 거절된다. 그래서 FE가 BE보다 먼저 배포돼 `/runs`가 404여도 점수 제출은 멈추지 않는다.
- 제출이 `990-3`·`990-4`로 거절되면 공용 `Toast`로 이유를 알리고 `Runner Score Rejected`(`error_code`, `score`)를 남긴다. 코드 판별은 `getRunnerScoreRejectionCode`(`useRunnerLeaderboard.ts`). 같은 토큰은 다시 보내도 거절되므로 재시도하지 않고, 거절된 최고점과 토큰을 버린다(`discardBestScore`, HI도 사라진다). localStorage는 탭끼리 공유하므로 저장소에 남은 점수가 거절된 점수와 같을 때만 지운다(`removeStoredBestScore`). 그사이 다른 탭이 더 높은 기록을 써 뒀으면 그 기록과 토큰을 남긴다. 남겨 두면 그보다 낮은 다음 판들이 신기록이 아니어서 제출되지 않아 "다시 플레이해 주세요" 안내가 거짓이 된다. 응답을 기다리는 사이 더 높은 기록이 났으면 버리지 않고 `false`를 돌려주며, 그때는 `submittedScoreRef`도 되돌리지 않는다(되돌리면 닉네임을 바꿀 때 이미 저장된 더 높은 기록을 다시 보낸다). 네트워크 오류와 `@Max` 초과 400은 별도 안내나 즉시 재시도 없이 처리한다.
- 점수 제출 시 현재 세션에서 HTTP 409와 `990-1`을 함께 받으면 최고점과 런 토큰을 보존한다. 닉네임 카드로 스크롤해 중복을 알리고, 같은 닉네임으로는 재제출하지 않는다. 같은 세션에서 다른 닉네임이 확정되면 보관한 최고점을 한 번 재제출한다. 런 토큰이 있으면 기존 토큰을 그대로 보낸다. 응답이 늦어 이미 닉네임을 바꿨다면 변경한 이름으로 재제출한다. 세션이 바뀌면 이전 충돌 상태를 지우고 이전 세션의 응답은 무시한다.
- 저장에 성공한 점수는 `usePostRunnerScore`의 `onSaved`(훅 옵션)로 `runner_saved_score`에 남기고, 마운트와 세션 전환 때 `submittedScoreRef`에 세션 ID와 저장 점수를 함께 넣는다. 예전에는 새로고침마다 같은 최고점을 다시 보냈는데(BE `$max`라 무해), 토큰 수명이 1시간이 되면서 이미 랭킹에 있는 기록이 990-3으로 거절되고 버려지게 됐다. 저장에 실패한 점수(네트워크 등)는 여기 남지 않아 다음 로드 때 다시 보낸다. `mutate` 호출별 `onSuccess`에 두면 응답 전에 페이지를 떠났을 때 불리지 않아 저장된 점수를 다시 보낸다. 대신 페이지를 떠난 뒤에도 불리므로 `markScoreSaved`(`runnerSession.ts`)가 두 가지를 막는다. 응답이 자정을 넘겨 오면 제출 때 `sessionId`가 지금과 달라 쓰지 않고, 응답이 역순으로 오면 더 높은 저장 점수를 낮추지 않는다.
- 대표적인 거절 경로: 닉네임 없이 신기록을 낸 뒤 1시간 넘게 지나 닉네임을 정하면 그 판의 토큰이 만료돼 `990-3`을 받는다.
- 이 경로를 줄이려고, 닉네임 없이 최고점이 있으면 닉네임 카드를 주황 테두리로 강조하고(글자는 흰 배경 대비 때문에 `gray[800]` 굵게) "🏆 신기록 NNNNNm! …"로 바꾼다. 토큰은 신기록 시점이 아니라 게임 시작(발급) 시점부터 1시간만 유효하므로, 토큰 앞부분의 발급 시각(`getRunTokenExpiresAt`)으로 마감 시각을 "오후 3:42까지 닉네임을 정해야 랭킹에 올라가요"처럼 보여 준다. 토큰 만료가 한국 자정 이후이거나 정확히 자정인 경우, 또는 발급 시각을 알 수 없는 경우에는 "오늘 자정 전까지 닉네임을 정해야 랭킹에 올라가요"로 쓴다. 마감이 지난 미저장 기록은 불러올 때 정리하므로(세션 관리 절) 이 안내가 보일 때 토큰은 로드 시점 기준 마감 전이다. 탭을 1시간 넘게 열어 두면 지난 시각이 그대로 보이고, 그때 닉네임을 정하면 990-3 토스트로 알린다. 마감 시각은 한국 시간으로 표시한다. 기기 시계가 서버와 어긋나면 날짜 전환과 만료 판정에 차이가 생길 수 있다. 신기록으로 끝난 순간 카드가 화면 밖이면 `scrollIntoView({ block: 'nearest' })`로 보이게 한다. 입력창에 포커스는 주지 않는다. 포커스가 입력창에 가면 아무 키로 재시작하는 동작(`onKeyDown`이 INPUT 대상 키를 무시)이 막힌다.

## 로컬스토리지 키

| 키                 | 용도                                                      |
| ------------------ | --------------------------------------------------------- |
| `bestScore`        | 개인 최고 점수. 세션 만료 시 삭제                         |
| `bestScoreRunToken` | `bestScore`를 낸 판의 BE 발급 런 토큰. 세션 만료 시 삭제 |
| `runner_saved_score` | 이 세션에서 BE 저장에 성공한 가장 높은 점수. 새로고침 때 이미 저장된 점수를 다시 보내지 않게 한다(1시간 지난 토큰은 990-3). 세션 만료 시 삭제 |
| `runner_nickname`  | 랭킹 등록 닉네임. 세션 만료 시 삭제                       |
| `sessionId`        | BE 닉네임 소유권 증명용 UUID. 세션 만료 시 삭제 후 재발급 |
| `sessionExpiresAt` | 세션 만료 UTC 타임스탬프(ms). 다음 KST 자정 기준          |

## BE 에러 코드

| 코드    | 상태 | 의미                                                                      |
| ------- | ---- | ------------------------------------------------------------------------- |
| `990-1` | 409  | 이미 사용 중인 닉네임 (점수 제출·닉네임 변경 시)                               |
| `990-2` | 404  | sessionId가 일치하는 기록 없음 (닉네임 변경 시) — FE에서 로컬만 변경 처리 |
| `990-3` | 400  | runToken 무효·발급 후 1시간 초과, 2단계부터는 없음도 (점수 제출 시)              |
| `990-4` | 400  | 점수가 경과 시간 대비 상한(`floor(경과초 × 6 × 1.1) + 30`) 초과 (점수 제출 시) |

# 메인페이지 카드 레이아웃 히트맵 트래킹

카드 클릭 위치, 스크롤 깊이, 카드 노출 여부를 Mixpanel로 수집해 히트맵 데이터를 구성한다.

백엔드가 카드 순서를 랜덤으로 반환하므로 `card_index` 단독 분석은 의미 없다. 위치 기반 분석은 `scroll_y` + `card_top_in_viewport` 조합을 사용한다.

## 수집 이벤트

### `Club Card Clicked` (기존 확장)

| 속성                    | 설명                                                                             |
| ----------------------- | -------------------------------------------------------------------------------- |
| `club_id` / `club_name` | 어떤 클럽이 클릭됐는지                                                           |
| `card_index`            | 랜덤 순서이므로 클럽별 분석용으로만 사용                                         |
| `scroll_y`              | 클릭 시점 페이지 스크롤 Y값 (px)                                                 |
| `card_top_in_viewport`  | 클릭 시점 뷰포트 기준 카드 상단 위치 (px)                                        |
| `device_type`           | mini_mobile / mobile / tablet / laptop / desktop                                 |
| `page_name`             | 이벤트 발생 페이지. `Page Viewed`의 `page_name`과 같은 값 (main / subscriptions) |
| `page`                  | `page_name`과 같은 값. 전환기 동안만 함께 보내며 리포트 이전 후 지운다           |

### `Club Card Viewed` (신규)

카드가 뷰포트에 50% 이상 진입 후 3초 체류 시 1회 발생 (IntersectionObserver + dwell timer).

| 속성                    | 설명                                                                             |
| ----------------------- | -------------------------------------------------------------------------------- |
| `club_id` / `club_name` | 어떤 클럽이 노출됐는지                                                           |
| `scroll_y`              | 이벤트 발생 시점(3초 체류 충족 시) 스크롤 Y값 (px)                               |
| `card_top_in_viewport`  | 카드 진입 시점 뷰포트 기준 카드 상단 위치 (px)                                   |
| `dwell_ms`              | 실제 체류 시간 (카드 진입~이벤트 발생, ms)                                       |
| `device_type`           | mini_mobile / mobile / tablet / laptop / desktop                                 |
| `page_name`             | 이벤트 발생 페이지. `Page Viewed`의 `page_name`과 같은 값 (main / subscriptions) |
| `page`                  | `page_name`과 같은 값. 전환기 동안만 함께 보내며 리포트 이전 후 지운다           |

### `Scroll Depth Reached` (신규)

스크롤 깊이 마일스톤(25 / 50 / 75 / 100%) 도달 시 1회 발생.

측정 페이지: `main`, `club_detail`, `promotion_list`, `recruit` (`useScrollTracking(PAGE_VIEW.XXX)`)

| 속성                  | 설명                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `depth_percent`       | 도달한 스크롤 깊이                                                                                       |
| `scroll_y`            | 해당 시점 스크롤 Y값 (px)                                                                                |
| `device_type`         | mini_mobile / mobile / tablet / laptop / desktop                                                         |
| `page_name`           | 이벤트 발생 페이지. `Page Viewed`의 `page_name`과 같은 값                                                |
| `page`                | `page_name`과 같은 값. 전환기 동안만 함께 보내며 리포트 이전 후 지운다                                   |
| `club_id`·`club_name` | `club_detail`만. `Page Viewed`와 같은 동아리 id·이름                                                     |
| `tab`                 | `club_detail`만. 이벤트가 난 탭 (intro / photos / schedule). `Club Detail Tab Clicked`의 `tab`과 같은 값 |

발생 조건:

- 깊이 = `(scrollY - 시작 위치) / (최대 scrollY - 시작 위치)`를 반올림한 값. 시작 위치는 측정을 시작한 순간(진입·경로 변경·탭 전환)의 `scrollY`다. 스크롤한 거리의 비율이지 "본 콘텐츠의 비율"이 아니다.
- 진입·경로 변경 때는 `ScrollToTop`이 맨 위로 올려 시작 위치가 0이다. 첫 화면에 보이는 영역은 0%로 친다.
- 탭 전환은 내려간 채로 일어나므로 그 위치를 시작점으로 삼아, 새 탭에서 얼마나 더 내려갔는지를 잰다. 탭만 바꾼 순간에는 아무것도 보내지 않는다.
- POP 진입(뒤로가기·새로고침, 그리고 주소창·외부 링크·앱 웹뷰로 처음 여는 첫 진입)은 브라우저가 이전 스크롤 위치를 복원할 수 있다(`ScrollToTop`이 맨 위로 올린 직후 다시 덮어쓴다). 사용자 입력(휠·터치·키·포인터)이 있거나 진입 후 1초가 지나기 전까지는 복원된 위치를 시작 위치로 삼아, 스크롤 없이 마일스톤이 다시 찍히지 않게 한다. 데이터가 늦게 와 1초 뒤에 복원되면 그 복원은 걸러지지 않는다.
- 아직 마일스톤을 하나도 찍지 않았을 때 시작 위치보다 위로 올라가면 그 지점이 새 시작 위치가 된다. 모바일 상단 바 탭처럼 탭을 누르면 본문 상단으로 올라가는 경우, 올라간 본문 상단이 0%가 된다. 하나라도 찍은 뒤에는 기준을 바꾸지 않는다.
- 스크롤 이벤트가 있어야 발생한다. 손가락 스크롤뿐 아니라 코드가 일으킨 스크롤(상세 상단 탭을 눌러 본문으로 이동하는 `scrollToContent` 등)도 포함한다.
- 한 번의 스크롤로 여러 마일스톤을 넘으면 넘은 것을 모두 보낸다(빠르게 끝까지 내리면 25·50·75·100이 한꺼번에 찍힌다).
- 더 내려갈 거리가 없으면(문서 높이 ≤ 뷰포트, 또는 시작 위치가 이미 바닥) 아무것도 보내지 않는다. 100%도 안 찍힌다.
- 스크롤 거리가 짧은 페이지는 조금만 내려도 25%가 찍힌다(스크롤 거리 40px이면 10px).
- 문서 높이가 바뀌면(데이터 로딩, 카테고리·검색 필터, 탭 전환) 같은 px도 다른 %가 된다.
- 진입, 경로 변경, 탭 전환(`tab` 옵션을 넘긴 페이지만, 지금은 `club_detail`)마다 도달 기록을 비운다.
- 웹과 앱 웹뷰는 문서 구성이 달라(`main`·`club_detail`·`promotion_list`는 웹뷰에서 `Footer`를 그리지 않음. `recruit`는 웹에도 없고, 구 URL `/club/:clubId`의 `LegacyClubDetailPage`는 웹뷰에도 그린다) 같은 %가 같은 콘텐츠 위치를 뜻하지 않는다. `is_webview`끼리 비교할 때 구간별 이탈보다 0→100% 전체 도달률을 먼저 본다.

## 가능한 분석

### 1. 뷰포트 위치 기반 히트맵

`Club Card Clicked`의 `card_top_in_viewport` 분포를 구간으로 나눠 어느 화면 영역에서 클릭이 집중되는지 파악한다.

```text
0~200px: 상단 (스크롤 없이 보이는 영역)
200~500px: 중단
500px~: 하단
```

Mixpanel Insights에서 `card_top_in_viewport`를 custom bucket으로 breakdown하면 된다.

### 2. 클럽별 CTR (노출 대비 클릭률)

```text
CTR = ClubCard Clicked 수 / ClubCard Viewed 수  (club_id 기준)
```

같은 클럽이 여러 유저에게 노출된 횟수 대비 실제 클릭된 횟수로, 카드 순서가 랜덤이어도 클럽 자체의 매력도를 측정할 수 있다.

Mixpanel Insights에서 두 이벤트를 `club_name`으로 breakdown 후 비율 계산.

### 3. 스크롤 없이 클릭되는 비율

`Club Card Clicked`에서 `scroll_y = 0`인 이벤트 비율 → 첫 화면에서 바로 클릭하는 유저 비율.

`scroll_y < 100` 필터로 "사실상 스크롤하지 않은" 케이스를 정의해도 된다.

### 4. 스크롤 이탈 퍼널

`Scroll Depth Reached` 마일스톤별 유저 수로 퍼널을 구성한다.

```text
25% 도달: X명
50% 도달: Y명  (이탈률 = 1 - Y/X)
75% 도달: Z명
100% 도달: W명
```

Mixpanel Funnels에서 `depth_percent = 25 → 50 → 75 → 100` 순서로 설정.

### 5. 스크롤 깊이별 클릭 패턴

`Club Card Clicked`의 `scroll_y` 분포를 보면 유저가 어느 깊이까지 스크롤한 뒤 클릭하는지 알 수 있다.

`scroll_y`가 낮은 클릭이 대부분이라면 → 상위 카드 집중도가 높음  
`scroll_y` 분포가 넓게 퍼지면 → 하단 카드도 고르게 탐색됨

## 통계 해석 시 주의사항

- 클럽별 CTR 비교 시 노출 수(Viewed)가 충분한 클럽만 비교한다. 노출 10회 미만은 노이즈로 간주.
- `card_top_in_viewport`는 뷰포트 크기에 따라 달라지므로 `device_type`으로 필터링해서 디바이스별로 분리해서 보는 것을 권장.
- 필터(카테고리, 검색) 적용 상태에 따라 카드 수와 구성이 달라지므로, 필터 미적용 상태(`category = all`, `keyword = 없음`) 데이터를 기준으로 분석.

## 관련 코드

- `src/pages/MainPage/components/ClubCard/ClubCard.tsx` — 클릭 + impression 트래킹
- `src/hooks/Mixpanel/useScrollTracking.ts` — 스크롤 깊이 트래킹 훅
- `src/pages/MainPage/MainPage.tsx` — `index` 전달 + `useScrollTracking` 적용
- `ClubDetailPage`·`LegacyClubDetailPage`·`PromotionListPage`·`RecruitPage` — `useScrollTracking` 적용
- `src/constants/eventName.ts` — 이벤트명 상수
- `src/utils/getDeviceType.ts` — BREAKPOINT 기반 device_type 판별

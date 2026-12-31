# styles — UI & 스타일

styled-components 사용, 테마 시스템 활용.

## 반응형 브레이크포인트

`src/styles/mediaQuery.ts`에 정의:

- mini_mobile: 375px
- mobile: 500px
- tablet: 700px
- laptop: 1280px
- Desktop: 1280px 초과 (기본값)

## 테마 시스템

`src/styles/theme/`에서 `colors`, `semanticColors`, `typography`, `transitions`를 정의한다. styled-components의 `ThemeProvider`로 접근한다.

색상을 고를 때는 `semanticColors`에서 용도에 맞는 토큰을 먼저 찾는다. 문구와 아이콘은 `fg`, 배경은 `bg`, 테두리와 포커스 링은 `stroke`를 쓴다. 오류 문구와 테두리의 색상값이 같아도 각각 `fg.critical`과 `stroke.critical`을 사용한다.

`DesignTokens.mdx`가 `colors`, `semanticColors`, `typography`를 가져와 Storybook `Design System/Tokens` 페이지로 그린다. 토큰 그룹 구조(값이 문자열인 그룹 / 한 단계 더 중첩된 그룹)를 바꾸면 이 페이지도 확인한다.

## 애니메이션

- `framer-motion` 라이브러리로 페이지 전환, 모달, 제스처 등 애니메이션 구현
- `src/styles/theme/transitions.ts`에 공통 트랜지션 정의
- 캐러셀은 `swiper` 라이브러리로 이미지 슬라이더, 카드 캐러셀 구현

## 날짜 처리

- `date-fns` 라이브러리 사용 (Moment.js 대신)
- `formatRelativeDateTime` 유틸로 상대 시간 표시 (`src/utils/`)
- `react-datepicker` 컴포넌트로 날짜 입력

# Button 컴포넌트

공용 버튼 컴포넌트. `React.ButtonHTMLAttributes<HTMLButtonElement>`를 extend하여 HTML 버튼의 모든 속성을 지원한다.

## Props

| Prop       | Type                         | Default  | 설명                                                                     |
| ---------- | ---------------------------- | -------- | ------------------------------------------------------------------------ |
| `width`    | `string`                     | `'auto'` | 버튼 너비 (예: `'100%'`, `'150px'`)                                      |
| `animated` | `boolean`                    | `false`  | 누를 때만 98%로 축소하고 배경색 변경                                     |
| 그 외      | `React.ButtonHTMLAttributes` | —        | `type`, `disabled`, `onClick`, `aria-*`, `data-*` 등 모든 HTML 버튼 속성 |

## 사용 예시

```tsx
// 기본
<Button onClick={handleClick}>저장</Button>

// 너비 지정 + submit
<Button width="100%" type="submit">로그인</Button>

// 애니메이션 + 비활성화
<Button animated disabled={isLoading} onClick={handleSave}>
  저장하기
</Button>
```

## 스타일

테마 시스템(`theme.colors`, `theme.typography`)을 참조한다.

- 배경: `gray[900]` (#3A3A3A)
- 텍스트: `base.white`
- 높이: 42px, border-radius: 10px
- 폰트: `typography.paragraph.p2` (16px, weight 600)
- disabled: `gray[500]` 배경, `gray[600]` 텍스트

## 여백과 배경 변경

기본 버튼과 `animated` 버튼은 `--button-padding`(기본값 `0 16px`)과 `--button-background`(기본값 `gray[900]`)을 공유한다. `styled(Button)`에서 두 변수를 지정하면 기본 버튼은 바깥 버튼에, 모션 버튼은 안쪽 `PressFace`에 적용한다. 모션 버튼의 바깥에 직접 `padding`이나 `background-color`를 지정하면 여백이 겹치거나 축소 시 바깥 배경이 드러날 수 있다. 호버·누름·비활성 배경은 각각의 상태 색상을 유지한다.

## 누름 피드백

기본 버튼의 호버 색상 전환은 200ms다. `animated`를 켠 버튼은 다음 규칙을 따른다.

- 호버에서는 배경색만 `gray[800]`으로 바꾼다. 기존 400ms 확대 효과는 빠르게 누를 때 축소 효과를 가려 제거했다.
- 마우스와 터치는 A안을 사용한다. 누르면 안쪽 배경과 내용만 90ms 동안 98%로 줄고 배경이 `gray[950]`으로 어두워진다. 가장자리에서 클릭이 누락되지 않도록 실제 버튼 영역은 고정한다. 손을 떼면 테마의 `fast`(150ms)와 `easeOut`으로 복귀한다.
- 터치 중 `:active`가 적용되지 않는 브라우저에서는 터치 시작과 종료·취소 이벤트로 표시를 보완한다. 실행은 네이티브 버튼의 클릭에만 맡긴다. 입력 중 비활성화되면 종료 이벤트가 없어도 누름 표시를 초기화한다.
- 키보드는 Enter와 Space를 누르면 크기를 유지하고 색상만 즉시 바꾼다. 키를 떼거나 포커스를 잃으면 표시를 해제한다. 키 이벤트에서 클릭을 별도로 실행하지 않는다.
- 색상만 바꾸는 B안보다 눌림을 분명히 보여 주기 위해 A안을 선택했다. 모션 감소 설정에서는 확대·축소와 전환 없이 색상만 즉시 바꾼다.

Storybook의 **저장 버튼 누름 비교**에서 두 버튼에 마우스를 올린 직후 눌러 비교한다. 비교용 이전 버튼도 모션 감소 설정에서는 움직이지 않도록 했다.

Chromium이 설치된 환경에서 `npm run storybook`을 실행하고 다른 터미널에서 `npm run test:motion`으로 상하좌우 가장자리 클릭, 영역 밖 해제, 키보드, 모션 감소, 터치 종료·취소와 공통 스타일 변수를 검증한다. 별도 서버를 사용할 때는 `STORYBOOK_URL`을 지정한다.

## 관련 코드

- `src/components/common/Button/Button.tsx` — 입력 처리
- `src/components/common/Button/Button.styles.ts` — 버튼 상태와 모션 스타일
- `src/styles/theme/colors.ts` — 색상 토큰
- `src/styles/theme/typography.ts` — 타이포그래피 토큰

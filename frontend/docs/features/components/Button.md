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

## 누름 피드백

기본 버튼의 호버 색상 전환은 200ms다. `animated`를 켠 버튼은 다음 규칙을 따른다.

- 호버에서는 배경색만 `gray[800]`으로 바꾼다. 기존 400ms 확대 효과는 빠르게 누를 때 축소 효과를 가려 제거했다.
- A안은 누르면 90ms 동안 98%로 줄고 배경이 `gray[950]`으로 어두워진다. 손을 떼면 테마의 `fast`(150ms)와 `easeOut`으로 복귀한다.
- 터치 중 `:active`가 적용되지 않는 브라우저에서는 터치 시작과 종료·취소 이벤트로 표시를 보완한다. 실행은 네이티브 버튼의 클릭에만 맡긴다. 비활성 상태에서는 누름 효과가 없다.
- 키보드 포커스에서는 축소하지 않는다. Enter와 Space의 기본 실행 방식을 유지한다.
- 색상만 바꾸는 B안보다 눌림을 분명히 보여 주기 위해 A안을 선택했다. 모션 감소 설정에서는 확대·축소와 전환 없이 색상만 즉시 바꾼다.

Storybook의 **저장 버튼 누름 비교**에서 두 버튼에 마우스를 올린 직후 눌러 비교한다. 비교용 이전 버튼도 모션 감소 설정에서는 움직이지 않도록 했다.

## 관련 코드

- `src/components/common/Button/Button.tsx` — 컴포넌트 구현
- `src/styles/theme/colors.ts` — 색상 토큰
- `src/styles/theme/typography.ts` — 타이포그래피 토큰

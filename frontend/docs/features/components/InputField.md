# InputField · 한 줄 입력

행사 제목처럼 한 줄로 받는 값에 쓴다. 줄바꿈이 필요하면 [CustomTextArea](./CustomTextArea.md)를 사용한다.

Storybook에서 **Components → Common → InputField → Semantic Text**를 열면 일반 텍스트를 입력하고 지울 수 있다. [단독 예제](../../../src/components/common/InputField/InputField.stories.tsx) · [행사 공지 작성 폼](../../../src/components/common/EventNoticeForm.stories.tsx)

## 공지 제목 입력

```tsx
import { useState } from 'react';
import InputField from '@/components/common/InputField/InputField';

function NoticeTitle({
  submitted,
  saving,
}: {
  submitted: boolean;
  saving: boolean;
}) {
  const [title, setTitle] = useState('');
  const invalid = submitted && !title.trim();

  return (
    <InputField
      variant='semantic'
      type='text'
      label='공지 제목'
      width='100%'
      value={title}
      onChange={(event) => setTitle(event.target.value)}
      onClear={() => setTitle('')}
      maxLength={50}
      isError={invalid}
      helperText={
        invalid ? '공지 제목을 입력해 주세요.' : '50자 이내로 작성해 주세요.'
      }
      disabled={saving}
    />
  );
}
```

- 기본 `variant`는 `legacy`다. 평소에도 안내가 필요하면 `semantic`을 지정한다. `isError`는 오류 표시와 `aria-invalid`를 제어한다. 오류 문구는 폼에서 `helperText`로 바꾼다.
- 보이는 `label`을 우선한다. 라벨을 그릴 수 없을 때만 `ariaLabel`로 이름을 준다. 안내와 글자 수는 입력란에 자동 연결된다.
- 일반 텍스트에서 `onClear`가 값을 비워야 한다. semantic은 값과 핸들러가 있을 때 지우기를 표시한다. `showClearButton={false}`로 숨길 수 있다. 비밀번호는 보기·숨기기를 제공한다.
- `maxLength`는 길이를 제한한다. `showMaxChar`를 함께 지정하면 입력란 아래에 글자 수가 보인다. 읽기만 허용할 때는 `readOnly`, 저장 중 조작을 막을 때는 `disabled`를 사용한다.

## 여러 입력란을 한 번에 저장하기

Storybook **Design System → Event Notice Form → 행사 공지 작성 · 직접 입력**에서 확인한다. 위 단독 예제와 달리 조합 예제에서는 부모 폼이 두 입력값과 제출 상태를 보관한다.

1. 저장 버튼에 `type="submit"`을 준다. 버튼 클릭과 제목의 Enter를 폼의 `onSubmit` 한 곳에서 처리한다. 내용의 Enter는 줄바꿈으로 둔다.
2. 빈 값과 공백을 검사한다. 첫 제출 이후에는 필드별로 오류를 계산해 수정한 칸의 오류만 해제한다. 예제는 한 줄과 여러 줄 입력이 각각 하나라 현재 폼 안에서 첫 오류에 해당하는 `input` 또는 `textarea`에 포커스를 준다. 같은 종류가 여러 개면 해당 필드의 컨테이너로 탐색 범위를 좁힌다.
3. 저장 중에는 두 입력란과 [Button](./Button.md)을 함께 비활성화하고 제출 핸들러도 재진입을 막는다. 예제의 1.6초 대기는 모의 저장이다. **저장 중 · 상태 고정**은 화면 비교용이라 자동으로 풀리지 않는다.

두 입력란의 폭은 부모가 정한다. [토큰과 폼 배치 기준](../../../src/styles/DesignTokens.mdx)을 참고한다.

# CustomTextArea · 여러 줄 입력

줄바꿈과 글자 수가 필요한 공지 내용에 쓴다. 한 줄 제목과 저장 흐름은 [InputField의 폼 조합 예시](./InputField.md#여러-입력란을-한-번에-저장하기)를 참고한다.

Storybook **Components → Common → CustomTextArea**에서 Semantic Default, Semantic At Limit, Semantic Long Error, Semantic Clearable을 비교한다. [단독 예제](../../../src/components/common/CustomTextArea/CustomTextArea.stories.tsx) · [행사 공지 작성 폼](../../../src/components/common/EventNoticeForm.stories.tsx)

## 공지 내용 입력

```tsx
import { useState } from 'react';
import CustomTextArea from '@/components/common/CustomTextArea/CustomTextArea';

function NoticeContent({
  submitted,
  saving,
}: {
  submitted: boolean;
  saving: boolean;
}) {
  const [content, setContent] = useState('');
  const invalid = submitted && !content.trim();

  return (
    <CustomTextArea
      variant='semantic'
      label='공지 내용'
      width='100%'
      value={content}
      onChange={(event) => setContent(event.target.value)}
      showMaxChar
      maxLength={200}
      isError={invalid}
      helperText={
        invalid ? '공지 내용을 입력해 주세요.' : '일정과 장소를 적어 주세요.'
      }
      disabled={saving}
    />
  );
}
```

- 기본 `variant`는 `outlined`다. `semantic`에서는 평소에도 안내가 보인다. 폼이 오류를 판단해 `isError`와 `helperText`를 함께 변경한다. 라벨과 입력란, 설명과 글자 수는 자동으로 연결된다.
- `maxLength`로 길이를 제한하고 `showMaxChar`를 함께 켜면 라벨 옆에 현재 글자 수와 한도가 표시된다. 한 줄 입력은 하단에 표시한다. 200자는 이번 예제에서 정한 값이다.
- 줄 수에 따라 높이가 바뀐다. 긴 오류가 다음 입력란이나 저장 버튼을 덮지 않도록 바깥 높이를 고정하지 않는다. [배치 기준](../../../src/styles/DesignTokens.mdx)의 입력 묶음 간격을 쓴다.
- 지우기가 필요하면 `showClearButton`과 `onClear={() => setContent('')}`를 모두 지정한다. 값이 있고 포커스가 영역 안에 있을 때 버튼이 보인다. `readOnly`와 `disabled`에서는 숨긴다.

**Design System → Event Notice Form**에서 빈 폼을 제출하고 제목만 수정해 본다. 내용 오류가 남아 있는지, 제목에서 Enter를 누르면 내용으로 포커스가 이동하는지, 내용을 입력하면 안내와 글자 수가 갱신되는지 확인한다.

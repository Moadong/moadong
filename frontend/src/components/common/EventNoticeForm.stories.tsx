import { useEffect, useState, type FormEvent } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, within } from 'storybook/test';
import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { spacing } from '@/styles/theme/spacing';
import { setTypography, typography } from '@/styles/theme/typography';
import { responsiveModes } from '../../../.storybook/modes';
import Button from './Button/Button';
import CustomTextArea from './CustomTextArea/CustomTextArea';
import InputField from './InputField/InputField';

const Form = styled.form`
  max-width: 620px;
  margin: 0 auto;
  padding: clamp(18px, 4vw, 40px);
  background: ${({ theme }) => theme.semanticColors.bg.default};
  border: 1px solid ${({ theme }) => theme.semanticColors.stroke.neutralSubtle};
  border-radius: 20px;
  color: ${({ theme }) => theme.semanticColors.fg.neutral};

  h2 {
    ${setTypography(typography.etc.bold28)}
    margin-bottom: 6px;
  }

  p,
  output {
    ${setTypography(typography.paragraph.p6r)}
    color: ${({ theme }) => theme.semanticColors.fg.neutralSecondary};
    word-break: keep-all;
  }

  fieldset {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: ${spacing.field.groupGap};
    margin: 28px 0;
    padding: 0;
    border: 0;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
    border-top: 1px solid
      ${({ theme }) => theme.semanticColors.stroke.neutralSubtle};
    padding-top: 20px;
  }

  output {
    margin-right: auto;
  }

  output:empty {
    position: absolute;
  }
`;

const Action = styled.div`
  width: 135px;

  ${media.mobile} {
    width: 100%;
  }
`;

const MOCK_SAVE_MS = 1600;

function EventNoticeForm({
  initial = 'default',
}: {
  initial?: 'default' | 'error' | 'saving';
}) {
  const previewSaving = initial === 'saving';
  const [title, setTitle] = useState(
    previewSaving ? '봄 학기 동아리 설명회' : '',
  );
  const [content, setContent] = useState(
    previewSaving
      ? '3월 4일 오후 6시, 학생회관 1층에서 만나요.\n별도 신청 없이 누구나 참여할 수 있어요.'
      : '',
  );
  const [submitted, setSubmitted] = useState(initial === 'error');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>(
    previewSaving ? 'saving' : 'idle',
  );
  const [saveCount, setSaveCount] = useState(previewSaving ? 1 : 0);
  const saving = status === 'saving';
  const titleError = submitted && !title.trim();
  const contentError = submitted && !content.trim();

  useEffect(() => {
    // 저장 중 스토리는 화면 비교를 위해 상태를 고정한다.
    if (!saving || previewSaving) return;
    const timer = window.setTimeout(() => setStatus('saved'), MOCK_SAVE_MS);
    return () => window.clearTimeout(timer);
  }, [saving, previewSaving]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSubmitted(true);
    if (!title.trim() || !content.trim()) {
      // 이 폼에는 한 줄 입력과 여러 줄 입력이 하나씩 있다.
      event.currentTarget
        .querySelector<HTMLElement>(!title.trim() ? 'input' : 'textarea')
        ?.focus();
      return;
    }
    setSaveCount((count) => count + 1);
    setStatus('saving');
  }

  const changeTitle = (value: string) => {
    setTitle(value);
    setStatus('idle');
  };

  return (
    <Form onSubmit={submit}>
      <h2>행사 공지 작성</h2>
      <p>제목과 내용을 모두 입력해 주세요. 실제로 저장되지는 않습니다.</p>
      <fieldset aria-label='공지 정보'>
        <InputField
          variant='semantic'
          type='text'
          label='공지 제목'
          width='100%'
          placeholder='예) 봄 학기 동아리 설명회'
          maxLength={50}
          value={title}
          onChange={(event) => changeTitle(event.target.value)}
          onClear={() => changeTitle('')}
          disabled={saving}
          isError={titleError}
          helperText={
            titleError
              ? '공지 제목을 입력해 주세요. 행사 이름을 포함하면 공지 목록에서 쉽게 찾을 수 있어요.'
              : '행사 이름을 포함해 50자 이내로 작성해 주세요.'
          }
        />
        <CustomTextArea
          variant='semantic'
          label='공지 내용'
          width='100%'
          placeholder='예) 3월 4일 오후 6시, 학생회관 1층'
          maxLength={200}
          showMaxChar
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            setStatus('idle');
          }}
          disabled={saving}
          isError={contentError}
          helperText={
            contentError
              ? '공지 내용을 입력해 주세요. 참석자가 언제 어디로 가야 하는지 알 수 있도록 일정과 장소를 적어 주세요.'
              : '일정과 장소, 참여 방법을 적어 주세요.'
          }
        />
      </fieldset>
      <footer>
        <output aria-live='polite'>
          {(titleError || contentError) && '입력한 내용을 확인해 주세요.'}
          {saving && `저장 중… · 실행 ${saveCount}회`}
          {status === 'saved' && `모의 저장 완료 · 실행 ${saveCount}회`}
        </output>
        <Action>
          <Button animated type='submit' width='100%' disabled={saving}>
            {saving ? '저장 중…' : '저장하기'}
          </Button>
        </Action>
      </footer>
    </Form>
  );
}

const meta = {
  title: 'Design System/Event Notice Form',
  component: EventNoticeForm,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    chromatic: { disableSnapshot: false, modes: responsiveModes },
    controls: { disable: true },
    docs: {
      description: {
        component:
          '행사 공지 작성 폼입니다. 기본 예제에서 빈 폼을 제출하고 제목만 입력한 뒤 Enter를 누르세요. 내용까지 입력하고 저장하면 1.6초 동안 입력과 재제출을 막습니다. 서버 요청은 없습니다. 두 입력란은 semantic과 100% 폭을 사용하고, 바깥 폼이 간격과 버튼 폭을 정합니다. [폼 배치 기준](?path=/docs/design-system-tokens--docs) · [한 줄 제목](?path=/story/components-common-inputfield--semantic-text) · [여러 줄 내용](?path=/story/components-common-customtextarea--semantic-default)',
      },
    },
  },
} satisfies Meta<typeof EventNoticeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '행사 공지 작성 · 직접 입력' };
export const LongError: Story = {
  name: '긴 오류',
  args: { initial: 'error' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const name of ['공지 제목', '공지 내용']) {
      await expect(canvas.getByRole('textbox', { name })).toHaveAttribute(
        'aria-invalid',
        'true',
      );
    }
  },
};
export const Saving: Story = {
  name: '저장 중 · 상태 고정',
  args: { initial: 'saving' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const field of canvas.getAllByRole('textbox'))
      await expect(field).toBeDisabled();
    await expect(
      canvas.getByRole('button', { name: '저장 중…' }),
    ).toBeDisabled();
  },
};

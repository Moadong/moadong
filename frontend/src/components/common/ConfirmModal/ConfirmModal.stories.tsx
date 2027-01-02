import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';
import { responsiveModes } from '../../../../.storybook/modes';
import ConfirmModal from './ConfirmModal';

const meta = {
  title: 'Components/Common/ConfirmModal',
  component: ConfirmModal,
  parameters: {
    chromatic: { disableSnapshot: false, modes: responsiveModes },
    layout: 'centered',
    docs: {
      description: {
        component:
          '아이콘은 variant로 고릅니다. 되돌릴 수 없는 동작에는 danger 버튼을 쓰고 initialFocus를 secondary로 지정해 취소부터 선택하게 하세요. 일반 확인창은 기본 초점을 유지합니다.',
      },
    },
  },
  argTypes: {
    isOpen: { control: false },
    initialFocus: {
      control: 'radio',
      options: [undefined, 'secondary', 'primary'],
      description:
        '처음 열릴 때만 해당 역할의 첫 버튼에 초점을 둡니다. 생략하면 컨테이너에 둡니다.',
    },
  },
  args: {
    isOpen: false,
    onClose: () => {},
  },
  render: function Example(args) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type='button' onClick={() => setOpen(true)}>
          확인창 열기
        </button>
        <ConfirmModal
          {...args}
          isOpen={open}
          onClose={() => setOpen(false)}
          actions={args.actions.map((action) => ({
            ...action,
            onClick: () => setOpen(false),
          }))}
        />
      </>
    );
  },
  play: async ({ canvasElement, args }) => {
    const trigger = within(canvasElement).getByRole('button', {
      name: '확인창 열기',
    });
    await userEvent.click(trigger);
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = await screen.findByRole('dialog', { name: args.title });
    const [first, second] = within(dialog).getAllByRole('button');
    const initial = args.actions.findIndex(
      (action) => action.variant === args.initialFocus,
    );
    if (initial >= 0) {
      await expect([first, second][initial]).toHaveFocus();
    } else {
      await expect(dialog.parentElement).toHaveFocus();
      await userEvent.tab();
      await expect(first).toHaveFocus();
    }
    await userEvent.tab();
    await expect(initial === 1 ? first : second).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect(trigger).toHaveFocus();
    await userEvent.click(trigger);
  },
} satisfies Meta<typeof ConfirmModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Warning: Story = {
  args: {
    variant: 'warning',
    title: '아직 작성이 완료되지 않았습니다.',
    description: '임시 저장 후 나가시겠습니까?',
    actions: [
      { label: '취소', variant: 'secondary', onClick: () => {} },
      { label: '확인', variant: 'primary', onClick: () => {} },
    ],
  },
};

export const Delete: Story = {
  args: {
    variant: 'warning',
    initialFocus: 'secondary',
    title: '질문을 삭제할까요?',
    description: '삭제된 질문은 복구할 수 없습니다.',
    actions: [
      { label: '취소', variant: 'secondary', onClick: () => {} },
      { label: '삭제', variant: 'danger', onClick: () => {} },
    ],
  },
};

export const Save: Story = {
  args: {
    variant: 'check',
    title: '지원서를 저장할까요?',
    description: '저장한 내용으로 지원서가 생성됩니다.',
    actions: [
      { label: '취소', variant: 'secondary', onClick: () => {} },
      { label: '저장', variant: 'primary', onClick: () => {} },
    ],
  },
};

export const Satisfaction: Story = {
  args: {
    variant: 'check',
    title: '모아동, 잘 사용하고 계신가요?',
    description:
      '솔직한 의견이 더 나은 모아동을 만들어요\n여러분의 한 마디가 큰 힘이 돼요',
    actions: [
      { label: '아쉬워요', variant: 'secondary', onClick: () => {} },
      { label: '좋아요!', variant: 'primary', onClick: () => {} },
    ],
  },
};

import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';
import AddItemButton from './AddItemButton';

const meta = {
  title: 'Pages/AdminPage/components/AddItemButton',
  component: AddItemButton,
  parameters: { layout: 'centered' },
  args: { children: 'FAQ 추가', withIcon: true },
} satisfies Meta<typeof AddItemButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithoutIcon: Story = {
  args: { withIcon: false, children: '모아동 지원서 만들기' },
};
export const Disabled: Story = { args: { disabled: true } };
export const LongLabel: Story = {
  args: { children: '이번 학기 동아리 수상내역 추가' },
};

export const KeyboardFocus: Story = {
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button');
    await userEvent.tab();
    await expect(button).toHaveFocus();
  },
};

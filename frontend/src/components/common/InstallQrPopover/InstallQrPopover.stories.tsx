import type { Meta, StoryObj } from '@storybook/react';
import Button from '@/components/common/Button/Button';
import InstallQrPopover from './InstallQrPopover';

const meta = {
  title: 'Components/Common/InstallQrPopover',
  component: InstallQrPopover,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    onOpen: () => {},
    renderTrigger: (triggerProps) => (
      <Button {...triggerProps}>앱 다운로드</Button>
    ),
  },
} satisfies Meta<typeof InstallQrPopover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OpenUpward: Story = { args: { openUpward: true } };

export const AlignRight: Story = { args: { align: 'right' } };

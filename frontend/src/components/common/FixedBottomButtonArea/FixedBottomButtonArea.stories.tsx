import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { responsiveModes } from '../../../../.storybook/modes';
import FixedBottomButtonArea from './FixedBottomButtonArea';

const meta = {
  title: 'Components/Common/FixedBottomButtonArea',
  component: FixedBottomButtonArea,
  parameters: {
    chromatic: { disableSnapshot: false, modes: responsiveModes },
    layout: 'fullscreen',
  },
  decorators: [
    (Story: React.ComponentType) => (
      <div style={{ minHeight: '100vh' }}>
        <div style={{ height: 'calc(100vh - 80px)' }} />
        <Story />
      </div>
    ),
  ],
  tags: ['autodocs'],
  argTypes: {
    children: {
      control: 'text',
      description: '버튼에 표시될 텍스트입니다.',
    },
    disabled: {
      control: 'boolean',
      description: '버튼 비활성화 여부입니다.',
    },
    onClick: {
      action: 'clicked',
      description: '버튼 클릭 시 실행될 함수입니다.',
    },
  },
} satisfies Meta<typeof FixedBottomButtonArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: '저장하기',
    variant: 'save',
    disabled: false,
    onClick: () => {},
  },
};

export const Apply: Story = {
  args: {
    children: '지원하기',
    disabled: false,
    onClick: () => {},
  },
};

export const Add: Story = {
  args: {
    children: '추가하기',
    disabled: false,
    onClick: () => {},
  },
};

export const DisabledSave: Story = {
  args: {
    children: '저장하기',
    variant: 'save',
    disabled: true,
    onClick: () => {},
  },
};

import type { Meta, StoryObj } from '@storybook/react';
import styled, { keyframes } from 'styled-components';
import { responsiveModes } from '../../../../.storybook/modes';
import Button from './Button';

const meta = {
  title: 'Components/Common/Button',
  component: Button,
  parameters: {
    chromatic: { disableSnapshot: false, modes: responsiveModes },
    layout: 'centered',
  },
  tags: ['autodocs'],
  argTypes: {
    width: {
      control: 'text',
      description: '버튼의 너비를 지정합니다.',
    },
    children: {
      control: 'text',
      description: '버튼 내부에 들어갈 텍스트를 지정합니다.',
    },
    animated: {
      control: 'boolean',
      description:
        '누를 때만 98%로 축소합니다. 모션 감소 설정에서는 색상만 바뀝니다.',
    },
    onClick: {
      description: '버튼 클릭 시 실행될 함수입니다.',
    },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: '버튼',
    onClick: () => {
      console.log('버튼이 클릭되었습니다.');
    },
  },
};

export const Animated: Story = {
  args: {
    children: '애니메이션 버튼',
    animated: true,
    onClick: () => {
      console.log('애니메이션 버튼이 클릭되었습니다.');
    },
  },
};

// 너비가 지정된 버튼
export const CustomWidth: Story = {
  args: {
    children: '너비 지정 버튼',
    width: '200px',
    onClick: () => {
      console.log('너비 지정 버튼이 클릭되었습니다.');
    },
  },
};

// 긴 텍스트가 있는 버튼
export const LongText: Story = {
  args: {
    children: '이것은 매우 긴 텍스트가 있는 버튼입니다',
    onClick: () => {
      console.log('긴 텍스트 버튼이 클릭되었습니다.');
    },
  },
};

// 애니메이션과 커스텀 너비가 모두 적용된 버튼
export const AnimatedWithCustomWidth: Story = {
  args: {
    children: '애니메이션 + 너비 지정',
    width: '300px',
    animated: true,
    onClick: () => {
      console.log('애니메이션 + 너비 지정 버튼이 클릭되었습니다.');
    },
  },
};

// 이전 동작은 비교용 스토리에만 남긴다. 모션 감소 설정은 양쪽 모두 존중한다.
const previousPulse = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
`;

const PreviousButton = styled(Button)`
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    &:hover:not(:disabled) {
      animation: ${previousPulse} 0.4s ease-in-out;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    &:active:not(:disabled) {
      transform: scale(0.95);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const MotionComparison: Story = {
  name: '저장 버튼 누름 비교',
  args: { width: '135px', children: '저장하기' },
  parameters: {
    docs: {
      description: {
        story:
          '호버 직후 눌러 보세요. 변경안은 누를 때만 안쪽이 축소됩니다. 키보드나 모션 감소 설정에서는 크기가 유지되고 색상만 즉시 바뀝니다.',
      },
    },
  },
  render: (args) => (
    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
      <div>
        <p>이전 · 호버 확대</p>
        <PreviousButton {...args} animated={false} />
      </div>
      <div>
        <p>변경 · 누를 때 축소</p>
        <Button {...args} animated />
      </div>
    </div>
  ),
};

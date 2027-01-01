import type { Meta, StoryObj } from '@storybook/react';
import { useArgs } from 'storybook/preview-api';
import { expect, userEvent, within } from 'storybook/test';
import { responsiveModes } from '../../../../.storybook/modes';
import SearchField from './SearchField';

const meta = {
  title: 'Components/Common/SearchField',
  component: SearchField,
  parameters: {
    chromatic: { disableSnapshot: false, modes: responsiveModes },
    layout: 'centered',
  },
  tags: ['autodocs'],
  args: {
    value: '',
    onChange: () => {},
  },
  render: function Example(args) {
    const [, updateArgs] = useArgs();
    return (
      <SearchField
        {...args}
        onChange={(next) => {
          updateArgs({ value: next });
          args.onChange(next);
        }}
        onClear={
          args.onClear &&
          (() => {
            updateArgs({ value: '' });
            args.onClear?.();
          })
        }
      />
    );
  },
  argTypes: {
    value: {
      control: 'text',
      description: '검색어 입력값입니다.',
    },
    onChange: {
      action: 'changed',
      description: '입력값이 변경될 때 호출되는 함수입니다.',
    },
    onSubmit: {
      action: 'submitted',
      description: '검색 제출 시 호출되는 함수입니다.',
    },
    onClear: {
      description:
        '값이 있을 때 지우기를 표시합니다. 호출부에서 값을 비워 주세요. onChange와 onSubmit은 호출되지 않습니다.',
    },
    iconMode: {
      control: 'radio',
      options: ['submit', 'decorative'],
      description:
        'Enter나 돋보기로 제출하는 것이 기본입니다. 입력 즉시 필터링하고 제출이 필요 없을 때 decorative를 선택하세요.',
    },
    appearance: {
      control: 'radio',
      options: ['pill', 'card'],
      description: '기본 캡슐형 또는 높이 48px의 카드형을 사용합니다.',
    },
    placeholder: {
      control: 'text',
      description: '입력창의 플레이스홀더 텍스트입니다.',
    },
    ariaLabel: {
      control: 'text',
      description: '접근성을 위한 aria-label 속성입니다.',
    },
    autoBlur: {
      control: 'boolean',
      description: '제출 후 자동으로 포커스를 해제할지 여부입니다.',
    },
  },
} satisfies Meta<typeof SearchField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { placeholder: '동아리 이름을 입력하세요', onSubmit: () => {} },
};

export const WithValue: Story = { args: { value: '밴드 동아리' } };

export const CustomPlaceholder: Story = {
  args: { placeholder: '원하는 태그를 검색해보세요 (#음악, #운동)' },
};

export const Empty: Story = { args: { onClear: () => {} } };

export const LongValue: Story = {
  args: { value: '길게 입력한 검색어 '.repeat(10), onClear: () => {} },
};

export const Decorative: Story = {
  args: {
    appearance: 'card',
    iconMode: 'decorative',
    value: '자료',
    onClear: () => {},
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole('textbox');
    await expect(input.parentElement).toHaveStyle({ height: '48px' });
    await expect(
      canvas.queryByRole('button', { name: '검색' }),
    ).not.toBeInTheDocument();
  },
};

export const Keyboard: Story = {
  args: { value: '검색어', onClear: () => {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole('textbox');
    await userEvent.click(input);
    await userEvent.tab();
    await expect(
      canvas.getByRole('button', { name: '검색어 지우기' }),
    ).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(input).toHaveValue('');
    await expect(input).toHaveFocus();
  },
};

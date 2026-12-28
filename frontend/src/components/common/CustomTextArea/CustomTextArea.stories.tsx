import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { within } from 'storybook/test';
import { responsiveModes } from '../../../../.storybook/modes';
import CustomTextArea from './CustomTextArea';

const meta = {
  title: 'Components/Common/CustomTextArea',
  component: CustomTextArea,
  parameters: {
    chromatic: { disableSnapshot: false, modes: responsiveModes },
    layout: 'centered',
    docs: {
      description: {
        component:
          '여러 줄 내용은 SemanticDefault를 참고하세요. 기본 variant는 outlined입니다. semantic에서는 helperText가 항상 보이고 isError로 오류를 표시합니다. showMaxChar와 maxLength를 함께 쓰면 글자 수가 상단에 표시됩니다. [행사 공지 작성 폼](?path=/story/design-system-event-notice-form--default)에서 두 입력란을 함께 사용해 보세요.',
      },
    },
  },
  tags: ['autodocs'],
  argTypes: {
    value: {
      control: 'text',
      description: '텍스트 영역의 값입니다.',
    },
    onChange: {
      action: 'changed',
      description: '값이 변경될 때 호출되는 함수입니다.',
    },
    placeholder: {
      control: 'text',
      description: '텍스트 영역의 플레이스홀더입니다.',
    },
    label: {
      control: 'text',
      description: '텍스트 영역 상단에 표시되는 라벨입니다.',
    },
    width: {
      control: 'text',
      description: '텍스트 영역의 너비입니다.',
    },
    disabled: {
      control: 'boolean',
      description: '비활성화 여부입니다.',
    },
    isError: {
      control: 'boolean',
      description: '에러 상태 여부입니다.',
    },
    helperText: {
      control: 'text',
      description:
        'semantic은 기본 안내도 표시하고 기존 스타일은 오류만 표시합니다.',
    },
    showClearButton: {
      control: 'boolean',
      description: '삭제 버튼 표시 여부입니다.',
    },
    showMaxChar: {
      control: 'boolean',
      description: '최대 글자수 표시 여부입니다.',
    },
    maxLength: {
      control: 'number',
      description: '최대 글자수 제한입니다.',
    },
    variant: {
      control: 'radio',
      options: ['outlined', 'filled', 'semantic'],
      description: '텍스트 영역의 스타일 variant 입니다.',
    },
  },
} satisfies Meta<typeof CustomTextArea>;

export default meta;
type Story = StoryObj<typeof meta>;

const TextAreaRender = (args: ComponentProps<typeof CustomTextArea>) => {
  const [value, setValue] = useState(args.value || '');
  return (
    <CustomTextArea
      {...args}
      value={value}
      onChange={(e) => {
        setValue(e.target.value);
        args.onChange?.(e);
      }}
      onClear={() => {
        setValue('');
        args.onClear?.();
      }}
    />
  );
};

export const Default: Story = {
  args: {
    placeholder: '내용을 입력하세요',
    width: '300px',
    value: '',
    variant: 'outlined',
    onChange: () => {},
  },
  render: TextAreaRender,
};

export const WithLabel: Story = {
  args: {
    label: '자기소개',
    placeholder: '자기소개를 입력하세요',
    width: '300px',
    value: '',
    variant: 'outlined',
    onChange: () => {},
  },
  render: TextAreaRender,
};

export const ErrorState: Story = {
  args: {
    label: '지원동기',
    value: '너무 짧습니다.',
    isError: true,
    helperText: '10자 이상 입력해주세요.',
    width: '300px',
    variant: 'outlined',
    onChange: () => {},
  },
  render: TextAreaRender,
};

export const WithMaxLength: Story = {
  args: {
    label: '문의 내용',
    placeholder: '100자 이내로 입력해주세요',
    maxLength: 100,
    showMaxChar: true,
    width: '300px',
    value: '',
    variant: 'outlined',
    onChange: () => {},
  },
  render: TextAreaRender,
};

export const Disabled: Story = {
  args: {
    label: '피드백',
    value: '이미 제출된 피드백입니다.',
    disabled: true,
    width: '300px',
    variant: 'outlined',
    onChange: () => {},
  },
};

export const FilledVariant: Story = {
  args: {
    label: 'Filled 스타일 (둥근 모서리)',
    placeholder: '배경색이 채워진 디자인입니다.',
    width: '300px',
    variant: 'filled',
    onChange: () => {},
  },
  render: TextAreaRender,
};

export const WithClearButton: Story = {
  args: {
    label: '삭제 버튼 테스트',
    placeholder: 'X 버튼을 클릭하면 모든 내용이 삭제됩니다.',
    showClearButton: true,
    width: '350px',
    value: '지워보세요!',
    variant: 'outlined',
    onChange: () => {},
  },
  render: TextAreaRender,
};

const field = {
  variant: 'semantic',
  label: '동아리를 소개할게요',
  maxLength: 200,
  showMaxChar: true,
  placeholder: '동아리 소개 문구를 입력해주세요',
  width: 'min(100%, 476px)',
} as const;

const focus: Story['play'] = ({ canvasElement }) => {
  within(canvasElement).getByLabelText(field.label).focus();
};

export const SemanticDefault: Story = {
  parameters: {
    layout: 'padded',
    design: {
      type: 'figma',
      url: 'https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=22-102',
    },
  },
  args: { ...field, helperText: '동아리의 활동과 분위기를 알려주세요.' },
  render: TextAreaRender,
};
export const SemanticFocused: Story = { ...SemanticDefault, play: focus };
export const SemanticFilled: Story = {
  ...SemanticDefault,
  args: {
    ...field,
    value:
      '매주 금요일, 모여서 사진을 찍어요.\n카메라가 없어도 함께할 수 있어요.\n처음 오신 분에게는 촬영 방법부터\n사진을 고르는 법까지 알려드려요.',
  },
};
export const SemanticError: Story = {
  ...SemanticDefault,
  args: { ...field, isError: true, helperText: '동아리 소개를 입력해주세요.' },
};
export const SemanticErrorFocused: Story = { ...SemanticError, play: focus };
export const SemanticDisabled: Story = {
  ...SemanticDefault,
  args: {
    ...field,
    disabled: true,
    helperText: '지금은 소개 문구를 변경할 수 없어요.',
  },
};
export const SemanticReadOnly: Story = {
  ...SemanticDefault,
  args: {
    ...field,
    readOnly: true,
    value: '사진을 좋아하는 학생들이 모인 동아리입니다.',
  },
};
export const SemanticAtLimit: Story = {
  ...SemanticDefault,
  args: { ...field, value: '함께 사진을 찍어요'.repeat(20) },
};
export const SemanticLongError: Story = {
  ...SemanticDefault,
  args: {
    ...field,
    width: 'min(100%, 280px)',
    value: '사진',
    isError: true,
    helperText:
      '동아리의 활동과 분위기를 처음 보는 지원자도 이해할 수 있도록 소개 문구를 작성하고 다시 저장해주세요.',
  },
};
export const SemanticClearable: Story = {
  ...SemanticDefault,
  args: {
    ...field,
    showClearButton: true,
    value: '부산의 일상을 사진으로 담는 교내 사진 동아리입니다.',
  },
  play: focus,
};

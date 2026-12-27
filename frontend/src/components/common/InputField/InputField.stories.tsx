import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { within } from 'storybook/test';
import { responsiveModes } from '../../../../.storybook/modes';
import InputField from './InputField';

const meta = {
  title: 'Components/Common/InputField',
  component: InputField,
  parameters: {
    chromatic: { disableSnapshot: false, modes: responsiveModes },
    layout: 'centered',
    docs: {
      description: {
        component:
          '한 줄 제목은 SemanticText를 참고하세요. 기본 variant는 legacy입니다. semantic에서는 helperText가 항상 보이고 isError로 오류를 표시합니다. 글자 수는 하단에 표시합니다. [행사 공지 작성 폼](?path=/story/design-system-event-notice-form--default)에서 두 입력란을 함께 사용해 보세요.',
      },
    },
  },
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'radio',
      options: ['legacy', 'semantic'],
      description:
        '기존 사용처는 legacy, 역할별 색상과 상시 안내를 적용할 때는 semantic을 선택합니다.',
    },
    value: {
      control: 'text',
      description: '입력 필드의 값입니다.',
    },
    onChange: {
      action: 'changed',
      description: '값이 변경될 때 호출되는 함수입니다.',
    },
    onClear: {
      action: 'cleared',
      description: '삭제 버튼 클릭 시 호출되는 함수입니다.',
    },
    placeholder: {
      control: 'text',
      description: '입력 필드의 플레이스홀더입니다.',
    },
    label: {
      control: 'text',
      description: '입력 필드 상단에 표시되는 라벨입니다.',
    },
    type: {
      control: 'radio',
      options: ['text', 'password'],
      description: '입력 필드의 타입입니다.',
    },
    width: {
      control: 'text',
      description: '입력 필드의 너비입니다.',
    },
    disabled: {
      control: 'boolean',
      description: '비활성화 여부입니다.',
    },
    isError: {
      control: 'boolean',
      description: '에러 상태 여부입니다.',
    },
    isSuccess: {
      control: 'boolean',
      description: '성공 상태 여부입니다.',
    },
    helperText: {
      control: 'text',
      description:
        'semantic에서는 항상, legacy에서는 오류 또는 성공 시 표시합니다.',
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
    readOnly: {
      control: 'boolean',
      description: '읽기 전용 여부입니다.',
    },
  },
} satisfies Meta<typeof InputField>;

export default meta;
type Story = StoryObj<typeof meta>;

const InputRender = (args: ComponentProps<typeof InputField>) => {
  const [value, setValue] = useState(args.value || '');
  return (
    <InputField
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
    placeholder: '텍스트를 입력하세요',
    width: '300px',
    value: '',
    onChange: () => {},
    onClear: () => {},
  },
  render: InputRender,
};

export const WithLabel: Story = {
  args: {
    label: '이메일',
    placeholder: 'example@email.com',
    width: '300px',
    value: '',
    onChange: () => {},
    onClear: () => {},
  },
  render: InputRender,
};

export const Password: Story = {
  args: {
    type: 'password',
    label: '비밀번호',
    placeholder: '비밀번호를 입력하세요',
    width: '300px',
    value: '',
    onChange: () => {},
    onClear: () => {},
  },
  render: InputRender,
};

export const ErrorState: Story = {
  args: {
    label: '닉네임',
    value: '이미 사용중인 닉네임입니다',
    isError: true,
    helperText: '이미 사용중인 닉네임입니다.',
    width: '300px',
    onChange: () => {},
    onClear: () => {},
  },
  render: InputRender,
};
export const SuccessState: Story = {
  args: {
    label: '닉네임',
    value: '사용 가능한 닉네임',
    isSuccess: true,
    helperText: '사용 가능한 닉네임입니다.',
    width: '300px',
    onChange: () => {},
    onClear: () => {},
  },
  render: InputRender,
};

export const WithMaxLength: Story = {
  args: {
    label: '한줄 소개',
    placeholder: '20자 이내로 입력해주세요',
    maxLength: 20,
    showMaxChar: true,
    width: '300px',
    value: '',
    onChange: () => {},
    onClear: () => {},
  },
  render: InputRender,
};

export const Disabled: Story = {
  args: {
    label: '아이디',
    value: 'disabled_user',
    disabled: true,
    width: '300px',
    onChange: () => {},
    onClear: () => {},
  },
};

const field = {
  variant: 'semantic',
  type: 'password',
  label: '새 비밀번호',
  placeholder: '새 비밀번호 입력',
  helperText: '영문, 숫자, 특수문자(!@#$%^) 포함 8~20자',
  width: 'min(100%, 460px)',
} as const;

const focusField: Story['play'] = ({ canvasElement }) => {
  within(canvasElement).getByLabelText('새 비밀번호').focus();
};

export const SemanticDefault: Story = {
  parameters: {
    layout: 'padded',
    design: {
      type: 'figma',
      url: 'https://www.figma.com/design/XWVvAAx5BvHlHpuprBRbdc/Color?node-id=6-53',
    },
  },
  args: field,
  render: InputRender,
};

export const SemanticText: Story = {
  ...SemanticDefault,
  args: {
    variant: 'semantic',
    type: 'text',
    label: '공지 제목',
    width: '100%',
    maxLength: 50,
    placeholder: '예) 봄 학기 동아리 설명회',
    helperText: '행사 이름을 포함해 50자 이내로 작성해 주세요.',
  },
};

export const SemanticFocused: Story = {
  ...SemanticDefault,
  play: focusField,
};

export const SemanticFilled: Story = {
  ...SemanticDefault,
  args: { ...field, value: 'example123!' },
};

export const SemanticError: Story = {
  ...SemanticDefault,
  args: {
    ...field,
    value: 'abcd',
    isError: true,
    helperText: '영문, 숫자, 특수문자(!@#$%^)를 포함해 8~20자로 입력해 주세요.',
  },
};

export const SemanticErrorFocused: Story = {
  ...SemanticError,
  play: focusField,
};

export const SemanticDisabled: Story = {
  ...SemanticDefault,
  args: {
    ...field,
    disabled: true,
    helperText: '지금은 비밀번호를 변경할 수 없어요.',
  },
};

export const SemanticReadOnly: Story = {
  ...SemanticDefault,
  args: {
    ...field,
    readOnly: true,
    value: 'example123!',
    helperText: '등록된 비밀번호는 이 화면에서 수정할 수 없어요.',
  },
};

export const SemanticLongError: Story = {
  ...SemanticError,
  args: {
    ...SemanticError.args,
    showMaxChar: true,
    maxLength: 20,
    width: '280px',
  },
};

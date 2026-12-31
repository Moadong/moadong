import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InputField from './InputField';

jest.mock(
  '@/assets/images/icons/input_clear_button_icon.svg',
  () => 'clear.svg',
);

const password = {
  variant: 'semantic',
  type: 'password',
  label: '새 비밀번호',
  onChange: jest.fn(),
} as const;

describe('InputField', () => {
  it('두 칸 중 한 칸을 수정하면 해당 오류만 기본 안내로 바꾼다', () => {
    const fields = (invalid: boolean) => (
      <>
        <InputField
          {...password}
          isError={invalid}
          helperText={invalid ? '너무 짧습니다' : '8자 이상'}
        />
        <InputField
          {...password}
          label='재입력'
          isError
          helperText='일치하지 않습니다'
        />
      </>
    );
    const { rerender } = render(fields(true));
    const first = screen.getByLabelText('새 비밀번호');
    expect(screen.getByRole('button', { name: '재입력 보기' })).toBeVisible();
    const second = screen.getByLabelText('재입력');
    expect(first).toHaveAccessibleDescription('너무 짧습니다');
    expect(first).toBeInvalid();
    expect(second).toHaveAccessibleDescription('일치하지 않습니다');
    rerender(fields(false));
    expect(first).toBeValid();
    expect(first).toHaveAccessibleDescription('8자 이상');
    expect(second).toBeInvalid();
    expect(second).toHaveAccessibleDescription('일치하지 않습니다');
  });

  it('보기와 숨기기를 전환해도 이름과 입력값을 유지한다', async () => {
    const user = userEvent.setup();
    render(<InputField {...password} value='example' />);
    const input = screen.getByLabelText('새 비밀번호');
    await user.click(screen.getByRole('button', { name: '새 비밀번호 보기' }));
    expect(input).toHaveAttribute('type', 'text');
    await user.click(
      screen.getByRole('button', { name: '새 비밀번호 숨기기' }),
    );
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAccessibleName('새 비밀번호');
    expect(input).toHaveValue('example');
  });

  it('글자 수와 오류를 함께 설명하고 둘 다 사라지면 참조를 제거한다', () => {
    const props = {
      variant: 'semantic',
      ariaLabel: '소개',
      value: '가나',
      onChange: jest.fn(),
    } as const;
    const { rerender } = render(
      <InputField
        {...props}
        showMaxChar
        maxLength={10}
        isError
        helperText='다시 입력'
      />,
    );
    const input = screen.getByRole('textbox');
    expect(input).toHaveAccessibleDescription('다시 입력 2/10');
    rerender(<InputField {...props} />);
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('읽기 전용은 값을 유지하고 비활성 입력에는 동작을 제공하지 않는다', () => {
    render(
      <>
        <InputField {...password} readOnly value='test' />
        <InputField {...password} label='확인' disabled />
      </>,
    );
    expect(screen.getByLabelText('새 비밀번호')).toHaveAttribute('readonly');
    expect(screen.getByText('읽기 전용')).toBeVisible();
    expect(screen.getByLabelText('확인')).toBeDisabled();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('기존 입력란은 기본 안내를 숨기고 삭제 콜백을 유지한다', async () => {
    const user = userEvent.setup();
    const onClear = jest.fn();
    render(
      <InputField
        ariaLabel='이름'
        value='가'
        onChange={jest.fn()}
        helperText='도움말'
        onClear={onClear}
      />,
    );
    expect(screen.queryByText('도움말')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '삭제' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('비밀번호를 보던 중 읽기 전용으로 바뀌면 다시 가린다', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<InputField {...password} value='example' />);
    await user.click(screen.getByRole('button', { name: '새 비밀번호 보기' }));
    rerender(<InputField {...password} value='example' readOnly />);
    expect(screen.getByLabelText('새 비밀번호')).toHaveAttribute(
      'type',
      'password',
    );
  });

  it('저장 중 비활성화가 풀려도 이전에 표시한 비밀번호를 다시 노출하지 않는다', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<InputField {...password} value='example' />);
    await user.click(screen.getByRole('button', { name: '새 비밀번호 보기' }));
    expect(screen.getByLabelText('새 비밀번호')).toHaveAttribute(
      'type',
      'text',
    );
    rerender(<InputField {...password} value='example' disabled />);
    rerender(<InputField {...password} value='example' />);
    expect(screen.getByLabelText('새 비밀번호')).toHaveAttribute(
      'type',
      'password',
    );
    expect(
      screen.getByRole('button', { name: '새 비밀번호 보기' }),
    ).toBeEnabled();
  });
});

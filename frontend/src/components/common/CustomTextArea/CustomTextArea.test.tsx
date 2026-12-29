import '@testing-library/jest-dom';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CustomTextArea from './CustomTextArea';

void (<CustomTextArea variant='semantic' autoGrowMode='mirror' />);
// @ts-expect-error 기본 입력란은 높이 측정 방식을 선택할 수 없다.
void (<CustomTextArea autoGrowMode='mirror' />);
// @ts-expect-error outlined는 직접 측정만 지원한다.
void (<CustomTextArea variant='outlined' autoGrowMode='mirror' />);
// @ts-expect-error filled는 직접 측정만 지원한다.
void (<CustomTextArea variant='filled' autoGrowMode='mirror' />);

jest.mock(
  '@/assets/images/icons/input_clear_button_icon.svg',
  () => 'clear.svg',
);

const props = {
  variant: 'semantic',
  label: '소개',
  onChange: jest.fn(),
  maxLength: 200,
  showMaxChar: true,
} as const;

it.each(['outlined', 'filled'] as const)(
  '%s는 기존 하단 카운터와 삭제 콜백을 유지한다',
  (variant) => {
    const clear = jest.fn();
    const change = jest.fn();
    render(
      <CustomTextArea
        variant={variant}
        value='답변'
        maxLength={5}
        showMaxChar
        showClearButton
        onClear={clear}
        onChange={change}
      />,
    );
    const input = screen.getByRole('textbox');
    expect(
      input.compareDocumentPosition(screen.getByText('2/5')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.change(input, { target: { value: '수정' } });
    expect(change.mock.calls[0][0].target).toBe(input);
    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    expect(clear).toHaveBeenCalledTimes(1);
  },
);

it('라벨과 상단 카운터를 연결하고 오류를 해당 칸에서만 해제한다', async () => {
  const fields = (error: boolean) => (
    <>
      <CustomTextArea
        {...props}
        value='안녕'
        isError={error}
        helperText={error ? '오류' : '도움말'}
      />
      <CustomTextArea {...props} label='활동' isError helperText='활동 오류' />
    </>
  );
  const { rerender } = render(fields(true));
  const input = screen.getByLabelText('소개');
  await userEvent.setup().click(screen.getByText('소개'));
  expect(input).toHaveFocus();
  expect(input).toBeInvalid();
  expect(input).toHaveAccessibleDescription('오류 2 / 200');
  expect(
    screen.getByText('2 / 200').compareDocumentPosition(input) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  rerender(fields(false));
  expect(input).not.toHaveAttribute('aria-invalid');
  expect(input).toHaveAccessibleDescription('도움말 2 / 200');
  expect(screen.getByLabelText('활동')).toHaveAccessibleDescription(
    '활동 오류 0 / 200',
  );
  rerender(<CustomTextArea {...props} showMaxChar={false} />);
  expect(screen.getByLabelText('소개')).not.toHaveAttribute('aria-describedby');
});

it('기존 값이 한도를 초과해도 줄여서 편집할 수 있다', () => {
  const change = jest.fn();
  render(
    <CustomTextArea {...props} value={'가'.repeat(205)} onChange={change} />,
  );
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: '가'.repeat(204) },
  });
  expect(change).toHaveBeenCalledTimes(1);
});

it.each(['{Enter}', ' ', 'click'])(
  '%s로 지우면 한 번만 호출하고 포커스를 복원한다',
  async (key) => {
    const user = userEvent.setup();
    const clear = jest.fn();
    function Example() {
      const [value, setValue] = useState('값');
      return (
        <CustomTextArea
          {...props}
          value={value}
          showClearButton
          onClear={() => {
            clear();
            setValue('');
          }}
        />
      );
    }
    render(<Example />);
    const input = screen.getByLabelText('소개');
    expect(screen.queryByRole('button')).toBeNull();
    await user.click(input);
    const button = screen.getByRole('button', { name: '소개 지우기' });
    if (key === 'click') await user.click(button);
    else {
      await user.tab();
      expect(button).toHaveFocus();
      await user.keyboard(key);
    }
    expect(clear).toHaveBeenCalledTimes(1);
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');
    expect(input).toHaveAccessibleDescription('0 / 200');
    expect(screen.queryByRole('button')).toBeNull();
  },
);

it('읽기 전용과 비활성은 값을 유지하고 지우기를 제공하지 않는다', async () => {
  const field = (
    <CustomTextArea
      {...props}
      value='보존'
      readOnly
      showClearButton
      onClear={jest.fn()}
    />
  );
  const { rerender } = render(field);
  const input = screen.getByRole('textbox');
  await userEvent.setup().click(input);
  expect(input).toHaveAttribute('readonly');
  expect(screen.getByText('읽기 전용')).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(
    <CustomTextArea
      {...props}
      value='보존'
      disabled
      showClearButton
      onClear={jest.fn()}
    />,
  );
  expect(input).toBeDisabled();
  expect(input).toHaveValue('보존');
  expect(screen.queryByRole('button')).toBeNull();
});

it('기존 스타일도 읽기 전용일 때는 입력과 지우기를 막는다', () => {
  render(
    <CustomTextArea readOnly value='값' showClearButton onClear={jest.fn()} />,
  );
  expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
  expect(screen.queryByRole('button')).toBeNull();
});

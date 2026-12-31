import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { theme } from '@/styles/theme';
import Button, { type ButtonProps } from './Button';

const button = (props: ButtonProps) => (
  <ThemeProvider theme={theme}>
    <Button animated {...props}>
      저장하기
    </Button>
  </ThemeProvider>
);

it('터치 취소와 종료는 눌림만 해제하고 실행은 클릭에 맡긴다', () => {
  const onClick = jest.fn();
  const onTouchCancel = jest.fn();
  render(button({ onClick, onTouchCancel }));
  const save = screen.getByRole('button');
  fireEvent.touchStart(save);
  expect(save).toHaveAttribute('data-touch-pressed');
  fireEvent.touchCancel(save);
  expect(save).not.toHaveAttribute('data-touch-pressed');
  expect(onTouchCancel).toHaveBeenCalledTimes(1);
  fireEvent.touchStart(save);
  fireEvent.touchEnd(save);
  expect(save).not.toHaveAttribute('data-touch-pressed');
  expect(onClick).not.toHaveBeenCalled();
  fireEvent.click(save);
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('키보드로 한 번씩 실행하고 비활성 상태에서는 입력을 무시한다', async () => {
  const user = userEvent.setup();
  const onClick = jest.fn();
  const { rerender } = render(button({ onClick }));
  const save = screen.getByRole('button');
  await user.tab();
  expect(save).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(onClick).toHaveBeenCalledTimes(1);
  await user.keyboard(' ');
  expect(onClick).toHaveBeenCalledTimes(2);
  rerender(button({ onClick, disabled: true }));
  fireEvent.touchStart(save);
  expect(save).not.toHaveAttribute('data-touch-pressed');
  await user.click(save);
  expect(onClick).toHaveBeenCalledTimes(2);
});

it('기본 버튼은 터치 핸들러만 전달하고 모션을 켜지 않는다', () => {
  const onTouchStart = jest.fn();
  render(button({ animated: false, onTouchStart }));
  const save = screen.getByRole('button');
  fireEvent.touchStart(save);
  expect(onTouchStart).toHaveBeenCalledTimes(1);
  expect(save).not.toHaveAttribute('data-touch-pressed');
});

it('Enter를 누른 채 포커스를 옮겨도 누름 표시가 남지 않고 전달한 핸들러를 유지한다', () => {
  const onKeyDown = jest.fn();
  const onKeyUp = jest.fn();
  const onBlur = jest.fn();
  const onClick = jest.fn();
  render(button({ onKeyDown, onKeyUp, onBlur, onClick }));
  const save = screen.getByRole('button');
  fireEvent.keyDown(save, { key: 'Enter' });
  expect(save).toHaveAttribute('data-key-pressed');
  fireEvent.blur(save);
  expect(save).not.toHaveAttribute('data-key-pressed');
  fireEvent.keyUp(save, { key: 'Enter' });
  expect(onKeyDown).toHaveBeenCalledTimes(1);
  expect(onKeyUp).toHaveBeenCalledTimes(1);
  expect(onBlur).toHaveBeenCalledTimes(1);
  expect(onClick).not.toHaveBeenCalled();
});

it.each(['key', 'touch'] as const)(
  '%s 입력 중 비활성화되면 종료 이벤트 없이 다시 활성화해도 눌림이 남지 않는다',
  (input) => {
    const { rerender } = render(button({}));
    const save = screen.getByRole('button');
    if (input === 'key') fireEvent.keyDown(save, { key: 'Enter' });
    else fireEvent.touchStart(save);
    expect(save).toHaveAttribute(`data-${input}-pressed`);

    rerender(button({ disabled: true }));
    rerender(button({ disabled: false }));
    expect(save).not.toHaveAttribute(`data-${input}-pressed`);
  },
);

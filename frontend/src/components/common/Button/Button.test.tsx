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

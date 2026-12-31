import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { retryRotation, rotationStatus } from '@/apis/auth/adminSession';
import { theme } from '@/styles/theme';
import RotationNotice from './RotationNotice';

jest.mock('@/apis/auth/adminSession', () => ({
  retryRotation: jest.fn(),
  subscribeRotation: () => () => {},
  rotationStatus: jest.fn(),
}));

it('기본 dialog API가 없는 웹뷰에서 편집기를 유지하고 재확인 중 중복 클릭을 막는다', () => {
  const status = jest.mocked(rotationStatus);
  const ui = () => (
    <ThemeProvider theme={theme}>
      <input defaultValue='초안' />
      <RotationNotice />
    </ThemeProvider>
  );
  status.mockReturnValue('checking');
  const { rerender } = render(ui());
  expect(screen.queryByRole('dialog')).toBeNull();
  status.mockReturnValue('unavailable');
  rerender(ui());
  const dialog = screen.getByRole('dialog', {
    name: '로그인 상태를 확인할 수 없어요',
  });
  expect(dialog).toHaveAttribute('data-overlay-kind', 'blocking');
  expect(dialog).toHaveAttribute('open');
  const button = screen.getByRole('button');
  fireEvent.click(button);
  status.mockReturnValue('checking');
  rerender(ui());
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(retryRotation).toHaveBeenCalledTimes(1);
  status.mockReturnValue('ready');
  rerender(ui());
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByDisplayValue('초안')).toBeInTheDocument();
});

import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { theme } from '@/styles/theme';
import FreeTagEditPage from './FreeTagEditPage';

jest.mock('@/components/common/WebviewTopBar/WebviewTopBar', () => () => null);

it('쉼표가 포함된 태그의 경계 변경을 저장하고 원복하면 저장을 비활성화한다', () => {
  const onSave = jest.fn();
  const onSaveToServer = jest.fn();
  const original = ['가,나', '다'];
  render(
    <ThemeProvider theme={theme}>
      <FreeTagEditPage
        initialTags={original}
        onSave={onSave}
        onSaveToServer={onSaveToServer}
        onBack={jest.fn()}
      />
    </ThemeProvider>,
  );
  const inputs = screen.getAllByRole('textbox');
  const save = screen.getByRole('button', { name: '저장하기' });
  const change = (tags: string[]) =>
    tags.forEach((value, index) =>
      fireEvent.change(inputs[index], { target: { value } }),
    );
  expect(save).toBeDisabled();
  const changed = ['가', '나,다'];
  change(changed);
  expect(save).toBeEnabled();
  change(original);
  expect(save).toBeDisabled();
  change(changed);
  fireEvent.click(save);
  expect(onSave).toHaveBeenCalledWith(changed);
  expect(onSaveToServer).toHaveBeenCalledWith(changed);
});

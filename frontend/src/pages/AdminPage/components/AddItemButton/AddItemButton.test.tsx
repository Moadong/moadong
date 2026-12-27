import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AddItemButton from './AddItemButton';

it('기본 버튼은 폼을 제출하지 않고 명시한 submit만 제출한다', async () => {
  const submit = jest.fn((event) => event.preventDefault());
  const add = jest.fn();
  render(
    <form onSubmit={submit}>
      <AddItemButton onClick={add}>FAQ 추가</AddItemButton>
      <AddItemButton type='submit'>저장</AddItemButton>
    </form>,
  );
  const button = screen.getByRole('button', { name: 'FAQ 추가' });
  expect(button).toHaveAttribute('type', 'button');
  await userEvent.click(button);
  expect(add).toHaveBeenCalledTimes(1);
  expect(submit).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: '저장' }));
  expect(submit).toHaveBeenCalledTimes(1);
});

it('비활성 버튼은 클릭되지 않는다', async () => {
  const add = jest.fn();
  render(
    <AddItemButton disabled onClick={add}>
      학기 추가
    </AddItemButton>,
  );
  await userEvent.click(screen.getByRole('button', { name: '학기 추가' }));
  expect(add).not.toHaveBeenCalled();
});

it('아이콘 유무에 따라 최소 너비를 유지하고 키보드로 추가한다', async () => {
  const user = userEvent.setup();
  const add = jest.fn();
  render(
    <>
      <AddItemButton withIcon onClick={add}>
        FAQ 추가
      </AddItemButton>
      <AddItemButton>모아동 지원서 만들기</AddItemButton>
    </>,
  );
  const iconButton = screen.getByRole('button', { name: 'FAQ 추가' });
  expect(iconButton).toHaveStyle({ minWidth: '98px' });
  expect(
    screen.getByRole('button', { name: '모아동 지원서 만들기' }),
  ).toHaveStyle({ minWidth: '136px' });
  await user.tab();
  expect(iconButton).toHaveFocus();
  await user.keyboard('{Enter}');
  await user.keyboard(' ');
  expect(add).toHaveBeenCalledTimes(2);
});

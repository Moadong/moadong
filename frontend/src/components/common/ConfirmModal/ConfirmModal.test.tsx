import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmModal from './ConfirmModal';

beforeEach(() => {
  const root = document.createElement('div');
  root.id = 'modal-root';
  document.body.appendChild(root);
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
  document.getElementById('modal-root')?.remove();
  jest.restoreAllMocks();
});

const setup = async (danger = false) => {
  const user = userEvent.setup();
  const cancel = jest.fn();
  const confirm = jest.fn();
  const Example = () => {
    const [open, setOpen] = useState(false);
    const close = () => {
      cancel();
      setOpen(false);
    };
    return (
      <>
        <button type='button' onClick={() => setOpen(true)}>
          열기
        </button>
        <ConfirmModal
          isOpen={open}
          title='계속할까요?'
          description='선택해 주세요.'
          onClose={close}
          initialFocus={danger ? 'secondary' : undefined}
          actions={[
            { label: '취소', variant: 'secondary', onClick: close },
            {
              label: '확인',
              variant: danger ? 'danger' : 'primary',
              onClick: confirm,
            },
          ]}
        />
      </>
    );
  };
  const { rerender } = render(<Example />);
  const trigger = screen.getByRole('button', { name: '열기' });
  await user.click(trigger);
  return {
    user,
    trigger,
    cancel,
    confirm,
    rerender: () => rerender(<Example />),
  };
};

it('기본 경고창은 컨테이너에 초점을 두며 배경 클릭으로 닫히지 않는다', async () => {
  const { user, trigger, cancel, confirm } = await setup();
  const dialog = screen.getByRole('dialog', { name: '계속할까요?' });
  expect(dialog).toHaveAccessibleDescription('선택해 주세요.');
  expect(dialog.parentElement).toHaveFocus();
  expect(screen.getByRole('button', { name: '확인' })).toHaveStyle({
    color: '#FF7543',
  });
  await user.click(
    screen.getByText('계속할까요?').closest('[data-overlay-kind]')!,
  );
  expect(cancel).not.toHaveBeenCalled();
  expect(confirm).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: '취소' }));
  expect(trigger).toHaveFocus();
});

it.each(['{Enter}', '{Escape}'])(
  '위험 확인창에서 첫 %s는 취소만 한 번 실행하고 초점을 복귀시킨다',
  async (key) => {
    const { user, trigger, cancel, confirm } = await setup(true);
    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus();
    await user.keyboard(key);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus();
  },
);

it('다시 렌더링해도 사용자가 이동한 초점을 보존하고 명시적으로 선택한 동작만 실행한다', async () => {
  const { user, rerender, confirm, cancel } = await setup(true);
  const button = screen.getByRole('button', { name: '확인' });
  expect(button).toHaveStyle({ color: '#B42318' });
  await user.tab();
  expect(button).toHaveFocus();
  rerender();
  expect(button).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('button', { name: '취소' })).toHaveFocus();
  await user.tab({ shift: true });
  await user.keyboard('{Enter}');
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(cancel).not.toHaveBeenCalled();
});

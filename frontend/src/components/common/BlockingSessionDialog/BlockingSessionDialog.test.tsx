import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import BlockingSessionDialog from './BlockingSessionDialog';

// jsdom이 dialog API를 제공하는 경우에도 구형 웹뷰 경로를 검사한다.
const showModal = Object.getOwnPropertyDescriptor(
  HTMLDialogElement.prototype,
  'showModal',
);
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    value: undefined,
    configurable: true,
  });
});
afterEach(() => {
  if (showModal)
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', showModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  document.getElementById('modal-root')?.remove();
});

function setup() {
  const root = document.createElement('div');
  root.id = 'root';
  const portals = document.createElement('div');
  portals.id = 'modal-root';
  portals.setAttribute('aria-hidden', 'false');
  portals.setAttribute('inert', '');
  document.body.append(root, portals);
  const ui = (open: boolean) => (
    <>
      <input aria-label='편집' />
      {open && (
        <BlockingSessionDialog titleId='title'>
          <h2 id='title'>로그인 상태</h2>
          <button>다시 확인</button>
        </BlockingSessionDialog>
      )}
    </>
  );
  const { rerender } = render(ui(false), { container: root });
  const input = screen.getByRole('textbox');
  input.focus();
  rerender(ui(true));
  return { root, portals, input, close: () => rerender(ui(false)) };
}

it('dialog API가 없으면 내부 버튼에 포커스를 가두고 닫힐 때 원래 입력란으로 돌려놓는다', () => {
  const { input, close } = setup();
  const button = screen.getByRole('button');
  expect(button).toHaveFocus();
  input.focus();
  expect(button).toHaveFocus();
  close();
  expect(input).toHaveFocus();
});

it('배경 편집기와 기존 포털을 접근성 트리에서 숨기고 각각의 기존 속성을 복원한다', () => {
  const { root, portals, close } = setup();
  expect(screen.getByRole('dialog', { name: '로그인 상태' })).toBeVisible();
  expect(screen.queryByRole('textbox')).toBeNull();
  for (const background of [root, portals]) {
    expect(background).toHaveAttribute('inert');
    expect(background).toHaveAttribute('aria-hidden', 'true');
  }
  close();
  expect(root).not.toHaveAttribute('aria-hidden');
  expect(root).not.toHaveAttribute('inert');
  expect(portals).toHaveAttribute('aria-hidden', 'false');
  expect(portals).toHaveAttribute('inert');
});

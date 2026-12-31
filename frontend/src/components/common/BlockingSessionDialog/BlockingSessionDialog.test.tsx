import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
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

it.each(['먼저 연 안내', '나중에 연 안내'])(
  '%s부터 닫아도 최상위만 조작하고 마지막에 배경을 복구한다',
  (order) => {
    const { root, portals, input, close } = setup();
    const first = screen.getByRole('button');
    const second = render(
      <BlockingSessionDialog titleId='second'>
        <h2 id='second'>계정 확인</h2>
        <a href='/admin'>새 탭</a>
      </BlockingSessionDialog>,
    );
    const link = screen.getByRole('link');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(link).toHaveFocus();
    first.focus();
    expect(link).toHaveFocus();
    const fifo = order === '먼저 연 안내';
    const [dismiss, finish] = fifo
      ? [close, second.unmount]
      : [second.unmount, close];
    dismiss();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(root).toHaveAttribute('inert');
    expect(portals).toHaveAttribute('aria-hidden', 'true');
    input.focus();
    expect(fifo ? link : first).toHaveFocus();
    finish();
    expect(root).not.toHaveAttribute('inert');
    expect(root).not.toHaveAttribute('aria-hidden');
    expect(portals).toHaveAttribute('aria-hidden', 'false');
    expect(portals).toHaveAttribute('inert');
    expect(input).toHaveFocus();
  },
);

it.each([false, true])(
  'Esc를 배경으로 넘기지 않고 한글 조합 중에는 기본 동작을 허용한다 (조합 %s)',
  (isComposing) => {
    const { close } = setup();
    const background = jest.fn();
    document.addEventListener('keydown', background);
    try {
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
        isComposing,
      });
      fireEvent(screen.getByRole('button'), event);
      expect(background).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(!isComposing);
    } finally {
      document.removeEventListener('keydown', background);
      close();
    }
  },
);

it('비활성화된 재시도 버튼에 포커스가 남아 있어도 Tab은 차단 안내로 이동한다', () => {
  setup();
  const button = screen.getByRole('button');
  button.setAttribute('disabled', '');
  expect(button).toHaveFocus();
  expect(fireEvent.keyDown(button, { key: 'Tab' })).toBe(false);
  expect(screen.getByRole('dialog')).toHaveFocus();
});

it.each(['keyup', 'blur', '다음 Esc'])(
  '안내가 닫힌 뒤 %s에서 반복 입력 보호를 해제한다',
  (end) => {
    const { close, input } = setup();
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Escape' });
    close();
    const repeat = () =>
      fireEvent.keyDown(input, { key: 'Escape', repeat: true });
    fireEvent.keyUp(input, { key: 'Shift' });
    const blocked = !repeat();
    if (end === 'blur') fireEvent.blur(window);
    else if (end === 'keyup') fireEvent.keyUp(input, { key: 'Escape' });
    else expect(fireEvent.keyDown(input, { key: 'Escape' })).toBe(true);
    expect(blocked).toBe(true);
    expect(repeat()).toBe(true);
  },
);

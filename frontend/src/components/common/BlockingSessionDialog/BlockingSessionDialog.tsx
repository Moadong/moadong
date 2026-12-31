import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { Z_INDEX } from '@/styles/zIndex';

const Screen = styled.dialog`
  padding: 0;
  border: 0;
  border-radius: 14px;
  margin: auto;
  &:not([open]) {
    display: none;
  }
  &[open] {
    position: fixed;
    inset: 0;
    z-index: ${Z_INDEX.toast + 1};
    display: grid;
    place-items: center;
    max-width: none;
    max-height: none;
    width: 100%;
    height: 100%;
    background: ${colors.base.white};
  }
  &::backdrop {
    background: ${colors.base.white};
  }
`;

// 구형 웹뷰에서는 inert를 무시할 수 있어 접근성 트리에서도 배경을 제외한다.
function hideBackground(element: HTMLElement) {
  const hidden = element.getAttribute('aria-hidden');
  const inert = element.hasAttribute('inert');
  element.setAttribute('aria-hidden', 'true');
  element.setAttribute('inert', '');
  return () => {
    if (hidden === null) element.removeAttribute('aria-hidden');
    else element.setAttribute('aria-hidden', hidden);
    if (!inert) element.removeAttribute('inert');
  };
}

// 세션 재확인과 초안 잠금이 겹치면 마지막으로 열린 안내만 노출한다.
const dialogs: HTMLDialogElement[] = [];
let restoreBackground: (() => void) | undefined;

const controls = 'a[href],button:not(:disabled)';

function focusTopDialog() {
  const top = dialogs[dialogs.length - 1];
  if (!top || top.contains(document.activeElement)) return;
  (top.querySelector<HTMLElement>(controls) ?? top).focus({
    preventScroll: true,
  });
}

// 인증 복구로 안내가 사라져도 같은 Esc의 반복 입력이 뒤의 편집기를 닫지 않게 한다.
function releaseEscape() {
  window.removeEventListener('keydown', guardHeldEscape, true);
  window.removeEventListener('keyup', onEscapeUp, true);
  window.removeEventListener('blur', releaseEscape);
}

function onEscapeUp(event: KeyboardEvent) {
  if (event.key === 'Escape') releaseEscape();
}

function guardHeldEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  // 키를 뗀 이벤트를 놓쳐도 새로 누른 Esc는 그대로 전달한다.
  if (!event.repeat) return releaseEscape();
  event.stopPropagation();
  if (!event.isComposing) event.preventDefault();
}

// 재시도 버튼이 비활성화되어 포커스가 body로 빠진 동안에도 배경 모달은 조작하지 않는다.
function handleBlockingKey(event: KeyboardEvent) {
  const top = dialogs[dialogs.length - 1];
  if (!top) return;
  if (event.key === 'Escape') {
    if (!event.repeat) {
      window.addEventListener('keydown', guardHeldEscape, true);
      window.addEventListener('keyup', onEscapeUp, true);
      window.addEventListener('blur', releaseEscape);
    }
    event.stopPropagation();
    if (!event.isComposing) event.preventDefault();
    return;
  }
  if (event.key !== 'Tab') return;
  event.stopPropagation();
  const items = top.querySelectorAll<HTMLElement>(controls);
  const first = items[0] ?? top;
  const last = items[items.length - 1] ?? top;
  const active = document.activeElement;
  if (
    // Chrome은 비활성화된 버튼의 포커스를 다음 프레임까지 유지할 수 있다.
    active?.matches(':disabled') ||
    !top.contains(active) ||
    active === top ||
    active === (event.shiftKey ? first : last)
  ) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
  }
}

function openBlockingDialog(element: HTMLDialogElement) {
  const previous = document.activeElement;
  const covered = dialogs[dialogs.length - 1];
  const native =
    typeof element.showModal === 'function' &&
    typeof element.close === 'function';
  if (native) {
    // 연속 Esc로 발생하는 취소 불가능한 cancel 이벤트도 방지한다.
    element.setAttribute('closedby', 'none');
    element.showModal();
  } else {
    element.setAttribute('open', '');
    covered?.removeAttribute('open');
  }
  dialogs.push(element);
  if (!native) focusTopDialog();
  if (!covered) {
    document.addEventListener('keydown', handleBlockingKey, true);
    // 포커스를 옮긴 뒤에 배경을 숨겨야 브라우저가 aria-hidden을 무시하지 않는다.
    const restore = native
      ? []
      : ['root', 'modal-root']
          .map((id) => document.getElementById(id))
          .filter((node): node is HTMLElement => node !== null)
          .map(hideBackground);
    if (!native) document.addEventListener('focusin', focusTopDialog);
    restoreBackground = () => {
      document.removeEventListener('keydown', handleBlockingKey, true);
      document.removeEventListener('focusin', focusTopDialog);
      restore.forEach((reset) => reset());
      // 아래 안내가 먼저 사라지면 브라우저가 기억한 복귀 대상도 사라진다.
      if (
        previous instanceof HTMLElement &&
        previous.isConnected &&
        document.activeElement !== previous
      )
        previous.focus({ preventScroll: true });
    };
  }
  return () => {
    const index = dialogs.indexOf(element);
    if (index < 0) return;
    dialogs.splice(index, 1);
    if (native) element.close();
    else element.removeAttribute('open');
    if (index !== dialogs.length) return;
    const top = dialogs[dialogs.length - 1];
    if (!top) {
      const restore = restoreBackground;
      restoreBackground = undefined;
      restore?.();
      return;
    }
    if (!native) top.setAttribute('open', '');
    if (previous instanceof HTMLElement && top.contains(previous))
      previous.focus({ preventScroll: true });
    focusTopDialog();
  };
}

export default function BlockingSessionDialog({
  titleId,
  children,
}: {
  titleId: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => openBlockingDialog(ref.current!), []);
  // 편집기와 기존 모달을 숨겨도 세션 안내는 계속 탐색할 수 있게 두 루트 밖에 둔다.
  return createPortal(
    <Screen
      ref={ref}
      role='dialog'
      tabIndex={-1}
      data-overlay-kind='blocking'
      aria-modal='true'
      aria-labelledby={titleId}
      onCancel={(event) => event.preventDefault()}
    >
      {children}
    </Screen>,
    document.body,
  );
}

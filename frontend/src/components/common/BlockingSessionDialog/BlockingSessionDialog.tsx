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

function focusTopDialog() {
  const top = dialogs[dialogs.length - 1];
  if (!top || top.contains(document.activeElement)) return;
  (
    top.querySelector<HTMLElement>('a[href],button:not(:disabled)') ?? top
  ).focus({ preventScroll: true });
}

function openFallback(element: HTMLDialogElement) {
  const previous = document.activeElement;
  const covered = dialogs[dialogs.length - 1];
  dialogs.push(element);
  element.setAttribute('open', '');
  focusTopDialog();
  if (covered) {
    covered.removeAttribute('open');
  } else {
    // 포커스를 먼저 옮겨야 브라우저가 배경의 aria-hidden을 무시하지 않는다.
    const restore = ['root', 'modal-root']
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null)
      .map(hideBackground);
    document.addEventListener('focusin', focusTopDialog);
    restoreBackground = () => {
      document.removeEventListener('focusin', focusTopDialog);
      restore.forEach((reset) => reset());
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }
  return () => {
    const index = dialogs.indexOf(element);
    if (index < 0) return;
    dialogs.splice(index, 1);
    element.removeAttribute('open');
    // 아래쪽 안내만 닫힌 경우 현재 안내의 포커스와 배경 잠금을 유지한다.
    if (index !== dialogs.length) return;
    const top = dialogs[dialogs.length - 1];
    if (!top) {
      const restore = restoreBackground;
      restoreBackground = undefined;
      restore?.();
      return;
    }
    top.setAttribute('open', '');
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
  useLayoutEffect(() => {
    const element = ref.current!;
    if (
      typeof element.showModal === 'function' &&
      typeof element.close === 'function'
    ) {
      element.showModal();
      return () => element.close();
    }
    return openFallback(element);
  }, []);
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

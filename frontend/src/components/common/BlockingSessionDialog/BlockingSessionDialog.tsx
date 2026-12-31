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
    // dialog API가 없는 웹뷰에서도 배경 입력란으로 포커스가 빠져나가지 않게 한다.
    const previous = document.activeElement;
    element.setAttribute('open', '');
    const focusInside = () => {
      if (!element.contains(document.activeElement)) {
        (
          element.querySelector<HTMLElement>('a[href],button:not(:disabled)') ??
          element
        ).focus();
      }
    };
    // 포커스를 먼저 옮겨야 브라우저가 배경의 aria-hidden을 무시하지 않는다.
    focusInside();
    const restoreBackground = ['root', 'modal-root']
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null)
      .map(hideBackground);
    document.addEventListener('focusin', focusInside);
    return () => {
      document.removeEventListener('focusin', focusInside);
      element.removeAttribute('open');
      restoreBackground.forEach((restore) => restore());
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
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

import { useLayoutEffect, useRef, type ReactNode } from 'react';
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
    focusInside();
    document.addEventListener('focusin', focusInside);
    return () => {
      document.removeEventListener('focusin', focusInside);
      element.removeAttribute('open');
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  return (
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
    </Screen>
  );
}

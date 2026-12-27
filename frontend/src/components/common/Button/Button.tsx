import { useState, type ButtonHTMLAttributes } from 'react';
import styled, { css } from 'styled-components';
import { radius } from '@/styles/theme/radius';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  width?: string;
  animated?: boolean;
}

const PRESS_SCALE = 0.98;
const PRESS_DURATION_MS = 90;

const PressFace = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: var(--button-padding, 0 16px);
  border-radius: inherit;
  pointer-events: none;
`;

const defaultStyles = css`
  background-color: ${({ theme }) => theme.colors.gray[900]};
  padding: 0 16px;
  transition: background-color 0.2s;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background-color: ${({ theme }) => theme.colors.gray[800]};
    }
  }

  &:disabled {
    background-color: ${({ theme }) => theme.colors.gray[500]};
  }
`;

const animatedStyles = css`
  /* 클릭 영역은 고정하고 버튼 안쪽만 축소한다. */
  padding: 0;
  background-color: transparent;

  > ${PressFace} {
    background-color: ${({ theme }) => theme.colors.gray[900]};
  }

  @media (hover: hover) {
    &:hover:not(:disabled) > ${PressFace} {
      background-color: ${({ theme }) => theme.colors.gray[800]};
    }
  }

  &:is([data-touch-pressed], [data-key-pressed], :active):not(:disabled)
    > ${PressFace} {
    background-color: ${({ theme }) => theme.colors.gray[950]};
  }

  @media (prefers-reduced-motion: no-preference) {
    &:not(:focus-visible, :disabled, [data-key-pressed]) > ${PressFace} {
      ${({ theme }) => css`
        transition:
          transform ${theme.transitions.duration.fast}
            ${theme.transitions.easing.easeOut},
          background-color ${theme.transitions.duration.fast}
            ${theme.transitions.easing.easeOut};
      `}
    }

    &:is([data-touch-pressed], :active):not(
        :focus-visible,
        :disabled,
        [data-key-pressed]
      )
      > ${PressFace} {
      transform: scale(${PRESS_SCALE});
      transition-duration: ${PRESS_DURATION_MS}ms;
    }
  }

  &:disabled > ${PressFace} {
    background-color: ${({ theme }) => theme.colors.gray[500]};
  }
`;

const StyledButton = styled.button<{ $animated: boolean; $width?: string }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: ${({ theme }) => theme.colors.base.white};
  height: 42px;
  border: none;
  border-radius: ${radius.button};
  font-size: ${({ theme }) => theme.typography.paragraph.p2.size};
  font-weight: ${({ theme }) => theme.typography.paragraph.p2.weight};
  cursor: pointer;
  width: ${({ $width }) => $width ?? 'auto'};

  ${({ $animated }) => ($animated ? animatedStyles : defaultStyles)}

  &:disabled {
    color: ${({ theme }) => theme.colors.gray[600]};
    cursor: not-allowed;
    opacity: 0.7;
  }
`;

const Button = ({
  width,
  animated = false,
  type = 'button',
  children,
  onKeyDown,
  onKeyUp,
  onBlur,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  ...rest
}: ButtonProps) => {
  // 터치 중에는 브라우저가 :active를 적용하지 않을 수 있다.
  const [touchPressed, setTouchPressed] = useState(false);
  const [keyPressed, setKeyPressed] = useState(false);
  const canAnimate = animated && !rest.disabled;

  return (
    <StyledButton
      $animated={animated}
      $width={width}
      type={type}
      {...rest}
      data-touch-pressed={canAnimate && touchPressed ? '' : undefined}
      data-key-pressed={canAnimate && keyPressed ? '' : undefined}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (
          canAnimate &&
          !event.defaultPrevented &&
          (event.key === 'Enter' || event.key === ' ')
        ) {
          setKeyPressed(true);
        }
      }}
      onKeyUp={(event) => {
        if (event.key === 'Enter' || event.key === ' ') setKeyPressed(false);
        onKeyUp?.(event);
      }}
      onBlur={(event) => {
        setKeyPressed(false);
        onBlur?.(event);
      }}
      onTouchStart={(event) => {
        if (canAnimate) setTouchPressed(true);
        onTouchStart?.(event);
      }}
      onTouchEnd={(event) => {
        setTouchPressed(false);
        onTouchEnd?.(event);
      }}
      onTouchCancel={(event) => {
        setTouchPressed(false);
        onTouchCancel?.(event);
      }}
    >
      {animated ? <PressFace>{children}</PressFace> : children}
    </StyledButton>
  );
};

export default Button;

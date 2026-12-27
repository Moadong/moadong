import { useState, type ButtonHTMLAttributes } from 'react';
import styled, { css } from 'styled-components';
import { radius } from '@/styles/theme/radius';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  width?: string;
  animated?: boolean;
}

const PRESS_SCALE = 0.98;
const PRESS_DURATION_MS = 90;

const StyledButton = styled.button<{ $animated: boolean; $width?: string }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme }) => theme.colors.gray[900]};
  color: ${({ theme }) => theme.colors.base.white};
  height: 42px;
  padding: 0 16px;
  border: none;
  border-radius: ${radius.button};
  font-size: ${({ theme }) => theme.typography.paragraph.p2.size};
  font-weight: ${({ theme }) => theme.typography.paragraph.p2.weight};
  cursor: pointer;
  transition: background-color 0.2s;
  width: ${({ $width }) => $width ?? 'auto'};

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background-color: ${({ theme }) => theme.colors.gray[800]};
    }
  }

  ${({ $animated, theme }) =>
    $animated &&
    css`
      transition:
        transform ${theme.transitions.duration.fast}
          ${theme.transitions.easing.easeOut},
        background-color ${theme.transitions.duration.fast}
          ${theme.transitions.easing.easeOut};

      &[data-touch-pressed]:not(:disabled),
      &:active:not(:disabled) {
        background-color: ${theme.colors.gray[950]};
      }

      @media (prefers-reduced-motion: no-preference) {
        &[data-touch-pressed]:not(:disabled),
        &:active:not(:disabled):not(:focus-visible) {
          transform: scale(${PRESS_SCALE});
          transition-duration: ${PRESS_DURATION_MS}ms;
        }
      }

      &:focus-visible,
      &:disabled {
        transition: none;
      }

      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    `}

  &:disabled {
    background-color: ${({ theme }) => theme.colors.gray[500]};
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
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  ...rest
}: ButtonProps) => {
  // 터치 중에는 브라우저가 :active를 적용하지 않을 수 있다.
  const [touchPressed, setTouchPressed] = useState(false);
  const canAnimate = animated && !rest.disabled;

  return (
    <StyledButton
      $animated={animated}
      $width={width}
      type={type}
      {...rest}
      data-touch-pressed={canAnimate && touchPressed ? '' : undefined}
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
      {children}
    </StyledButton>
  );
};

export default Button;

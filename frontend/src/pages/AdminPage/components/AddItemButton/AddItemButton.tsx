import type { ButtonHTMLAttributes, Ref } from 'react';
import styled from 'styled-components';
import { semanticColors } from '@/styles/theme/semanticColors';
import { setTypography, typography } from '@/styles/theme/typography';

const { bg, fg, stroke } = semanticColors;

const AddItemRoot = styled.button<{ $withIcon: boolean }>`
  display: flex;
  justify-content: center;
  align-items: center;
  box-sizing: border-box;
  min-height: 37px;
  min-width: ${({ $withIcon }) => ($withIcon ? '98px' : '136px')};
  padding: 9px 13px;
  gap: 6px;
  background: ${bg.brand};
  border: 1px solid ${stroke.brand};
  border-radius: 14px;
  cursor: pointer;
  ${setTypography(typography.button.button2)}
  color: ${fg.neutral};

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: ${bg.brandHover};
    }
  }

  &:active:not(:disabled) {
    background: ${bg.neutralSolid};
    border-color: ${bg.neutralSolid};
    color: ${fg.onDark};
  }

  &:focus-visible {
    outline: 2px solid ${stroke.focus};
    outline-offset: 2px;
  }

  &:disabled {
    background: ${bg.neutralSubtle};
    border-color: ${stroke.neutralSubtle};
    color: ${fg.neutralSubtle};
    cursor: not-allowed;
  }
`;

interface AddItemButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  withIcon?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

const AddItemButton = ({
  type = 'button',
  withIcon = false,
  children,
  ...props
}: AddItemButtonProps) => (
  <AddItemRoot $withIcon={withIcon} type={type} {...props}>
    {withIcon && (
      <svg aria-hidden='true' width='16' height='16' viewBox='0 0 16 16'>
        <path
          d='M3.75 8h8.5M8 3.75v8.5'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
        />
      </svg>
    )}
    {children}
  </AddItemRoot>
);

export default AddItemButton;

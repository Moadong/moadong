import styled, { css } from 'styled-components';
import { radius } from '@/styles/theme/radius';

const PRESS_SCALE = 0.98;
const PRESS_DURATION_MS = 90;

const surfaceStyles = css`
  padding: var(--button-padding, 0 16px);
  background-color: var(
    --button-background,
    ${({ theme }) => theme.colors.gray[900]}
  );
`;

export const PressFace = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  ${surfaceStyles}
  border-radius: inherit;
  pointer-events: none;
`;

const defaultStyles = css`
  ${surfaceStyles}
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

export const Button = styled.button<{ $animated: boolean; $width?: string }>`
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

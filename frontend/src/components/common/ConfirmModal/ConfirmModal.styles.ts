import styled, { css } from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { semanticColors } from '@/styles/theme/semanticColors';
import { setTypography, typography } from '@/styles/theme/typography';
import type { ConfirmModalAction } from './ConfirmModal';

export const Dialog = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 280px;
  border: 1px solid ${colors.gray[200]};
  border-radius: 14px;
  background: ${semanticColors.bg.default};
  overflow: hidden;
`;

export const Body = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 16px 20px 20px;
`;

export const Title = styled.p`
  ${setTypography(typography.title.title6)};
  color: ${colors.base.black};
  text-align: center;
  letter-spacing: -0.32px;
`;

export const Description = styled.p`
  ${setTypography(typography.paragraph.p5)};
  color: ${colors.gray[600]};
  text-align: center;
  letter-spacing: -0.28px;
  white-space: pre-line;
`;

export const Footer = styled.div<{ $hasDanger: boolean }>`
  display: flex;
  align-items: center;
  width: 100%;
  border-top: 1px solid ${colors.gray[200]};

  ${({ $hasDanger }) =>
    $hasDanger &&
    css`
      /* 둥근 모서리에 두 버튼의 바깥 초점선이 잘리지 않도록 한다. */
      padding: 6px 8px 8px;
      gap: 8px;

      button {
        min-height: 44px;
        background: ${semanticColors.bg.default};
      }

      button:focus-visible {
        outline: 2px solid ${semanticColors.stroke.focus};
        outline-offset: 2px;
        @media (forced-colors: active) {
          outline-color: Highlight;
        }
      }
    `}
`;

const actionColors = {
  primary: colors.primary[800],
  secondary: colors.gray[700],
  danger: semanticColors.fg.critical,
};

export const FooterButton = styled.button<{
  $variant: ConfirmModalAction['variant'];
}>`
  flex: 1;
  padding: 12px 10px;
  border: none;
  background: transparent;
  cursor: pointer;
  letter-spacing: -0.28px;
  ${({ $variant }) =>
    $variant === 'secondary'
      ? setTypography(typography.paragraph.p5)
      : setTypography(typography.button.button1)};
  color: ${({ $variant }) => actionColors[$variant]};

  & + & {
    border-left: 1px solid ${colors.gray[200]};
  }
`;

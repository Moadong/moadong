import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { radius } from '@/styles/theme/radius';
import { semanticColors } from '@/styles/theme/semanticColors';
import { spacing } from '@/styles/theme/spacing';
import { setTypography, typography } from '@/styles/theme/typography';

export const TextAreaContainer = styled.div<{ $width: string }>`
  width: ${(props) => props.$width};
  max-width: 100%;
  display: flex;
  flex-direction: column;

  ${media.tablet} {
    width: 100%;
  }
`;

export const Label = styled.label`
  font-size: 1.125rem;
  margin-bottom: 8px;
  font-weight: 600;
`;

export const TextAreaWrapper = styled.div`
  position: relative;
  display: flex;
`;

export const TextArea = styled.textarea<{
  $hasError?: boolean;
  $variant?: 'outlined' | 'filled';
}>`
  flex: 1;
  padding: 12px 36px 12px 18px;
  border: ${({ $hasError, $variant }) =>
    $variant === 'filled'
      ? 'none'
      : `1px solid ${$hasError ? 'red' : colors.gray[500]}`};
  border-radius: ${({ $variant }) => ($variant === 'filled' ? '8px' : '6px')};
  outline: none;
  font-size: 1.125rem;
  letter-spacing: 0;
  color: rgba(0, 0, 0, 0.8);
  overflow: hidden;
  resize: none;
  background-color: ${({ $variant }) =>
    $variant === 'filled' ? colors.gray[100] : 'transparent'};

  &:disabled {
    background-color: rgba(0, 0, 0, 0.05);
  }

  &::placeholder {
    color: ${colors.gray[600]};
    font-size: 16px;
    transition: color 0.25s ease;
  }
`;

export const ClearButton = styled.button`
  position: absolute;
  right: 18px;
  bottom: 12px;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;

  img {
    width: 18px;
    height: 18px;
  }

  &:hover img {
    opacity: 0.7;
  }
`;

export const CharCount = styled.span`
  display: block;
  margin-top: 4px;
  text-align: right;
  color: ${colors.gray[500]};
  font-size: 14px;
  letter-spacing: -0.96px;
`;

export const HelperText = styled.div`
  position: absolute;
  left: 0;
  top: 100%;
  font-size: 0.75rem;
  color: red;
  margin-top: 4px;
  pointer-events: none;
  white-space: nowrap;
  z-index: 1;
`;

const { fg, bg, stroke } = semanticColors;

export const SemanticContainer = styled(TextAreaContainer)`
  min-width: 0;
  color: ${fg.neutral};
`;

export const Header = styled.div<{ $hasLabel: boolean }>`
  margin-bottom: ${({ $hasLabel }) =>
    $hasLabel ? spacing.field.labelGap : spacing.field.contentGap};
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
`;

export const SemanticLabel = styled.label`
  ${setTypography(typography.etc.semibold15)}
  line-height: 22px;
  word-break: keep-all;
  overflow-wrap: anywhere;
`;

export const Count = styled.span`
  ${setTypography(typography.paragraph.p6r)}
  margin-left: auto;
  white-space: nowrap;
  color: ${fg.neutralSubtle};
`;

const getBorderColor = ({
  $disabled,
  $error,
}: {
  $disabled: boolean;
  $error?: boolean;
}) => {
  if ($disabled) return stroke.neutralSubtle;
  if ($error) return stroke.critical;
  return stroke.neutral;
};

export const Control = styled.div<{
  $disabled: boolean;
  $readOnly: boolean;
  $error?: boolean;
}>`
  display: flex;
  align-items: flex-start;

  border-radius: ${radius.field};
  background: ${({ $disabled, $readOnly }) =>
    $disabled || $readOnly ? bg.neutralSubtle : bg.default};
  border: 1px solid ${getBorderColor};
  &:focus-within {
    outline: 2px solid ${stroke.focus};
    outline-offset: 2px;
  }
`;

export const Multiline = styled.textarea`
  flex: 1;
  min-width: 0;
  resize: none;
  overflow: hidden;
  outline: none;
  border: 0;
  padding: 13px ${spacing.field.horizontalInset};
  box-sizing: border-box;
  background: transparent;
  ${setTypography(typography.paragraph.p4)}
  line-height: 1.5;
  color: ${fg.neutral};
  &::placeholder {
    color: ${fg.placeholder};
    opacity: 1;
  }
  &:disabled {
    color: ${fg.neutralSubtle};
  }
`;

export const ReadOnly = styled.span`
  margin: 13px ${spacing.field.horizontalInset} 0 0;
  ${setTypography(typography.paragraph.p5)}
  color: ${fg.neutralSecondary};
  white-space: nowrap;
`;

export const Message = styled.div<{ $error?: boolean }>`
  margin-top: ${spacing.field.contentGap};
  ${setTypography(typography.paragraph.p6r)}
  color: ${({ $error }) => ($error ? fg.critical : fg.neutralSubtle)};
  word-break: keep-all;
  overflow-wrap: anywhere;
`;

export const ClearAction = styled.button`
  margin: 13px ${spacing.field.horizontalInset} 0 0;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  cursor: pointer;
  background: transparent;
  border: none;

  &:focus-visible {
    outline: 2px solid ${stroke.focus};
  }
`;

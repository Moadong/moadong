import styled, { css } from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { radius } from '@/styles/theme/radius';
import { semanticColors } from '@/styles/theme/semanticColors';
import { spacing } from '@/styles/theme/spacing';
import { setTypography, typography } from '@/styles/theme/typography';

const INPUT_RIGHT_PADDING = {
  password: '50px',
  text: '40px',
  none: '18px',
} as const;

const BORDER_ERROR = colors.primary[900];
const BORDER_SUCCESS = colors.accent[2][950];
const BORDER_FOCUS = '#007bff';

const InputContainer = styled.div<{ $width: string }>`
  position: relative;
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

export const InputWrapper = styled.div`
  position: relative;
  display: flex;
`;

export const Input = styled.input<{
  $hasError?: boolean;
  readOnly?: boolean;
  $isSuccess?: boolean;
  $variant?: 'text' | 'password' | 'none';
}>`
  flex: 1;
  height: 45px;
  padding: 12px ${({ $variant }) => INPUT_RIGHT_PADDING[$variant ?? 'none']}
    12px 18px;
  border: 1px solid
    ${({ $hasError, $isSuccess }) =>
      $hasError
        ? BORDER_ERROR
        : $isSuccess
          ? BORDER_SUCCESS
          : colors.gray[500]};
  background-color: transparent;
  border-radius: 6px;
  outline: none;
  font-size: 1.125rem;
  letter-spacing: 0;
  color: rgba(0, 0, 0, 0.8);
  ${({ readOnly }) => readOnly && 'cursor: pointer;'}
  transition: background 0.2s;

  :hover {
    ${({ readOnly }) => readOnly && 'cursor: pointer;'}
  }

  :focus {
    outline: none;
    box-shadow: 0 0 3px;
    border-color: ${({ $hasError, $isSuccess, readOnly }) =>
      readOnly
        ? colors.gray[500]
        : $hasError
          ? BORDER_ERROR
          : $isSuccess
            ? BORDER_SUCCESS
            : BORDER_FOCUS};
    ${({ readOnly }) => readOnly && 'cursor: pointer;'}
  }

  &:disabled {
    background-color: rgba(0, 0, 0, 0.05);
  }

  &::placeholder {
    color: ${colors.gray[600]};
    font-size: 16px;
    transition: color 0.25s ease;
  }

  &:focus::placeholder {
    color: transparent;
  }

  ${media.mobile} {
    width: 100%;
  }
`;

export const ClearButton = styled.button`
  position: absolute;
  right: 18px;
  top: 13px;
  bottom: 13px;
  background: none;
  border: none;
  cursor: pointer;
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

export const ToggleButton = styled.button`
  position: absolute;
  right: 18px;
  top: 50%;
  transform: translateY(-50%);
  background: none;
  border: none;
  cursor: pointer;
  color: ${colors.gray[600]};
`;

export const CharCount = styled.span`
  display: block;
  margin-top: 4px;
  text-align: right;
  color: ${colors.gray[500]};
  font-size: 14px;
  letter-spacing: -0.96px;
`;

export const HelperText = styled.div<{ $isError?: boolean }>`
  position: absolute;
  left: 0;
  top: 100%;
  font-size: 0.75rem;
  color: ${({ $isError }) => ($isError ? BORDER_ERROR : BORDER_SUCCESS)};
  margin-top: 4px;
  pointer-events: none;
  white-space: nowrap;
  z-index: 1;
`;

const { fg, bg, stroke } = semanticColors;

export const ReadOnlyText = styled.span`
  color: ${fg.neutralSecondary};
  ${setTypography(typography.paragraph.p5)}
  white-space: nowrap;
  padding-right: ${spacing.field.horizontalInset};
`;

interface SemanticState {
  $disabled?: boolean;
  $readOnly?: boolean;
  $error?: boolean;
}

const getBorderColor = ({ $disabled, $error }: SemanticState) => {
  if ($disabled) return stroke.neutralSubtle;
  if ($error) return stroke.critical;
  return stroke.neutral;
};

const semanticStyles = css<SemanticState>`
  min-width: 0;
  color: ${fg.neutral};

  ${Label} {
    ${setTypography(typography.etc.semibold15)}
    margin: 0 0 ${spacing.field.labelGap};
    line-height: 22px;
    word-break: keep-all;
    overflow-wrap: anywhere;
  }

  ${InputWrapper} {
    align-items: center;

    min-height: 48px;
    border: 1px solid ${getBorderColor};
    border-radius: ${radius.field};
    background: ${({ $disabled, $readOnly }) =>
      $disabled || $readOnly ? bg.neutralSubtle : bg.default};

    &:focus-within {
      outline: 2px solid ${stroke.focus};
      outline-offset: 2px;
    }
  }

  ${Input} {
    ${setTypography(typography.paragraph.p4)}
    min-width: 0;
    align-self: stretch;
    height: auto;
    padding: 0 10px 0 ${spacing.field.horizontalInset};
    &:last-child {
      padding-right: ${spacing.field.horizontalInset};
    }
    border: none;
    border-radius: 0;
    background: transparent;
    color: ${fg.neutral};
    cursor: text;
    &:disabled {
      color: ${fg.neutralSubtle};
      cursor: not-allowed;
    }
    &::placeholder,
    &:focus::placeholder {
      color: ${fg.placeholder};
      opacity: 1;
    }
  }

  ${ClearButton}, ${ToggleButton} {
    position: static;
    transform: none;
    align-self: stretch;
    padding-right: ${spacing.field.horizontalInset};
    min-height: 44px;
    min-width: 24px;
    flex-shrink: 0;
    color: ${fg.neutralSecondary};
    ${setTypography(typography.paragraph.p5)}
    &:focus-visible {
      outline: 2px solid ${stroke.focus};
    }
  }

  ${HelperText}, ${CharCount} {
    position: static;
    margin: ${spacing.field.contentGap} 0 0;
    white-space: normal;
    word-break: keep-all;
    overflow-wrap: anywhere;
    color: ${fg.neutralSubtle};
    ${setTypography(typography.paragraph.p6r)}
  }

  ${HelperText} {
    color: ${({ $error }) => ($error ? fg.critical : fg.neutralSubtle)};
  }
`;

export const Container = styled(InputContainer)<
  SemanticState & { $semantic: boolean }
>`
  ${({ $semantic, $width }) =>
    $semantic &&
    css`
      /* 작은 화면에서도 지정한 너비를 유지하고 max-width로 부모 폭을 넘지 않게 한다. */
      width: ${$width};
      ${semanticStyles}
    `}
`;

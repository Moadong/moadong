import styled from 'styled-components';
import { TAG_COLORS } from '@/styles/clubTags';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Desktop = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
`;

export const Label = styled.p`
  font-size: 1.125rem;
  font-weight: 600;
`;

export const Option = styled.label<{ $selected: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  min-height: 32px;
  border-radius: 4px;
  cursor: pointer;
  background: ${({ $selected }) =>
    $selected ? TAG_COLORS['중동'] : colors.gray[200]};
  color: ${colors.gray[900]};
  ${setTypography(typography.button.button1)}

  ${media.tablet} {
    min-height: 44px;
    padding: 8px 12px;
    border-radius: 8px;
  }

  input {
    width: 16px;
    height: 16px;
    accent-color: ${colors.gray[900]};
    cursor: pointer;
  }

  &:focus-within {
    outline: 2px solid ${colors.gray[800]};
    outline-offset: 2px;
  }
`;

export const Current = styled.span`
  overflow-wrap: anywhere;
  ${setTypography(typography.button.button1)}
`;

export const Hint = styled.p`
  color: ${colors.gray[750]};
  ${setTypography(typography.etc.medium12)}
`;

export const Row = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
`;

export const Cancel = styled.button`
  padding: 0 8px;
  min-height: 32px;
  color: ${colors.gray[750]};
  text-decoration: underline;
  cursor: pointer;
  ${setTypography(typography.button.button1)}

  ${media.tablet} {
    min-height: 44px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid ${colors.gray[800]};
    outline-offset: 2px;
  }
`;

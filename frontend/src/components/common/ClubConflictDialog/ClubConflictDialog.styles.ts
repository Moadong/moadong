import styled from 'styled-components';
import Button from '@/components/common/Button/Button';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Panel = styled.section`
  width: min(440px, 92vw);
  max-height: 85dvh;
  overflow: auto;
  padding: 20px;
  background: ${colors.base.white};
  color: ${colors.gray[700]};
  border-radius: 14px;
  ${setTypography(typography.paragraph.p5)};
`;

export const Title = styled.h2`
  ${setTypography(typography.title.title6)};
  color: ${colors.base.black};
`;

export const Guide = styled.p`
  margin: 6px 0;
`;

export const Label = styled.h3`
  margin-top: 16px;
`;

export const Value = styled.pre`
  font: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  padding: 10px;
  background: ${colors.gray[100]};
  border-radius: 8px;
  max-height: 20dvh;
  overflow: auto;
`;

export const Actions = styled.footer`
  display: flex;
  margin-top: 12px;
  gap: 8px;
`;

export const Choice = styled(Button)<{ $choice: 'latest' | 'mine' }>`
  flex: 1;
  --button-padding: 0 4px;
  --button-background: ${colors.gray[100]};
  color: ${({ $choice }) =>
    $choice === 'mine' ? colors.primary[800] : colors.gray[700]};
  ${setTypography(typography.button.button1)};

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background-color: ${colors.gray[200]};
    }
  }
`;

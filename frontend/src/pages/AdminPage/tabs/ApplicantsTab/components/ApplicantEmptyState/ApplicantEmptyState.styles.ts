import styled from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 36px 20px;
`;

export const EmptyLabel = styled.span`
  ${setTypography(typography.paragraph.p2)}
  color: ${colors.gray[800]};
`;

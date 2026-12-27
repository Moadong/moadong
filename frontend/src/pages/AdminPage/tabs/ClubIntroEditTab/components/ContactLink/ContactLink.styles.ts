import styled from 'styled-components';
import { semanticColors } from '@/styles/theme/semanticColors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Link = styled.a`
  align-self: flex-end;
  color: ${semanticColors.fg.neutralSecondary};
  padding: 8px 0;
  text-underline-offset: 3px;
  ${setTypography(typography.paragraph.p5)}
`;

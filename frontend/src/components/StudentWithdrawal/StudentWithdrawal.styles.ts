import styled from 'styled-components';
import Button from '@/components/common/Button/Button';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Page = styled.main`
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  padding: 72px 20px calc(40px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 28px;
  color: ${colors.gray[950]};
  word-break: keep-all;
  overflow-wrap: anywhere;
  ${setTypography(typography.paragraph.p6r)}

  ${media.tablet} {
    padding-top: 32px;
    gap: 24px;
  }

  h1 {
    ${setTypography(typography.title.title3)}
    margin-bottom: 10px;
  }

  h2 {
    ${setTypography(typography.title.title6)}
  }

  p,
  li {
    color: ${colors.gray[800]};
  }

  > a {
    align-self: center;
    padding: 10px 14px;
    color: ${colors.gray[750]};
    text-underline-offset: 4px;
  }
`;

export const Details = styled.section`
  background: ${colors.gray[100]};
  padding: 20px;
  border-radius: 16px;

  h2 {
    margin-bottom: 8px;
  }

  ul {
    padding-left: 18px;
    margin-bottom: 20px;
  }

  p + h2 {
    margin-top: 20px;
  }

  li + li {
    margin-top: 4px;
  }
`;

export const Actions = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;

  h2 + p {
    margin-top: -6px;
  }

  p {
    margin-bottom: 4px;
  }
`;

export const Error = styled.div`
  color: ${colors.red[700]};
`;

export const DeleteButton = styled(Button)`
  height: 48px;
  border-radius: 12px;
  --button-background: ${colors.red[700]};
  &:hover:not(:disabled) {
    background-color: ${colors.red[700]};
    filter: brightness(0.9);
  }
`;

export const CancelButton = styled(Button)`
  height: 48px;
  border-radius: 12px;
  color: ${colors.gray[950]};
  --button-background: ${colors.gray[100]};
  &:hover:not(:disabled) {
    background-color: ${colors.gray[200]};
  }
`;

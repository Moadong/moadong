import styled from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Page = styled.main`
  min-height: 100dvh;
  padding: 40px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  word-break: keep-all;

  h1 {
    ${setTypography(typography.title.title3)}
    margin: 32px 0 10px;
    color: ${colors.base.black};
  }

  p {
    line-height: 1.55;
    color: ${colors.gray[800]};
    margin-bottom: 28px;
  }

  a:last-child {
    margin-top: 24px;
    padding: 12px;
    color: ${colors.gray[750]};
    text-decoration: underline;
    text-underline-offset: 4px;
  }
`;

export const Action = styled.a`
  ${setTypography(typography.title.title6)}
  text-decoration: none;
  width: min(100%, 340px);
  border-radius: 12px;
  background: ${colors.primary[900]};
  color: ${colors.base.white};
  padding: 15px 0;
`;

export const Store = styled(Action)`
  margin-top: 10px;
  background: ${colors.gray[100]};
  color: ${colors.base.black};
`;

export const Qr = styled.div`
  display: flex;
  padding: 22px;
  background: ${colors.base.white};
  border: 1px solid ${colors.gray[300]};
  border-radius: 18px;
`;

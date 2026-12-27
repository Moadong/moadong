import styled from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';
import { CHALKBOARD } from '../constants/clubTypeColors';

export const Page = styled.main`
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 48px 20px 40px;

  @media (max-height: 700px) {
    gap: 12px;
    padding-block: 16px;
  }
`;

export const Eyebrow = styled.p`
  margin: 0;
  color: ${colors.gray[750]};
  ${setTypography(typography.paragraph.p5)};
`;

export const ResultCard = styled.section<{ $accent: string }>`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 24px 20px;
  border: 2px solid ${({ $accent }) => $accent};
  border-radius: 20px;
  background: ${colors.base.white};
`;

export const Portrait = styled.div`
  display: grid;
  place-items: center;
  height: 200px;
  margin-bottom: 8px;
  border: 8px solid ${CHALKBOARD.frame};
  border-radius: 12px;
  background:
    radial-gradient(ellipse at 30% 30%, ${CHALKBOARD.dust} 0%, transparent 55%),
    ${CHALKBOARD.board};
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.35);

  @media (max-height: 700px) {
    height: 152px;
    svg {
      width: 132px;
      height: 132px;
    }
  }
`;

export const ResultName = styled.h1`
  word-break: keep-all;
  margin: 0 0 4px;
  color: ${colors.gray[950]};
  ${setTypography(typography.title.title4)};
`;

export const ResultLine = styled.p`
  word-break: keep-all;
  margin: 0;
  color: ${colors.gray[800]};
  ${setTypography(typography.paragraph.p6r)};
`;

export const Tags = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
`;

export const Hashtag = styled.span<{ $accent: string }>`
  /* color-mix를 지원하지 않는 브라우저에서는 회색으로 표시한다. */
  color: ${colors.gray[900]};
  color: color-mix(
    in srgb,
    ${({ $accent }) => $accent} 55%,
    ${colors.base.black}
  );
  ${setTypography(typography.paragraph.p5)};
`;

export const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

export const SectionTitle = styled.h2`
  margin: 0;
  color: ${colors.gray[950]};
  ${setTypography(typography.title.title6)};
`;

export const Actions = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

export const PrimaryButton = styled.button`
  padding: 14px;
  border: none;
  border-radius: 12px;
  background: ${colors.primary[900]};
  color: ${colors.gray[950]};
  cursor: pointer;
  ${setTypography(typography.title.title6)};
`;

export const SecondaryButton = styled.button`
  padding: 14px;
  border: 1px solid ${colors.gray[400]};
  border-radius: 12px;
  background: ${colors.base.white};
  color: ${colors.gray[900]};
  cursor: pointer;
  ${setTypography(typography.title.title6)};
`;

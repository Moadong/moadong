import styled from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';
import { CHALKBOARD } from './clubTypeColors';

export const Page = styled.main`
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 48px 20px 40px;
`;

export const Eyebrow = styled.p`
  margin: 0;
  color: ${colors.gray[700]};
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
`;

export const SubBadge = styled.span`
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: ${CHALKBOARD.board};
`;

export const ResultName = styled.h1`
  margin: 0 0 4px;
  color: ${colors.gray[950]};
  ${setTypography(typography.title.title4)};
`;

export const ResultLine = styled.p`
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
  color: ${({ $accent }) => $accent};
  ${setTypography(typography.paragraph.p5)};
`;

export const SubType = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin: 8px 0 0;
  border: none;
  border-top: 1px solid ${colors.gray[250]};
  background: none;
  text-align: left;
  cursor: pointer;
  padding: 12px 0 0;
  color: ${colors.gray[800]};
  ${setTypography(typography.paragraph.p6)};
`;

export const SubText = styled.span`
  flex: 1;
`;

export const SubMore = styled.span`
  flex-shrink: 0;
  color: ${colors.gray[600]};
  text-decoration: underline;
  text-underline-offset: 3px;
  ${setTypography(typography.paragraph.p7)};
`;

export const SheetBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 80vh;
  padding: 24px 20px 28px;
  overflow-y: auto;

  /* 태그 바로 아래 추천 묶음이 붙어 보이지 않게 띄운다 */
  > section {
    margin-top: 16px;
  }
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
  margin-top: auto;
`;

export const PrimaryButton = styled.button`
  padding: 14px;
  border: none;
  border-radius: 12px;
  background: ${colors.primary[900]};
  color: ${colors.base.white};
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

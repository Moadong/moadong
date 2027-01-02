import styled, { keyframes } from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Page = styled.main`
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 12px 20px 40px;
  /* 캐릭터 뒤에만 점무늬를 깔고 글이 시작되는 곳에서 흐려진다 */
  background:
    linear-gradient(transparent 130px, ${colors.base.white} 200px),
    radial-gradient(${colors.primary[600]} 1.6px, transparent 1.8px) 0 0 / 13px
      13px;
`;

export const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 40px;
`;

export const Eyebrow = styled.p`
  margin: 0;
  color: ${colors.gray[950]};
  ${setTypography(typography.button.button1)};
`;

export const Actions = styled.div`
  display: flex;
  gap: 8px;
`;

/** 이 화면에서 먼저 권하는 행동은 동아리 보기라 공유와 저장은 테두리만 둔다 */
export const IconButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 40px;
  height: 40px;
  padding: 0 11px;
  border: 1px solid ${colors.gray[400]};
  border-radius: 20px;
  background: ${colors.base.white};
  color: ${colors.gray[950]};
  cursor: pointer;
  ${setTypography(typography.button.button1)};

  &:disabled {
    opacity: 0.5;
  }
`;

export const Icon = styled.svg`
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
`;

export const Profile = styled.section`
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: -14px;
  text-align: center;
`;

const appear = keyframes`
  from { opacity: 0; transform: scale(0.92); }
  to { opacity: 1; transform: scale(1); }
`;

export const Portrait = styled.img`
  animation: ${appear} 0.5s ease-out both;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

export const ResultName = styled.h1`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  margin: -6px 0 4px;
  word-break: keep-all;
`;

export const Modifier = styled.span`
  padding: 4px 12px;
  border-radius: 16px;
  background: ${colors.base.black};
  color: ${colors.base.white};
  ${setTypography(typography.button.button1)};
`;

export const TypeName = styled.span`
  color: ${colors.primary[900]};
  ${setTypography(typography.etc.bold36)};
  font-weight: 900;
  line-height: 1.25;
`;

export const ResultLine = styled.p`
  word-break: keep-all;
  margin: 0;
  color: ${colors.gray[800]};
  ${setTypography(typography.paragraph.p6r)};
`;

export const ProfileLine = styled(ResultLine)`
  text-wrap: balance;

  & + & {
    color: ${colors.gray[950]};
    font-weight: 700;
  }
`;

export const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

export const SectionTitle = styled.h2`
  margin: 0;
  color: ${colors.gray[950]};
  ${setTypography(typography.etc.bold18)};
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

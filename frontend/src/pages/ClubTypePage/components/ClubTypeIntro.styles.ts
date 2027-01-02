import styled from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Page = styled.main`
  min-height: 100dvh;
  background:
    radial-gradient(${colors.primary[800]} 1.6px, transparent 1.8px) 0 0 / 13px
      13px,
    ${colors.primary[900]};
`;

export const Content = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 28px 20px 24px;
  color: ${colors.gray[950]};
  text-align: center;
  word-break: keep-all;

  @media (max-height: 620px) {
    padding-block: 16px;
  }
`;

export const Note = styled.p`
  margin: auto 0 0;
  padding: 5px 14px;
  border-radius: 16px;
  background: ${colors.base.black};
  color: ${colors.base.white};
  ${setTypography(typography.button.button1)};
`;

export const Headline = styled.h1`
  margin: 10px 0 0;
  font-size: clamp(38px, 11.8vw, 46px);
  font-weight: 900;
  line-height: 1.12;
  letter-spacing: -0.045em;
`;

export const Highlight = styled.span`
  display: block;
  color: ${colors.base.white};
`;

/** 화면이 낮으면 캐릭터부터 줄여 시작 버튼이 첫 화면에 남게 한다 */
export const Crew = styled.img`
  width: auto;
  max-width: 100%;
  height: 280px; /* dvh를 모르는 브라우저용 */
  height: clamp(150px, calc(100dvh - 370px), 340px);
  margin: 12px 0;
  object-fit: contain;
`;

export const Lede = styled.p`
  margin: 0 0 20px;
  ${setTypography(typography.paragraph.p3)};
`;

export const StartButton = styled.button`
  width: 100%;
  margin-top: auto;
  padding: 16px;
  border: none;
  border-radius: 16px;
  background: ${colors.base.white};
  color: ${colors.gray[950]};
  cursor: pointer;
  ${setTypography(typography.etc.bold18)};

  &:active {
    background: ${colors.primary[500]};
  }

  &:focus-visible {
    outline: 3px solid ${colors.base.black};
    outline-offset: 2px;
  }
`;

export const Hint = styled.p`
  margin: 10px 0 0;
  ${setTypography(typography.paragraph.p5)};
`;

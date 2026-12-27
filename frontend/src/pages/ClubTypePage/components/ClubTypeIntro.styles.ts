import styled, { css, keyframes } from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';
import { CHALKBOARD } from '../constants/clubTypeColors';

// 분필로 그리는 한 번의 등장 동작. 그 외에는 움직이지 않는다.
const draw = keyframes`
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
`;

const reducedMotion = css`
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

export const Page = styled.main`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 28px 16px 32px;

  @media (max-height: 700px) {
    gap: 10px;
    padding-block: 12px;
  }
`;

export const Board = styled.section`
  position: relative;
  width: 100%;
  height: min(640px, calc(100dvh - 150px));
  min-height: 390px;
  padding: 0 20px;
  border: 12px solid ${CHALKBOARD.frame};
  border-bottom-width: 0;
  border-radius: 10px 10px 0 0;
  box-shadow:
    inset 0 0 0 2px ${CHALKBOARD.frameDark},
    inset 0 0 60px rgba(0, 0, 0, 0.35);
  background:
    radial-gradient(ellipse at 30% 25%, ${CHALKBOARD.dust} 0%, transparent 45%),
    radial-gradient(ellipse at 75% 70%, ${CHALKBOARD.dust} 0%, transparent 40%),
    ${CHALKBOARD.board};
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
`;

export const Note = styled.p`
  position: absolute;
  top: min(18%, calc(50% - 132px));
  left: 18px;
  margin: 0;
  padding: 6px 10px 8px;
  background: ${CHALKBOARD.chalkYellow};
  color: ${colors.gray[950]};
  transform: rotate(-6deg);
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.3);
  ${setTypography(typography.button.button1)};
`;

export const FilterDefs = styled.svg`
  position: absolute;
  width: 0;
  height: 0;
`;

export const Doodle = styled.svg<{
  $top: number;
  $left: number;
  $size: number;
  $rotate: number;
  $color: string;
  $delay: number;
}>`
  position: absolute;
  top: ${({ $top }) => $top}%;
  left: ${({ $left }) => $left}%;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  overflow: visible;
  transform: rotate(${({ $rotate }) => $rotate}deg);
  filter: url(#chalk-texture);
  opacity: 0.92;

  * {
    fill: none;
    stroke: ${({ $color }) => $color};
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 1;
    animation: ${draw} 0.6s ease-out ${({ $delay }) => $delay}ms both;
    ${reducedMotion};
  }
`;

export const Headline = styled.h1`
  position: relative;
  display: flex;
  flex-direction: column;
  align-self: flex-start;
  margin: 0 0 14px;
  color: ${CHALKBOARD.chalk};
  font-size: clamp(34px, 10.6vw, 40px);
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: -0.02em;
  /* 분필 글씨처럼 가장자리를 살짝 번지게 한다 */
  text-shadow:
    0 0 1px ${CHALKBOARD.chalk},
    1px 1px 0 rgba(244, 241, 230, 0.25);
`;

export const HeadlineLine = styled.span<{ $tilt?: boolean }>`
  display: block;
  ${({ $tilt }) =>
    $tilt &&
    css`
      color: ${CHALKBOARD.chalkYellow};
      transform: rotate(-2deg) translateX(6px);
    `}
`;

export const Scribble = styled.svg`
  width: 220px;
  height: 16px;
  margin-top: 2px;

  path {
    fill: none;
    stroke: ${CHALKBOARD.chalkPink};
    stroke-width: 4;
    stroke-linecap: round;
    opacity: 0.9;
  }
`;

export const Lede = styled.p`
  align-self: flex-start;
  margin: 0;
  word-break: keep-all;
  color: ${CHALKBOARD.chalkBlue};
  ${setTypography(typography.paragraph.p3)};
`;

export const Ledge = styled.div`
  position: absolute;
  left: -12px;
  right: -12px;
  bottom: 0;
  height: 14px;
  background: ${CHALKBOARD.frame};
  box-shadow: inset 0 -3px 0 ${CHALKBOARD.frameDark};
`;

export const ChalkPiece = styled.span<{ $color: string; $right: number }>`
  position: absolute;
  bottom: 10px;
  right: ${({ $right }) => $right}px;
  width: 22px;
  height: 7px;
  border-radius: 3px;
  background: ${({ $color }) => $color};
  transform: rotate(-6deg);
`;

export const StartButton = styled.button`
  width: 100%;
  margin-top: 8px;
  padding: 16px;
  border: 3px solid ${colors.gray[950]};
  border-radius: 14px;
  background: ${colors.primary[900]};
  color: ${colors.gray[950]};
  box-shadow: 0 5px 0 ${colors.gray[950]};
  cursor: pointer;
  ${setTypography(typography.title.title5)};

  &:active {
    transform: translateY(4px);
    box-shadow: 0 1px 0 ${colors.gray[950]};
  }

  &:focus-visible {
    outline: 3px solid ${colors.accent[1][950]};
    outline-offset: 3px;
  }
`;

export const Hint = styled.p`
  margin: 0;
  color: ${colors.gray[750]};
  ${setTypography(typography.paragraph.p6)};
`;

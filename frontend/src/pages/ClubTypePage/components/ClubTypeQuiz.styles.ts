import styled, { css, keyframes } from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';
import { CHALKBOARD } from '../constants/clubTypeColors';

// 새 문항이 칠판에 적히는 한 번의 등장. 그 외에는 움직이지 않는다.
const write = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
`;

// 사인펜으로 칸을 칠하는 느낌
const fill = keyframes`
  from { transform: scale(0.6); }
  to { transform: scale(1); }
`;

export const Page = styled.main`
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 28px 16px 32px;

  @media (max-height: 700px) {
    gap: 8px;
    padding-block: 10px;
  }
`;

export const Board = styled.section`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 200px;
  padding: 18px 20px 34px;
  border: 10px solid ${CHALKBOARD.frame};
  border-bottom-width: 0;
  border-radius: 10px 10px 0 0;
  box-shadow:
    inset 0 0 0 2px ${CHALKBOARD.frameDark},
    inset 0 0 50px rgba(0, 0, 0, 0.35);
  background:
    radial-gradient(ellipse at 25% 30%, ${CHALKBOARD.dust} 0%, transparent 50%),
    ${CHALKBOARD.board};

  @media (max-height: 700px) {
    min-height: 0;
    padding: 12px 14px 24px;
    gap: 10px;
  }
`;

export const BoardTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

export const QuestionNumber = styled.span`
  color: ${CHALKBOARD.chalkYellow};
  font-size: 26px;
  font-weight: 800;
  line-height: 1;
`;

export const Dots = styled.span`
  display: flex;
  gap: 5px;
`;

export const Dot = styled.span<{ $state: 'done' | 'now' | 'todo' }>`
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1.5px solid ${CHALKBOARD.chalk};
  opacity: 0.45;

  ${({ $state }) =>
    $state === 'done' &&
    css`
      background: ${CHALKBOARD.chalk};
      opacity: 0.85;
    `}

  ${({ $state }) =>
    $state === 'now' &&
    css`
      border-color: ${CHALKBOARD.chalkYellow};
      background: ${CHALKBOARD.chalkYellow};
      opacity: 1;
    `}
`;

export const Question = styled.h1`
  margin: 0;
  color: ${CHALKBOARD.chalk};
  font-size: clamp(20px, 6.25vw, 24px);
  word-break: keep-all;
  overflow-wrap: anywhere;
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: -0.02em;
  text-shadow: 0 0 1px ${CHALKBOARD.chalk};
  animation: ${write} 0.3s ease-out both;

  /* 문항이 바뀔 때 코드로 옮긴 포커스라 테두리를 그리지 않는다 */
  &:focus {
    outline: none;
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

export const Ledge = styled.div`
  position: absolute;
  left: -10px;
  right: -10px;
  bottom: 0;
  height: 12px;
  background: ${CHALKBOARD.frame};
  box-shadow: inset 0 -3px 0 ${CHALKBOARD.frameDark};
`;

export const Sheet = styled.section`
  padding: 10px 10px 12px;
  border-radius: 4px;
  background: ${CHALKBOARD.omrPaper};
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.08);
`;

/** 카드 위쪽 가장자리의 검은 타이밍 마크. 판독기가 줄을 맞추는 표시라 OMR 카드임을 바로 알아보게 한다 */
export const TimingMarks = styled.div`
  height: 9px;
  margin: 0 4px 8px;
  background: repeating-linear-gradient(
    90deg,
    ${CHALKBOARD.omrMark} 0 5px,
    transparent 5px 14px
  );
`;

export const SheetFrame = styled.div`
  border: 1.5px solid ${CHALKBOARD.omrLine};
`;

export const SheetHeader = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 8px 14px;
  border-bottom: 1.5px solid ${CHALKBOARD.omrLine};
  background: ${CHALKBOARD.omrLineSoft};
  color: ${CHALKBOARD.omrLine};
  ${setTypography(typography.button.button1)};
`;

export const SheetNote = styled.span`
  ${setTypography(typography.paragraph.p7)};
`;

export const Options = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;

  li + li {
    border-top: 1px solid ${CHALKBOARD.omrLine};
  }
`;

export const Option = styled.button`
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 16px 14px;
  border: none;
  background: none;
  color: ${colors.gray[950]};
  text-align: left;
  word-break: keep-all;
  overflow-wrap: anywhere;
  cursor: pointer;
  ${setTypography(typography.paragraph.p3)};

  &:focus-visible {
    outline: 3px solid ${colors.accent[1][950]};
    outline-offset: -3px;
  }

  @media (max-height: 700px) {
    padding: 8px 10px;
    gap: 10px;
  }
`;

/** OMR 칸. 세로로 긴 타원에 번호가 빨간 잉크로 인쇄돼 있다 */
export const Bubble = styled.span<{ $marked: boolean }>`
  position: relative;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 20px;
  height: 30px;
  border: 1.5px solid ${CHALKBOARD.omrBubble};
  border-radius: 10px;
  color: ${CHALKBOARD.omrBubble};
  font-size: 12px;
  font-weight: 700;

  &::after {
    content: '';
    position: absolute;
    inset: 2px;
    border-radius: 8px;
    background: ${colors.gray[950]};
    transform: scale(0);
  }

  ${({ $marked }) =>
    $marked &&
    css`
      &::after {
        transform: scale(1);
        animation: ${fill} 0.18s ease-out;

        @media (prefers-reduced-motion: reduce) {
          animation: none;
        }
      }
    `}
`;

export const BackButton = styled.button`
  align-self: flex-start;
  min-height: 44px;
  padding: 4px 8px;
  border: none;
  background: none;
  color: ${colors.gray[800]};
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
  ${setTypography(typography.paragraph.p6)};

  &:disabled {
    opacity: 0.4;
    cursor: default;
  }
`;

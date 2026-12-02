import styled, { css } from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';
import { CHALKBOARD } from '../clubTypeColors';

export const Closet = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

export const Title = styled.h2`
  margin: 0;
  color: ${colors.gray[950]};
  ${setTypography(typography.title.title6)};
`;

export const Slots = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;

  > li {
    display: flex;
  }
`;

const slotBase = css`
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px 6px;
  border-radius: 12px;
  text-align: center;
`;

export const Slot = styled.button<{ $accent: string }>`
  ${slotBase};
  border: 2px solid ${colors.gray[300]};
  background: ${colors.base.white};
  cursor: pointer;
  transition: border-color 0.2s ease-out;

  &[aria-pressed='true'] {
    border-color: ${({ $accent }) => $accent};
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const LockedSlot = styled.div`
  ${slotBase};
  border: 2px dashed ${colors.gray[400]};
  background: ${colors.gray[100]};
`;

export const IconCircle = styled.span<{ $isLocked?: boolean }>`
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: ${CHALKBOARD.board};
  opacity: ${({ $isLocked }) => ($isLocked ? 0.55 : 1)};
`;

export const Name = styled.span`
  color: ${colors.gray[900]};
  ${setTypography(typography.paragraph.p5)};
`;

export const Hint = styled.span`
  color: ${colors.gray[700]};
  word-break: keep-all;
  ${setTypography(typography.paragraph.p7)};
`;

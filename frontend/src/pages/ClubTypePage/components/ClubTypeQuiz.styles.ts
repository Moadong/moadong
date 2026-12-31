import styled, { keyframes } from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

// 새 문항이 나타나는 한 번의 등장. 그 외에는 움직이지 않는다.
const appear = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
`;

export const Page = styled.main`
  display: flex;
  flex-direction: column;
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 20px 20px 24px;
  background: ${colors.base.white};
`;

export const Progress = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  color: ${colors.gray[950]};
  ${setTypography(typography.button.button1)};
`;

export const Track = styled.span`
  flex: 1;
  height: 8px;
  overflow: hidden;
  border-radius: 8px;
  background: ${colors.primary[500]};
`;

export const Bar = styled.span<{ $ratio: number }>`
  display: block;
  width: ${({ $ratio }) => $ratio * 100}%;
  height: 100%;
  border-radius: 8px;
  background: ${colors.primary[900]};
`;

export const Question = styled.h1`
  margin: 28px 0 24px;
  color: ${colors.gray[950]};
  font-size: clamp(22px, 6.6vw, 26px);
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: -0.03em;
  word-break: keep-all;
  overflow-wrap: anywhere;
  text-wrap: balance;
  animation: ${appear} 0.3s ease-out both;

  /* 문항이 바뀔 때 코드로 옮긴 포커스라 테두리를 그리지 않는다 */
  &:focus {
    outline: none;
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }

  @media (max-height: 620px) {
    margin: 16px 0;
  }
`;

export const Options = styled.ol`
  display: grid;
  gap: 10px;
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
`;

export const OptionNumber = styled.span`
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: ${colors.gray[100]};
  color: ${colors.gray[750]};
  ${setTypography(typography.button.button1)};
`;

export const Option = styled.button`
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 66px;
  padding: 10px 16px;
  border: none;
  border-radius: 18px;
  /* 고를 때 테두리가 굵어져도 글자가 밀리지 않게 안쪽 그림자로 그린다 */
  box-shadow: inset 0 0 0 1.5px ${colors.gray[400]};
  background: ${colors.base.white};
  color: ${colors.gray[950]};
  text-align: left;
  word-break: keep-all;
  overflow-wrap: anywhere;
  cursor: pointer;
  ${setTypography(typography.paragraph.p2)};

  &[aria-pressed='true'] {
    box-shadow: inset 0 0 0 2.5px ${colors.primary[900]};
    background: ${colors.primary[500]};

    ${OptionNumber} {
      background: ${colors.primary[900]};
      color: ${colors.gray[950]};
    }
  }

  &:focus-visible {
    outline: 3px solid ${colors.base.black};
    outline-offset: 2px;
  }

  @media (max-height: 620px) {
    min-height: 56px;
  }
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

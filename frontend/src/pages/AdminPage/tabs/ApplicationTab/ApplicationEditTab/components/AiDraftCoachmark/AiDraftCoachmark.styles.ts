import styled from 'styled-components';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Coachmark = styled.div`
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  width: 280px;
  padding: 16px;
  border-radius: 10px;
  background-color: ${colors.gray[900]};
  color: ${colors.base.white};
  box-shadow: 0 4px 12px
    color-mix(in srgb, ${colors.base.black} 16%, transparent);

  /* 버튼을 가리키는 화살표 */
  &::before {
    content: '';
    position: absolute;
    top: -6px;
    right: 28px;
    border-right: 6px solid transparent;
    border-bottom: 6px solid ${colors.gray[900]};
    border-left: 6px solid transparent;
  }
`;

export const Title = styled.p`
  ${setTypography(typography.paragraph.p2)}
`;

export const Body = styled.p`
  ${setTypography(typography.paragraph.p6r)}
  color: ${colors.gray[300]};
`;

export const DismissButton = styled.button`
  align-self: flex-end;
  margin-top: 4px;
  padding: 6px 14px;
  border: none;
  border-radius: 6px;
  background-color: ${colors.primary[900]};
  color: ${colors.base.white};
  ${setTypography(typography.button.button2)}
  cursor: pointer;
`;

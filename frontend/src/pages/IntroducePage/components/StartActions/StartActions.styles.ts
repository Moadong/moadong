// 시작 버튼 묶음의 주 버튼(주황 채움)과 보조 버튼(흰 바탕 테두리) 스타일
import styled, { css } from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Actions = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;

  /* 버튼이 두 줄로 내려가도 화면 끝에 붙지 않게 */
  ${media.mini_mobile} {
    padding: 0 16px;
    gap: 8px;
  }
`;

const base = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 52px;
  padding: 0 24px;
  border-radius: 999px;
  ${setTypography(typography.title.title6)};
  text-decoration: none;
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    background-color 0.2s ease;

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid ${colors.primary[700]};
    outline-offset: 2px;
  }

  ${media.mobile} {
    height: 48px;
    padding: 0 20px;
    ${setTypography(typography.button.button1)};
  }
`;

export const Primary = styled.button`
  ${base};
  border: none;
  background: ${colors.primary[900]};
  color: ${colors.base.white};
  box-shadow: 0 8px 20px
    color-mix(in srgb, ${colors.primary[900]} 28%, transparent);

  @media (hover: hover) {
    &:hover {
      background: ${colors.primary[800]};
      transform: translateY(-2px);
    }
  }
`;

export const Secondary = styled.button`
  ${base};
  border: 1px solid ${colors.gray[400]};
  background: ${colors.base.white};
  color: ${colors.gray[900]};

  @media (hover: hover) {
    &:hover {
      border-color: ${colors.gray[600]};
      transform: translateY(-2px);
    }
  }
`;

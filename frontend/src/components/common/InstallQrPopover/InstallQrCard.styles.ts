import { motion } from 'framer-motion';
import styled, { css } from 'styled-components';
import { colors } from '@/styles/theme/colors';

/* 토스 홈의 앱 다운로드 카드처럼: 흰 카드에 QR, 오른쪽 안내 문구, 우상단 닫기 */
export const QrCard = styled(motion.div)<{
  $openUpward: boolean;
  $align: 'center' | 'right';
}>`
  position: absolute;
  ${({ $openUpward }) =>
    $openUpward ? 'bottom: calc(100% + 12px);' : 'top: calc(100% + 12px);'}
  ${({ $align }) =>
    $align === 'right'
      ? css`
          right: 0;
        `
      : css`
          left: 50%;
          translate: -50% 0;
        `}
  z-index: 20;
  display: flex;
  align-items: flex-end;
  gap: 16px;
  width: max-content;
  padding: 16px 20px 16px 16px;
  border-radius: 20px;
  background: ${colors.base.white};
  box-shadow:
    0 0 0 1px rgba(17, 17, 17, 0.05),
    0 12px 32px rgba(17, 17, 17, 0.12);
  text-align: left;

  svg {
    display: block;
    flex-shrink: 0;
  }
`;

export const QrText = styled.p`
  padding-bottom: 2px;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.5;
  color: ${colors.gray[800]};
`;

export const QrClose = styled.button`
  position: absolute;
  top: 12px;
  right: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 50%;
  background: ${colors.gray[100]};
  color: ${colors.gray[700]};
  cursor: pointer;

  @media (hover: hover) {
    &:hover {
      background: ${colors.gray[200]};
    }
  }
`;

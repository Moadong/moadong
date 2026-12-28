import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { radius } from '@/styles/theme/radius';
import { spacing } from '@/styles/theme/spacing';
import { setTypography, typography } from '@/styles/theme/typography';
import { Z_INDEX } from '@/styles/zIndex';

const FIXED_BUTTON_HEIGHT = 50;
const { paddingTop, paddingBottom } = spacing.bottomAction;

const pxToNumber = (value: `${number}px`) => Number.parseFloat(value);

/** 모바일·태블릿 고정 영역 높이(px). 안전 영역은 화면별로 더한다. */
export const FIXED_BOTTOM_BUTTON_AREA_HEIGHT =
  pxToNumber(paddingTop) + FIXED_BUTTON_HEIGHT + pxToNumber(paddingBottom);

export type ButtonAreaVariant = 'default' | 'save';

export const ButtonArea = styled.div<{ $variant?: ButtonAreaVariant }>`
  position: sticky;
  bottom: 0;
  display: flex;
  justify-content: center;
  padding: 10px 0 24px;
  z-index: ${Z_INDEX.clubDetailFooter};
  background: ${colors.base.white};
  box-shadow: 0px 0px 14px rgba(0, 0, 0, 0.16);

  button {
    width: 517px;
    height: 60px;
    border-radius: ${radius.bottomAction};
    font-size: 20px;
    font-weight: 700;
  }

  ${media.tablet} {
    position: fixed;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 100%;
    max-width: 500px;
    padding: ${paddingTop} 20px
      calc(${paddingBottom} + env(safe-area-inset-bottom));
    background: transparent;
    box-shadow: none;

    button {
      width: 100%;
      height: ${FIXED_BUTTON_HEIGHT}px;
      ${setTypography(typography.paragraph.p2)};
    }
  }

  ${media.mobile} {
    left: 0;
    transform: none;
    max-width: 100%;

    button {
      border-radius: ${({ $variant }) =>
        $variant === 'save' ? radius.mobileSave : radius.bottomAction};
    }
  }

  button:disabled {
    background-color: ${colors.gray[500]};
    color: ${colors.base.white};
    opacity: 1;
  }
`;

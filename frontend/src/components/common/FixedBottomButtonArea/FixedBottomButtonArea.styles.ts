import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { radius } from '@/styles/theme/radius';
import { spacing } from '@/styles/theme/spacing';
import { setTypography, typography } from '@/styles/theme/typography';
import { Z_INDEX } from '@/styles/zIndex';

/** 모바일·태블릿 고정 영역 높이(px). padding 10 + 버튼 50 + padding 20. safe-area는 제외 */
export const FIXED_BOTTOM_BUTTON_AREA_HEIGHT = 80;

export const ButtonArea = styled.div<{ $save?: boolean }>`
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
    padding: ${spacing.bottomAction.paddingTop} 20px
      calc(${spacing.bottomAction.paddingBottom} + env(safe-area-inset-bottom));
    background: transparent;
    box-shadow: none;

    button {
      width: 100%;
      height: 50px;
      ${setTypography(typography.paragraph.p2)};
    }
  }

  ${media.mobile} {
    left: 0;
    transform: none;
    max-width: 100%;

    button {
      border-radius: ${({ $save }) =>
        $save ? radius.mobileSave : radius.bottomAction};
    }
  }

  button:disabled {
    background-color: ${colors.gray[500]};
    color: ${colors.base.white};
    opacity: 1;
  }
`;

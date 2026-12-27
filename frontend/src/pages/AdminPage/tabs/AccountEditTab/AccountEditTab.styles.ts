import styled from 'styled-components';
import Button from '@/components/common/Button/Button';
import {
  ButtonArea,
  FIXED_BOTTOM_BUTTON_AREA_HEIGHT,
} from '@/components/common/FixedBottomButtonArea/FixedBottomButtonArea.styles';
import { media } from '@/styles/mediaQuery';
import { radius } from '@/styles/theme/radius';
import { semanticColors } from '@/styles/theme/semanticColors';
import { setTypography, typography } from '@/styles/theme/typography';

const { bg, fg } = semanticColors;

export const Container = styled.div`
  /* 전체 확대 시 상단 제목이 세 줄로 늘어나 입력란을 덮지 않도록 한다. */
  @media (max-width: 188px) {
    > header {
      padding-inline: 4px;
    }
  }

  ${media.tablet} {
    max-width: 500px;
    margin: 0 auto;
    min-height: 100vh;
    padding-bottom: calc(
      ${FIXED_BOTTOM_BUTTON_AREA_HEIGHT}px + 40px + env(safe-area-inset-bottom)
    );
  }
`;

export const Content = styled.div`
  ${media.tablet} {
    padding: 38px 20px 0;
    @media (max-height: 600px) {
      padding-top: 16px;
    }
  }
`;

export const Title = styled.h2`
  ${setTypography(typography.title.title3)}
  margin: -6px 0 20px;
  color: ${fg.neutral};
  word-break: keep-all;

  ${media.tablet} {
    ${setTypography(typography.title.title5)}
    margin: 0 0 16px;
  }
`;

export const GuidanceBox = styled.p`
  ${setTypography(typography.paragraph.p6r)}
  margin: 0 0 32px;
  padding: 16px;
  border-radius: 10px;
  background: ${bg.neutralSubtle};
  color: ${fg.neutralSecondary};

  a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  word-break: keep-all;
  ${media.tablet} {
    margin-bottom: 30px;
    padding: 14px 16px;
    span {
      display: block;
    }
  }
`;

export const FieldList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

export const DesktopActions = styled.div`
  margin-top: 38px;

  button {
    height: 48px;
  }
`;

// 공통 하단 영역의 높이와 safe area를 유지하고 이 화면의 배경색만 적용한다.
export const MobileActions = styled(ButtonArea)`
  && {
    background: ${bg.default};
  }
`;

export const SubmitButton = styled(Button)`
  && {
    ${setTypography(typography.etc.semibold15)}
    border-radius: ${radius.button};
    color: ${fg.onDark};
    background: ${bg.neutralSolid};
    &:disabled {
      color: ${fg.neutralSubtle};
      background: ${bg.neutralSubtle};
      opacity: 1;
    }
  }
`;

import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { spacing } from '@/styles/theme/spacing';
import { setTypography, typography } from '@/styles/theme/typography';

export const MobileContainer = styled.div`
  display: flex;
  flex-direction: column;
  padding-bottom: calc(80px + env(safe-area-inset-bottom) + 32px);
  width: 100%;
  max-width: 500px;
  min-height: 100vh;
  margin: 0 auto;
  box-shadow: 0px 2px 12px rgba(0, 0, 0, 0.04);

  /* WebviewTopBar의 루트 header에만 적용한다. 태그 변경 시 useIntroFieldScroll의 상단 경계도 함께 확인한다. */
  > header {
    min-height: 48px;
    height: auto;
    word-break: keep-all;

    @media (max-width: 188px) {
      padding-inline: 4px;
    }
  }

  ${media.mobile} {
    max-width: 100%;
    margin: 0;
    box-shadow: none;
  }
`;

export const FormSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 30px;
  padding: 32px 20px 0;
`;

export const PageTitle = styled.h2`
  ${setTypography(typography.title.title5)}
  color: ${colors.base.black};
  margin: 0;
`;

export const PageSubtitle = styled.p`
  ${setTypography(typography.button.button1)}
  color: ${colors.gray[700]};
  margin: -22px 0 0;
`;

export const FieldList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${spacing.field.groupGap};
`;

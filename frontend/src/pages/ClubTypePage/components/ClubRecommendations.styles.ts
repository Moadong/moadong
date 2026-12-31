import { Link } from 'react-router-dom';
import styled, { css } from 'styled-components';
import ClubStateBox from '@/components/ClubStateBox/ClubStateBox';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const List = styled.ul`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  list-style: none;
  margin: 0;
  padding: 0;
`;

export const Card = styled(Link)`
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 1px solid ${colors.gray[300]};
  border-radius: 18px;
  background: ${colors.base.white};
  text-decoration: none;

  &:hover,
  &:focus-visible {
    border-color: ${colors.gray[600]};
  }

  &:active {
    background: ${colors.gray[100]};
  }
`;

export const Logo = styled.img`
  width: 48px;
  height: 48px;
  object-fit: cover;
  border-radius: 12px;
  background: ${colors.gray[100]};
`;

export const Info = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

export const Name = styled.strong`
  overflow-wrap: anywhere;
  color: ${colors.gray[950]};
  ${setTypography(typography.title.title6)};
`;

export const Intro = styled.span`
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: ${colors.gray[750]};
  ${setTypography(typography.paragraph.p6)};
`;

export const Notice = styled.p`
  margin: 0;
  color: ${colors.gray[750]};
  ${setTypography(typography.paragraph.p6r)};
`;

export const ErrorNotice = styled(Notice)`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 12px 14px;
  background: ${colors.gray[100]};
  border-radius: 12px;
  word-break: keep-all;
`;

export const Retry = styled.button`
  min-height: 40px;
  padding: 8px 14px;
  border: 1px solid ${colors.gray[300]};
  border-radius: 10px;
  background: ${colors.base.white};
  color: ${colors.gray[950]};
  ${setTypography(typography.paragraph.p5)};
  cursor: pointer;
`;

export const More = styled.div`
  display: grid;
  gap: 4px;
`;

export const All = styled(Retry)`
  border: none;
  color: ${colors.gray[750]};
  text-align: center;
  text-decoration: underline;
  text-underline-offset: 3px;
`;

export const Meta = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  color: ${colors.gray[750]};
  ${setTypography(typography.button.button2)};
`;

/** 공통 모집 상태 배지에서 문구만 쓴다. 카드마다 오렌지 버튼이 있어 색 배지까지 두면 시선이 나뉜다. */
export const Status = styled(ClubStateBox)`
  && {
    width: auto;
    height: auto;
    background: none;
    color: ${colors.gray[750]};
    ${({ state }) =>
      state !== 'CLOSED' &&
      css`
        /* color-mix를 지원하지 않는 브라우저에서는 검은색으로 표시한다. */
        color: ${colors.gray[950]};
        color: color-mix(
          in srgb,
          ${colors.accent[2][950]} 65%,
          ${colors.base.black}
        );
      `}
    ${setTypography(typography.button.button2)};
  }
`;

/** 카드 전체가 링크라서 버튼 모양만 갖춘다 */
export const Go = styled.span`
  padding: 10px 12px;
  border-radius: 11px;
  background: ${colors.primary[900]};
  color: ${colors.gray[950]};
  white-space: nowrap;
  ${setTypography(typography.button.button1)};
`;

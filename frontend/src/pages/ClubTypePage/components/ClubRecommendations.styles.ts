import { Link } from 'react-router-dom';
import styled from 'styled-components';
import ClubStateBox from '@/components/ClubStateBox/ClubStateBox';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const List = styled.ul`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  list-style: none;
  margin: 0;
  padding: 0;
`;

export const Card = styled(Link)`
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 14px 16px 14px 14px;
  border: 1px solid ${colors.gray[300]};
  border-radius: 16px;
  background: ${colors.base.white};
  color: ${colors.gray[600]};
  text-decoration: none;

  &:hover,
  &:focus-visible {
    border-color: ${colors.gray[600]};
    color: ${colors.gray[950]};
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
  gap: 4px;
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

export const Heading = styled.div`
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 6px;
`;

export const Status = styled(ClubStateBox)`
  color: ${colors.gray[950]};
`;

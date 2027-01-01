import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { transitions } from '@/styles/theme/transitions';
import { setTypography, typography } from '@/styles/theme/typography';
import { Z_INDEX } from '@/styles/zIndex';

export const HEADER_HEIGHT = {
  desktop: 92,
  tablet: 76,
  mobile: 56,
} as const;

export const Header = styled.header<{ $isScrolled: boolean }>`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  justify-content: center;
  width: 100%;
  height: ${HEADER_HEIGHT.desktop}px;
  padding: 18px 0;
  background-color: white;
  z-index: ${Z_INDEX.header};

  box-shadow: ${({ $isScrolled }) =>
    $isScrolled ? '0px 2px 12px rgba(0, 0, 0, 0.04)' : 'none'};
  transition: box-shadow 0.2s ease-in-out;

  ${media.laptop} {
    padding: 18px 20px;
  }
  ${media.tablet} {
    height: ${HEADER_HEIGHT.tablet}px;
    padding: 10px 20px;
  }

  ${media.mobile} {
    height: ${HEADER_HEIGHT.mobile}px;
    padding: 8px 20px;
  }
`;

export const Container = styled.div`
  display: flex;
  align-items: center;
  width: 100%;
  max-width: 1180px;
  gap: 16px;
`;

export const LeftSection = styled.div`
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 45px;
`;

export const Nav = styled.nav`
  display: flex;
  align-items: center;
  gap: 45px;

  ${media.tablet} {
    display: none;
  }
`;

export const NavLink = styled.button<{ $isActive?: boolean }>`
  border: none;
  font-weight: 500;
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;
  color: ${({ $isActive }) =>
    $isActive ? colors.primary[900] : colors.gray[900]};
  background: transparent;
  transition: color 0.2s ease-in-out;

  &:hover {
    opacity: 0.7;
  }
`;

export const SearchArea = styled.div`
  min-width: 0;
  width: 345px;
  max-width: 100%;
  margin-left: auto;

  & > div {
    max-width: none;
  }

  ${media.tablet} {
    flex: 1;
    width: auto;
    margin-left: 0;
  }
`;

export const LogoButton = styled.button`
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;

  .desktop-logo {
    display: block;
    width: 152px;
    height: auto;
  }

  .mobile-logo {
    display: none;
  }

  @media (max-width: 870px) {
    .desktop-logo {
      display: none;
    }
    .mobile-logo {
      display: block;
      width: 32px;
      height: auto;
    }
  }
`;

export const AccountArea = styled.div`
  position: relative;
  flex-shrink: 0;
`;

export const AuthButton = styled(NavLink)`
  min-height: 40px;
  padding: 0 4px;
  ${setTypography(typography.button.button1)}
`;

export const AccountActions = styled.div`
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  width: 140px;
  padding: 6px;
  background: ${colors.base.white};
  border: 1px solid ${colors.gray[300]};
  border-radius: 14px;
  box-shadow: 0 4px 18px ${colors.shadow.dropdown};

  button,
  a {
    display: flex;
    align-items: center;
    padding: 0 14px;
    width: 100%;
    min-height: 44px;
    background: transparent;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    text-decoration: none;
    color: ${colors.gray[900]};
    ${setTypography(typography.paragraph.p5)}
    &:hover, &:focus-visible {
      background: ${colors.gray[100]};
    }
  }

  a {
    color: ${colors.red[700]};
  }
`;

export const AppDownloadButton = styled.button`
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  height: 40px;
  padding: 0 14px;
  border: none;
  border-radius: 12px;
  background: ${colors.gray[100]};
  color: ${colors.gray[900]};
  ${setTypography(typography.paragraph.p5)};
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color ${transitions.duration.fast}
    ${transitions.easing.easeInOut};

  &:hover {
    background: ${colors.gray[300]};
  }

  ${media.mobile} {
    height: 36px;
    padding: 0 12px;
    ${setTypography(typography.etc.medium12)};
  }
`;

export const AdminProfileContainer = styled.div`
  display: flex;
  gap: 20px;
  align-items: center;
`;

export const AdminProfileText = styled.div`
  font-size: 14px;
  color: ${colors.gray[700]};

  ${media.mobile} {
    display: none;
  }
`;

export const AdminProfileImage = styled.img`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
`;

/** 로고가 없거나 불러오지 못했을 때 자리를 지키는 회색 원 */
export const AdminProfilePlaceholder = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background-color: ${colors.gray[300]};
  flex-shrink: 0;
`;

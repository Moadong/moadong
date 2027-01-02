import styled, { css } from 'styled-components';
import SearchButtonIcon from '@/assets/images/icons/search_button_icon.svg?react';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

export const SearchIcon = styled(SearchButtonIcon)`
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  path,
  circle {
    stroke: ${colors.gray[700]};
    stroke-width: 2;
  }
`;

export const SearchBoxContainer = styled.form<{
  $isFocused: boolean;
  $card: boolean;
}>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-width: 0;
  height: 40px;
  padding: 3px 20px;
  border: 1px solid transparent;
  border-radius: 41px;
  background-color: ${({ $isFocused }) =>
    $isFocused ? colors.base.white : colors.gray[250]};
  transition:
    background-color 0.2s ease-in-out,
    border-color 0.2s ease-in-out;

  border-color: ${({ $isFocused }) =>
    $isFocused ? 'rgba(255, 84, 20, 0.8)' : 'transparent'};
  ${({ $card, $isFocused }) =>
    $card
      ? css`
          height: 48px;
          padding: 0 17px;
          border-radius: 14px;
          background-color: ${$isFocused ? colors.base.white : colors.gray[50]};
          border-color: ${$isFocused ? colors.primary[800] : colors.gray[200]};

          input {
            ${setTypography(typography.paragraph.p4)}
            color: ${colors.base.black};
            &::placeholder {
              color: ${colors.gray[500]};
            }
          }

          ${SearchIcon} {
            margin-right: 4px;
          }
        `
      : css`
          input:focus::placeholder {
            opacity: 0;
          }

          ${media.mobile} {
            height: 36px;
            padding: 0 16px;
          }
        `}

  &:focus-within ${SearchIcon} {
    path,
    circle {
      stroke: ${colors.primary[800]};
    }
  }

  @media (forced-colors: active) {
    outline: ${({ $isFocused }) =>
      $isFocused ? '2px solid Highlight' : 'none'};
    outline-offset: -2px;
  }
`;

export const SearchInputStyles = styled.input`
  flex: 1;
  width: calc(100% - 32px);
  min-width: 0;
  background-color: transparent;
  height: 100%;
  border: none;
  outline: none;
  font-size: 14px;

  &::placeholder {
    transition: opacity 0.3s;
  }

  ${media.mobile} {
    font-size: 12px;
  }

  ${media.mini_mobile} {
    font-size: 11px;
  }
`;

const focusRing = css`
  &:focus-visible {
    outline: 2px solid ${colors.gray[900]};
    outline-offset: -2px;
    @media (forced-colors: active) {
      outline-color: Highlight;
    }
  }
`;

export const ClearButton = styled.button`
  display: grid;
  place-items: center;
  flex: 0 0 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
  img {
    width: 18px;
    height: 18px;
  }
  ${focusRing}
`;

export const SearchButton = styled.button<{ $isFocused: boolean }>`
  ${focusRing}
  &:focus-visible {
    outline-offset: 2px;
  }
  flex-shrink: 0;
  border: none;
  background-color: transparent;
  font-size: 16px;
  cursor: pointer;
  transition: filter 0.2s ease-in-out;

  width: 16px;
  height: 16px;

  img {
    width: 100%;
    height: 100%;
    transition: filter 0.2s ease-in-out;
  }

  filter: ${({ $isFocused }) =>
    $isFocused
      ? 'invert(36%) sepia(83%) saturate(746%) hue-rotate(359deg) brightness(95%) contrast(92%)'
      : 'none'};

  ${media.mobile} {
    width: 14px;
    height: 14px;
  }
`;

import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';

const RETRO = "'Courier New', Courier, monospace";
const ERROR_TEXT_COLOR = '#E53E3E';

export const PageContainer = styled.div`
  min-height: 100vh;
  background: ${({ theme }) => theme.colors.gray[100]};
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 48px 20px 80px;

  ${media.mobile} {
    padding: 32px 12px 60px;
  }
`;

export const Content = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 1180px;
`;

export const TitleArea = styled.div`
  width: 100%;
  margin-bottom: 20px;

  ${media.mobile} {
    margin-bottom: 14px;
  }
`;

export const TitleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
`;

export const PageTitle = styled.h1`
  font-size: 1.5rem;
  font-weight: 800;
  color: ${({ theme }) => theme.colors.gray[900]};
  margin: 0;

  ${media.mobile} {
    font-size: 1.15rem;
  }
`;

export const SoundToggleButton = styled.button<{ $enabled: boolean }>`
  display: flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1.5px solid ${({ theme }) => theme.colors.gray[300]};
  background: ${({ $enabled, theme }) =>
    $enabled ? theme.colors.base.white : theme.colors.gray[100]};
  color: ${({ $enabled, theme }) =>
    $enabled ? theme.colors.gray[600] : theme.colors.gray[400]};
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gray[400]};
    color: ${({ theme }) => theme.colors.gray[700]};
  }
`;

export const PageDescription = styled.p`
  font-size: 0.85rem;
  color: ${({ theme }) => theme.colors.gray[500]};
  margin: 0;
`;

export const GameSection = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  width: 100%;
`;

export const GameCard = styled.div`
  width: 100%;
  background: ${({ theme }) => theme.colors.base.white};
  border-radius: 16px;
  box-shadow: 0 2px 16px ${({ theme }) => theme.colors.base.black}12;
  overflow: hidden;
`;

export const NicknameOverlay = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
`;

export const NicknameOverlayText = styled.span`
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.gray[600]};
  white-space: nowrap;
`;

export const NicknameOverlayButton = styled.button`
  flex-shrink: 0;
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1.5px solid ${({ theme }) => theme.colors.gray[300]};
  background: transparent;
  color: ${({ theme }) => theme.colors.gray[500]};
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gray[500]};
    color: ${({ theme }) => theme.colors.gray[700]};
  }
`;

export const HintText = styled.p`
  font-family: ${RETRO};
  font-size: 0.75rem;
  letter-spacing: 0.06em;
  margin-top: 12px;
  color: ${({ theme }) => theme.colors.gray[400]};
  text-align: center;
`;

export const RankingRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 40px;
  width: 100%;
  margin-top: 32px;

  > section {
    flex: 1;
    min-width: 0;
    margin-top: 0;
  }

  ${media.tablet} {
    flex-direction: column;
    gap: 0;

    > section:first-child {
      order: 2;
      margin-top: 40px;
    }

    > section:last-child {
      order: 1;
    }
  }
`;

export const GameCanvas = styled.canvas`
  display: block;
  width: 100%;
  aspect-ratio: 1180 / 458;
  cursor: pointer;
  touch-action: none;

  ${media.tablet} {
    aspect-ratio: 800 / 458;
  }
`;

export const NicknameCard = styled.div<{ $highlighted: boolean }>`
  width: 100%;
  margin-top: 12px;
  background: ${({ theme }) => theme.colors.base.white};
  border-radius: 12px;
  padding: 14px 20px;
  border: 2px solid
    ${({ theme, $highlighted }) =>
      $highlighted ? theme.colors.secondary[5].main : 'transparent'};
  scroll-margin: 16px;

  ${media.mobile} {
    padding: 12px 16px;
  }
`;

export const NicknameGuide = styled.p`
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.gray[500]};
  margin: 0 0 10px;
`;

export const NewBestGuide = styled.p`
  font-size: 0.9rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.secondary[5].main};
  margin: 0 0 10px;
`;

export const NicknameRow = styled.form`
  display: flex;
  align-items: center;
  gap: 8px;
`;

export const NicknameInput = styled.input`
  flex: 1;
  height: 36px;
  min-width: 0;
  padding: 0 12px;
  border: 1.5px solid ${({ theme }) => theme.colors.gray[200]};
  border-radius: 8px;
  font-size: 0.8rem;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.gray[900]};
  background: ${({ theme }) => theme.colors.gray[50]};
  outline: none;
  transition: border-color 0.15s;

  &::placeholder {
    color: ${({ theme }) => theme.colors.gray[400]};
  }

  &:focus {
    border-color: ${({ theme }) => theme.colors.gray[500]};
    background: ${({ theme }) => theme.colors.base.white};
  }
`;

export const NicknameConfirmButton = styled.button`
  flex-shrink: 0;
  height: 36px;
  padding: 0 16px;
  border-radius: 8px;
  border: none;
  background: ${({ theme }) => theme.colors.primary[900]};
  color: ${({ theme }) => theme.colors.base.white};
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: background 0.15s;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.primary[800]};
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

export const NicknameErrorText = styled.p`
  margin: 8px 0 0;
  font-size: 0.75rem;
  color: ${ERROR_TEXT_COLOR};
`;

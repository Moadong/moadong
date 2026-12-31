import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';

const RETRO = "'Courier New', Courier, monospace";

// 캐릭터를 높이 기준으로 제한 (width: auto) → 이미지가 위로 넘쳐 점수를 가리는 현상 방지
const CHAR_HEIGHTS: Record<number, number> = { 1: 128, 2: 56, 3: 50 };
const PODIUM_HEIGHTS: Record<number, number> = { 1: 88, 2: 60, 3: 44 };

export const Section = styled.section`
  width: 100%;
  margin-top: 40px;
`;

export const SectionTitleRow = styled.div`
  display: flex;
  align-items: center;
  margin-bottom: 8px;
`;

export const SectionTitle = styled.h2`
  font-family: ${RETRO};
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: 0.15em;
  color: ${({ theme }) => theme.colors.gray[600]};
  margin: 0;
  text-transform: uppercase;
`;

export const Podium = styled.div`
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 0;
  padding: 0;
`;

export const PodiumItem = styled.div<{ $rank: number }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
  max-width: 200px;

  /* 2·3등은 아래로 밀어 1등이 더 높아 보이게 */
  padding-top: ${({ $rank }) =>
    $rank === 1 ? '40px' : $rank === 2 ? '48px' : '64px'};
`;

export const MedalEmoji = styled.span<{ $rank: number }>`
  font-size: 1.5rem;
  line-height: 1;
  margin-top: ${({ $rank }) => ($rank === 1 ? '16px' : '0')};
  margin-bottom: 6px;
`;

export const NickName = styled.span`
  font-size: 0.9rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.gray[800]};
  margin-bottom: 2px;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
  padding: 0 4px;
`;

export const ScoreText = styled.span<{ $rank: number }>`
  font-family: ${RETRO};
  font-size: 0.8rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.gray[500]};
  margin-bottom: ${({ $rank }) => ($rank === 1 ? '-20px' : '12px')};
  letter-spacing: 0.04em;
`;

export const CharWrap = styled.div<{ $rank: number }>`
  height: ${({ $rank }) => CHAR_HEIGHTS[$rank]}px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
`;

export const CharImg = styled.img<{ $rank: number }>`
  /* 높이를 고정하고 너비는 자동 → 종횡비 유지하면서 위로 넘치지 않음 */
  height: ${({ $rank }) => CHAR_HEIGHTS[$rank]}px;
  width: auto;
  image-rendering: pixelated;
  transform: ${({ $rank }) => ($rank === 1 ? 'translateY(24px)' : 'none')};

  ${media.mobile} {
    height: ${({ $rank }) => Math.round(CHAR_HEIGHTS[$rank] * 0.82)}px;
  }
`;

export const PodiumBar = styled.div<{ $rank: number }>`
  width: 100%;
  height: ${({ $rank }) => PODIUM_HEIGHTS[$rank]}px;
  background: ${({ $rank }) => {
    if ($rank === 1) return colors.primary[800];
    if ($rank === 2) return colors.gray[600];
    return colors.gray[700];
  }};
  border-radius: 6px 6px 0 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 0;
`;

export const PodiumRankNum = styled.span<{ $rank: number }>`
  font-family: ${RETRO};
  font-size: ${({ $rank }) =>
    $rank === 1 ? '1.5rem' : $rank === 2 ? '1.3rem' : '1.1rem'};
  font-weight: 800;
  color: rgba(255, 255, 255, 0.5);
  letter-spacing: 0.05em;
`;

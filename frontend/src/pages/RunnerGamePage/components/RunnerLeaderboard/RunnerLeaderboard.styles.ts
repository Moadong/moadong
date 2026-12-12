import styled from 'styled-components';
import { media } from '@/styles/mediaQuery';
import { colors } from '@/styles/theme/colors';

const RETRO = "'Courier New', Courier, monospace";

export const Section = styled.section`
  width: 100%;
  margin-top: 32px;
`;

export const SectionTitleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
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

export const ResetBadge = styled.span`
  font-family: ${RETRO};
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.gray[400]};
  letter-spacing: 0.04em;
  white-space: nowrap;
`;

export const Card = styled.div`
  width: 100%;
  background: ${({ theme }) => theme.colors.base.white};
  border-radius: 16px;
  overflow: hidden;
`;

export const Table = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
`;

export const Row = styled.li<{ $isMe: boolean }>`
  display: grid;
  grid-template-columns: 36px 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 14px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.gray[100]};
  background: ${({ $isMe, theme }) =>
    $isMe ? `${theme.colors.primary[900]}12` : 'transparent'};

  &:last-child {
    border-bottom: none;
  }

  ${media.mobile} {
    padding: 12px 16px;
  }
`;

export const Rank = styled.span<{ $rank: number }>`
  font-family: ${RETRO};
  font-size: 0.9rem;
  font-weight: 700;
  text-align: center;
  color: ${({ $rank }) => {
    if ($rank === 1) return colors.primary[900];
    if ($rank === 2) return colors.gray[600];
    if ($rank === 3) return colors.gray[700];
    return colors.gray[400];
  }};
`;

export const Medal = styled.span`
  font-size: 1rem;
  line-height: 1;
`;

export const Nickname = styled.span<{ $isMe: boolean }>`
  font-size: 0.9rem;
  font-weight: ${({ $isMe }) => ($isMe ? 700 : 400)};
  color: ${({ $isMe, theme }) =>
    $isMe ? theme.colors.primary[900] : theme.colors.gray[800]};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const Score = styled.span`
  font-family: ${RETRO};
  font-size: 0.9rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.gray[700]};
  letter-spacing: 0.05em;
`;

export const EmptyState = styled.div`
  padding: 40px 20px;
  text-align: center;
  color: ${({ theme }) => theme.colors.gray[400]};
  font-size: 0.875rem;
`;

export const LoadingRows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1px;
`;

export const SkeletonRow = styled.div`
  height: 50px;
  background: ${({ theme }) => theme.colors.gray[50]};
  animation: pulse 1.4s ease-in-out infinite;

  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.4;
    }
  }
`;

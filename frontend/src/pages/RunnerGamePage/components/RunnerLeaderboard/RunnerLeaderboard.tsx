import { useEffect, useState } from 'react';
import { RunnerLeaderboardEntry } from '@/types/game';
import { pad } from '../../runnerCanvas';
import * as S from './RunnerLeaderboard.styles';

const MEDAL_EMOJIS = ['🥇', '🥈', '🥉'] as const;

interface RunnerLeaderboardProps {
  entries: RunnerLeaderboardEntry[];
  isLoading: boolean;
  hasError: boolean;
  currentNickname: string;
}

function getTimeUntilMidnightKSTKST(): string {
  const KST_OFFSET = 9 * 60 * 60 * 1000;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const nowKST = Date.now() + KST_OFFSET;
  const diff = MS_PER_DAY - (nowKST % MS_PER_DAY);
  const h = Math.floor(diff / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const s = Math.floor((diff % (1000 * 60)) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const RunnerLeaderboard = ({
  entries,
  isLoading,
  hasError,
  currentNickname,
}: RunnerLeaderboardProps) => {
  const [countdown, setCountdown] = useState(getTimeUntilMidnightKST);

  useEffect(() => {
    const id = setInterval(() => setCountdown(getTimeUntilMidnightKST()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <S.Section>
      <S.SectionTitleRow>
        <S.SectionTitle>Today's Ranking</S.SectionTitle>
        <S.ResetBadge>리셋까지 {countdown}</S.ResetBadge>
      </S.SectionTitleRow>
      <S.Card>
        {isLoading && (
          <S.LoadingRows>
            {Array.from({ length: 5 }).map((_, i) => (
              <S.SkeletonRow key={i} />
            ))}
          </S.LoadingRows>
        )}

        {!isLoading && (hasError || entries.length === 0) && (
          <S.EmptyState>
            {hasError
              ? '랭킹을 불러오지 못했습니다.'
              : '아직 기록이 없어요. 첫 주인공이 되어보세요!'}
          </S.EmptyState>
        )}

        {!isLoading && !hasError && entries.length > 0 && (
          <S.Table>
            {entries.slice(0, 10).map((entry) => {
              const isMe =
                !!currentNickname && entry.nickname === currentNickname;
              return (
                <S.Row key={entry.rank} $isMe={isMe}>
                  <S.Rank $rank={entry.rank}>
                    {entry.rank <= 3 ? (
                      <S.Medal>{MEDAL_EMOJIS[entry.rank - 1]}</S.Medal>
                    ) : (
                      `#${entry.rank}`
                    )}
                  </S.Rank>
                  <S.Nickname $isMe={isMe}>
                    {entry.nickname}
                    {isMe && ' ◀'}
                  </S.Nickname>
                  <S.Score>{pad(entry.score)}m</S.Score>
                </S.Row>
              );
            })}
          </S.Table>
        )}
      </S.Card>
    </S.Section>
  );
};

export default RunnerLeaderboard;

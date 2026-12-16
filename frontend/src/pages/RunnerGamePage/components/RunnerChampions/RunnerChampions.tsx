import charRun0 from '@/assets/images/runner/char_run_0.webp';
import obstacleCard from '@/assets/images/runner/obstacle_card_F.webp';
import obstacleCat from '@/assets/images/runner/obstacle_cat.webp';
import { RunnerLeaderboardEntry } from '@/types/game';
import { pad } from '../../runnerCanvas';
import * as S from './RunnerChampions.styles';

const MEDAL_EMOJIS = ['🥇', '🥈', '🥉'] as const;

// 1등: 러너 캐릭터, 2등: 카드 장애물, 3등: 고양이 장애물
const RANK_IMAGES = [charRun0, obstacleCard, obstacleCat] as const;

interface RunnerChampionsProps {
  entries: RunnerLeaderboardEntry[];
}

// 포디엄 순서: 2등 → 1등 → 3등
const PODIUM_ORDER = [1, 0, 2] as const;

const RunnerChampions = ({ entries }: RunnerChampionsProps) => {
  if (entries.length === 0) return null;

  const top3 = entries.slice(0, 3);

  return (
    <S.Section>
      <S.SectionTitleRow>
        <S.SectionTitle>Yesterday's Champions</S.SectionTitle>
      </S.SectionTitleRow>
      <S.Podium>
        {PODIUM_ORDER.filter((entryIdx) => top3[entryIdx] !== undefined).map(
          (entryIdx) => {
            const entry = top3[entryIdx];
            const rank = entryIdx + 1;
            return (
              <S.PodiumItem key={rank} $rank={rank}>
                <S.MedalEmoji $rank={rank}>
                  {MEDAL_EMOJIS[entryIdx]}
                </S.MedalEmoji>
                <S.NickName>{entry.nickname}</S.NickName>
                <S.ScoreText $rank={rank}>{pad(entry.score)}m</S.ScoreText>
                <S.CharWrap $rank={rank}>
                  <S.CharImg
                    src={RANK_IMAGES[entryIdx]}
                    alt={`${rank}등`}
                    $rank={rank}
                  />
                </S.CharWrap>
                <S.PodiumBar $rank={rank}>
                  <S.PodiumRankNum $rank={rank}>{rank}</S.PodiumRankNum>
                </S.PodiumBar>
              </S.PodiumItem>
            );
          },
        )}
      </S.Podium>
    </S.Section>
  );
};

export default RunnerChampions;

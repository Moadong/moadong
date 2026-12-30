import rightArrowIcon from '@/assets/images/icons/right_arrow_icon.svg';
import { semesterName } from '@/pages/AdminPage/utils/semesterName';
import { Award } from '@/types/club';
import {
  formatSemesterLabel,
  getAwardKey,
  getAwardSortValue,
} from '@/utils/awardHelpers';
import * as Styled from './AwardSection.styles';

interface AwardSectionProps {
  awards: Award[];
  disabled?: boolean;
  onNavigate?: (award?: Award) => void;
}

const AwardSection = ({ awards, onNavigate, disabled }: AwardSectionProps) => {
  const isEmpty = awards.length === 0;
  const sortedAwards = [...awards].sort(
    (a, b) => getAwardSortValue(b) - getAwardSortValue(a),
  );

  return (
    <Styled.Wrapper>
      <Styled.Header>
        <Styled.Label>이런 상을 받았어요</Styled.Label>
      </Styled.Header>
      <Styled.Card>
        {isEmpty ? (
          <Styled.AwardRow
            disabled={disabled}
            type='button'
            aria-label='수상 내역 편집, 없음'
            onClick={() => onNavigate?.()}
          >
            <Styled.EmptyText>없음</Styled.EmptyText>
            <Styled.NavButton>
              <img src={rightArrowIcon} alt='편집' />
            </Styled.NavButton>
          </Styled.AwardRow>
        ) : (
          sortedAwards.map((award, index) => (
            <Styled.AwardRow
              disabled={disabled}
              type='button'
              aria-label={`${semesterName(award)} 수상 내역 편집, ${award.achievements.length}건`}
              key={getAwardKey(award, index)}
              onClick={() => onNavigate?.(award)}
            >
              <Styled.SemesterChip>
                {formatSemesterLabel(award)}
              </Styled.SemesterChip>
              <Styled.RightArea>
                <Styled.AchievementCount>
                  {award.achievements.length}
                </Styled.AchievementCount>
                <Styled.NavButton>
                  <img src={rightArrowIcon} alt='편집' />
                </Styled.NavButton>
              </Styled.RightArea>
            </Styled.AwardRow>
          ))
        )}
      </Styled.Card>
    </Styled.Wrapper>
  );
};

export default AwardSection;

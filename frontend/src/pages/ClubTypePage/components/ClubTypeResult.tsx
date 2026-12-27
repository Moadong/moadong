import { useRef, useState } from 'react';
import { USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useShare from '@/hooks/useShare';
import { colors } from '@/styles/theme/colors';
import { Club } from '@/types/club';
import isInAppWebView from '@/utils/isInAppWebView';
import { QUIZ_ID } from '../constants/quizId';
import { CLUB_TYPE_TITLE, CLUB_TYPES, ClubTypeId } from '../data/clubTypeData';
import { resultReasons } from '../utils/rankClubTypes';
import { saveClubTypeImage } from '../utils/saveClubTypeImage';
import ClubRecommendations from './ClubRecommendations';
import ClubTypeAnimal from './ClubTypeAnimal';
import * as Styled from './ClubTypeResult.styles';

/** clubTags.ts의 분과 색 매핑과 같은 secondary 인덱스 */
const ACCENT: Record<ClubTypeId, string> = {
  봉사: colors.secondary[1].main,
  취미교양: colors.secondary[3].main,
  학술: colors.secondary[4].main,
  운동: colors.secondary[5].main,
  공연: colors.secondary[6].main,
};

const TypeProfile = ({ id, lines }: { id: ClubTypeId; lines: string[] }) => {
  const type = CLUB_TYPES[id];
  return (
    <>
      <Styled.Portrait>
        <ClubTypeAnimal id={id} size={176} />
      </Styled.Portrait>
      <Styled.ResultName>{type.name}</Styled.ResultName>
      {lines.map((line) => (
        <Styled.ResultLine key={line}>{line}</Styled.ResultLine>
      ))}
      <Styled.Tags>
        {type.tags.map((tag) => (
          <Styled.Hashtag key={tag} $accent={ACCENT[id]}>
            #{tag}
          </Styled.Hashtag>
        ))}
      </Styled.Tags>
    </>
  );
};

interface ClubTypeResultProps {
  mainId: ClubTypeId;
  /** 본인이 고른 답. 친구 링크로 들어온 결과는 답이 없어 null */
  answers: number[] | null;
  onRetry: () => void;
}

const ClubTypeResult = ({ mainId, answers, onRetry }: ClubTypeResultProps) => {
  const cardRef = useRef<HTMLElement>(null);
  const [imageState, setImageState] = useState<'idle' | 'saving' | 'error'>(
    'idle',
  );
  const { handleShare } = useShare();
  const trackEvent = useMixpanelTrack();
  const isFriend = !answers;
  const main = CLUB_TYPES[mainId];
  const accent = ACCENT[mainId];

  const handleSave = async () => {
    const svg = cardRef.current?.querySelector('svg');
    if (!svg || imageState === 'saving') return;
    const properties = { quiz: QUIZ_ID, type: mainId };
    trackEvent(USER_EVENT.QUIZ_IMAGE_SAVE_BUTTON_CLICKED, properties);
    setImageState('saving');
    try {
      await saveClubTypeImage(svg, main);
      trackEvent(USER_EVENT.QUIZ_IMAGE_DOWNLOAD_REQUESTED, properties);
      setImageState('idle');
    } catch {
      trackEvent(USER_EVENT.QUIZ_IMAGE_GENERATION_FAILED, properties);
      setImageState('error');
    }
  };

  const handleShareClick = () => {
    trackEvent(USER_EVENT.QUIZ_SHARE_BUTTON_CLICKED, {
      quiz: QUIZ_ID,
      type: mainId,
    });
    const link = new URL('/club-type', window.location.origin);
    link.searchParams.set('friend', mainId);
    const url = link.href;
    handleShare({
      title: CLUB_TYPE_TITLE,
      text: `나의 동아리 캐릭터는 '${main.name}'! 너는 뭐야?\n${url}`,
      url,
    });
  };

  const trackClubClick = (club: Club, position: number) => {
    trackEvent(USER_EVENT.RECOMMENDED_CLUB_CLICKED, {
      quiz: QUIZ_ID,
      type: mainId,
      club_id: club.id,
      club_name: club.name,
      result_view: isFriend ? 'friend' : 'own',
      position,
      recruitment_status: club.recruitmentStatus,
    });
  };

  return (
    <Styled.Page>
      <Styled.Eyebrow>
        {isFriend ? '친구의 동아리 캐릭터는' : '나의 동아리 캐릭터는'}
      </Styled.Eyebrow>
      <Styled.ResultCard ref={cardRef} $accent={accent}>
        <TypeProfile
          id={mainId}
          lines={answers ? resultReasons(answers, mainId) : main.description}
        />
      </Styled.ResultCard>

      {isFriend && (
        <Styled.PrimaryButton type='button' onClick={onRetry}>
          나도 테스트하기
        </Styled.PrimaryButton>
      )}
      {!isFriend && (
        <Styled.Actions>
          <Styled.PrimaryButton type='button' onClick={handleShareClick}>
            결과 공유하기
          </Styled.PrimaryButton>
          {/* 앱에는 파일 다운로드 처리가 없어 눌러도 저장되지 않는다 */}
          {!isInAppWebView() && (
            <Styled.SecondaryButton
              type='button'
              onClick={handleSave}
              disabled={imageState === 'saving'}
            >
              {imageState === 'saving'
                ? '이미지 만드는 중'
                : '결과 이미지 저장'}
            </Styled.SecondaryButton>
          )}
          {imageState === 'error' && (
            <Styled.ResultLine role='alert'>
              이미지를 저장하지 못했어요. 다시 시도해 주세요.
            </Styled.ResultLine>
          )}
        </Styled.Actions>
      )}
      <Styled.Section>
        <Styled.SectionTitle>
          우리 학교엔 어떤 동아리가 있을까?
        </Styled.SectionTitle>
        <Styled.ResultLine>{main.discoveryPrompt}</Styled.ResultLine>
        <ClubRecommendations
          key={mainId}
          category={mainId}
          onClubClick={trackClubClick}
          onExpand={(action, visibleCount, totalCount) =>
            trackEvent(USER_EVENT.QUIZ_RECOMMENDATIONS_EXPANDED, {
              quiz: QUIZ_ID,
              type: mainId,
              result_view: isFriend ? 'friend' : 'own',
              action,
              visible_count: visibleCount,
              total_count: totalCount,
            })
          }
        />
      </Styled.Section>

      {!isFriend && (
        <Styled.SecondaryButton type='button' onClick={onRetry}>
          다시 하기
        </Styled.SecondaryButton>
      )}
    </Styled.Page>
  );
};

export default ClubTypeResult;

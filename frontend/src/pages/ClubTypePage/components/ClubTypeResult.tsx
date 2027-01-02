import { useState } from 'react';
import otter from '@/assets/images/clubType/otter.webp';
import peacock from '@/assets/images/clubType/peacock.webp';
import penguin from '@/assets/images/clubType/penguin.webp';
import retriever from '@/assets/images/clubType/retriever.webp';
import squirrel from '@/assets/images/clubType/squirrel.webp';
import { USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useShare from '@/hooks/useShare';
import { Club } from '@/types/club';
import isInAppWebView from '@/utils/isInAppWebView';
import { QUIZ_ID } from '../constants/quizId';
import { CLUB_TYPE_TITLE, CLUB_TYPES, ClubTypeId } from '../data/clubTypeData';
import { saveClubTypeImage } from '../utils/saveClubTypeImage';
import ClubRecommendations from './ClubRecommendations';
import * as Styled from './ClubTypeResult.styles';

/** 결과 화면과 저장 이미지가 함께 쓰는 유형별 캐릭터(720×720, 투명 배경) */
const CLUB_TYPE_IMAGES: Record<ClubTypeId, string> = {
  운동: retriever,
  공연: peacock,
  학술: squirrel,
  봉사: penguin,
  취미교양: otter,
};

const ShareIcon = () => (
  <Styled.Icon viewBox='0 0 24 24' aria-hidden>
    <path d='M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6' />
  </Styled.Icon>
);

const SaveIcon = () => (
  <Styled.Icon viewBox='0 0 24 24' aria-hidden>
    <path d='M12 3v12m0 0l-4.5-4.5M12 15l4.5-4.5M4 20h16' />
  </Styled.Icon>
);

interface ClubTypeResultProps {
  categories: ClubTypeId[];
  /** 본인 결과 설명. 친구 링크는 유형별 공통 소개를 쓴다. */
  ownLines: string[] | null;
  onRetry: () => void;
}

const ClubTypeResult = ({
  categories,
  ownLines,
  onRetry,
}: ClubTypeResultProps) => {
  const mainId = categories[0];
  const [imageState, setImageState] = useState<'idle' | 'saving' | 'error'>(
    'idle',
  );
  const { handleShare } = useShare();
  const trackEvent = useMixpanelTrack();
  const isFriend = !ownLines;
  const main = CLUB_TYPES[mainId];
  // 이름의 마지막 단어가 유형명이고 앞부분은 수식어다
  const split = main.name.lastIndexOf(' ');

  const handleSave = async () => {
    if (imageState === 'saving') return;
    const properties = { quiz: QUIZ_ID, type: mainId };
    trackEvent(USER_EVENT.QUIZ_IMAGE_SAVE_BUTTON_CLICKED, properties);
    setImageState('saving');
    try {
      await saveClubTypeImage(CLUB_TYPE_IMAGES[mainId], main);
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
      club_category: club.category,
      result_view: isFriend ? 'friend' : 'own',
      position,
      recruitment_status: club.recruitmentStatus,
    });
  };

  return (
    <Styled.Page>
      <Styled.Header>
        <Styled.Eyebrow>
          {isFriend ? '친구의 동아리 캐릭터는' : '나의 동아리 프로필'}
        </Styled.Eyebrow>
        {!isFriend && (
          <Styled.Actions>
            {/* 앱에는 파일 다운로드 처리가 없어 눌러도 저장되지 않는다 */}
            {!isInAppWebView() && (
              <Styled.IconButton
                type='button'
                aria-label={
                  imageState === 'saving'
                    ? '이미지 만드는 중'
                    : '결과 이미지 저장'
                }
                onClick={handleSave}
                disabled={imageState === 'saving'}
              >
                <SaveIcon />
              </Styled.IconButton>
            )}
            <Styled.IconButton
              type='button'
              aria-label='결과 공유하기'
              onClick={handleShareClick}
            >
              <ShareIcon />
              공유
            </Styled.IconButton>
          </Styled.Actions>
        )}
      </Styled.Header>
      {imageState === 'error' && (
        <Styled.ResultLine role='alert'>
          이미지를 저장하지 못했어요. 다시 시도해 주세요.
        </Styled.ResultLine>
      )}

      <Styled.Profile>
        <Styled.Portrait
          src={CLUB_TYPE_IMAGES[mainId]}
          alt={`${main.name.slice(split + 1)} 캐릭터`}
          width={152}
          height={152}
        />
        <Styled.ResultName>
          <Styled.Modifier>{main.name.slice(0, split)}</Styled.Modifier>{' '}
          <Styled.TypeName>{main.name.slice(split + 1)}</Styled.TypeName>
        </Styled.ResultName>
        {(ownLines ?? main.description).map((line) => (
          <Styled.ProfileLine key={line}>{line}</Styled.ProfileLine>
        ))}
      </Styled.Profile>

      {isFriend && (
        <Styled.PrimaryButton type='button' onClick={onRetry}>
          나도 테스트하기
        </Styled.PrimaryButton>
      )}
      <Styled.Section>
        <Styled.SectionTitle>
          {isFriend
            ? '우리 학교엔 어떤 동아리가 있을까?'
            : '나와 어울리는 우리 학교 동아리'}
        </Styled.SectionTitle>
        {isFriend && (
          <Styled.ResultLine>{main.discoveryPrompt}</Styled.ResultLine>
        )}
        <ClubRecommendations
          key={mainId}
          categories={categories}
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

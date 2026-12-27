import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import useShare from '@/hooks/useShare';
import { colors } from '@/styles/theme/colors';
import { Club } from '@/types/club';
import {
  CLUB_TYPE_ORDER,
  CLUB_TYPE_QUESTIONS,
  CLUB_TYPES,
  ClubTypeId,
} from './clubTypeData';
import * as Styled from './ClubTypePage.styles';
import ClubRecommendations from './components/ClubRecommendations';
import ClubTypeAnimal from './components/ClubTypeAnimal';
import ClubTypeIntro from './components/ClubTypeIntro';
import ClubTypeQuiz from './components/ClubTypeQuiz';
import { parseAnswers, rankClubTypes, resultReasons } from './rankClubTypes';
import { saveClubTypeImage } from './saveClubTypeImage';

const TITLE = '나의 동아리 캐릭터 찾기';
const TOTAL = CLUB_TYPE_QUESTIONS.length;
/**
 * Quiz 이벤트를 평화축제 퀴즈와 같이 쓰고 `quiz` 속성으로 가른다. 상시 기능이라 시즌 행사용 `festival`은 쓰지 않는다
 */
const QUIZ_ID = 'club_type';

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

/**
 * 내 결과는 기존 ?a= 주소로 복원하고 공유할 때는 ?friend= 유형만 전달한다.
 */
const ClubTypePage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const cardRef = useRef<HTMLElement>(null);
  const [imageState, setImageState] = useState<'idle' | 'saving' | 'error'>(
    'idle',
  );
  const [started, setStarted] = useState(false);
  // 이전 문항으로 돌아가도 뒤쪽 답은 지우지 않는다. 다시 넘어가면 고른 칸이 칠해진 채로 보인다
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const { handleShare } = useShare();
  const trackEvent = useMixpanelTrack();
  useTrackPageView(PAGE_VIEW.CLUB_TYPE_PAGE);

  const parsed = parseAnswers(searchParams.get('a'));

  const friendType = CLUB_TYPE_ORDER.find(
    (id) => id === searchParams.get('friend'),
  );
  const mainId = parsed ? rankClubTypes(parsed)[0] : friendType;
  if (mainId) {
    const isFriend = !parsed;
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

    const handleRetry = () => {
      if (!isFriend)
        trackEvent(USER_EVENT.QUIZ_RETRY_BUTTON_CLICKED, {
          quiz: QUIZ_ID,
          type: mainId,
        });
      // 시작 화면을 건너뛰고 바로 Q1로 가므로 퍼널의 시작도 여기서 남긴다
      trackEvent(USER_EVENT.QUIZ_STARTED, {
        quiz: QUIZ_ID,
        source: isFriend ? 'friend' : 'retry',
      });
      setImageState('idle');
      setAnswers([]);
      setIndex(0);
      setStarted(true);
      navigate('/club-type');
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
        title: TITLE,
        text: `나의 동아리 캐릭터는 '${main.name}'! 너는 뭐야?\n${url}`,
        url,
      });
    };

    const trackClubClick = (club: Club) => {
      trackEvent(USER_EVENT.RECOMMENDED_CLUB_CLICKED, {
        quiz: QUIZ_ID,
        type: mainId,
        club_id: club.id,
        club_name: club.name,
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
            lines={parsed ? resultReasons(parsed, mainId) : main.description}
          />
        </Styled.ResultCard>

        {isFriend && (
          <Styled.PrimaryButton type='button' onClick={handleRetry}>
            나도 테스트하기
          </Styled.PrimaryButton>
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
          <Styled.Actions>
            <Styled.PrimaryButton type='button' onClick={handleShareClick}>
              결과 공유하기
            </Styled.PrimaryButton>
            <Styled.SecondaryButton
              type='button'
              onClick={handleSave}
              disabled={imageState === 'saving'}
            >
              {imageState === 'saving'
                ? '이미지 만드는 중'
                : '결과 이미지 저장'}
            </Styled.SecondaryButton>
            {imageState === 'error' && (
              <Styled.ResultLine role='alert'>
                이미지를 저장하지 못했어요. 다시 시도해 주세요.
              </Styled.ResultLine>
            )}
            <Styled.SecondaryButton type='button' onClick={handleRetry}>
              다시 하기
            </Styled.SecondaryButton>
          </Styled.Actions>
        )}
      </Styled.Page>
    );
  }

  if (!started) {
    const handleStart = () => {
      trackEvent(USER_EVENT.QUIZ_STARTED, { quiz: QUIZ_ID, source: 'intro' });
      setStarted(true);
    };
    return <ClubTypeIntro total={TOTAL} onStart={handleStart} />;
  }

  const handleSelect = (optionIndex: number) => {
    // 칸을 칠하고 넘어가는 시점에 보낸다. 칠하는 중 화면을 떠나면 여기까지 오지 않는다
    const question = CLUB_TYPE_QUESTIONS[index];
    const option = question.options[optionIndex];
    const previous = answers[index];
    const isChanged = previous !== undefined && previous !== optionIndex;
    trackEvent(USER_EVENT.QUIZ_QUESTION_ANSWERED, {
      quiz: QUIZ_ID,
      question_number: index + 1,
      option_number: optionIndex + 1,
      // 번호만으로는 대시보드에서 어떤 문항인지 다시 찾아 맞춰야 하므로 문구와 점수 유형을 같이 싣는다
      question_text: question.text,
      option_label: option.label,
      option_types: Object.keys(option.points),
      is_changed: isChanged,
    });
    const next = [...answers];
    next[index] = optionIndex;
    if (index + 1 === TOTAL) {
      const [type] = rankClubTypes(next);
      trackEvent(USER_EVENT.QUIZ_COMPLETED, { quiz: QUIZ_ID, type });
      // 결과에서 뒤로 와도 마지막 문항에 고른 칸이 보이게 저장해 둔다
      setAnswers(next);
      navigate(`/club-type?a=${next.join('')}`, {
        state: { recommendationStart: Math.random() },
      });
      return;
    }
    setAnswers(next);
    setIndex(index + 1);
  };

  return (
    <ClubTypeQuiz
      key={index}
      question={CLUB_TYPE_QUESTIONS[index]}
      index={index}
      total={TOTAL}
      previousAnswer={answers[index]}
      onSelect={handleSelect}
      onBack={index > 0 ? () => setIndex(index - 1) : undefined}
    />
  );
};

export default ClubTypePage;

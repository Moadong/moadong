import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import ClubTypeIntro from './components/ClubTypeIntro';
import ClubTypeQuiz from './components/ClubTypeQuiz';
import ClubTypeResult from './components/ClubTypeResult';
import { QUIZ_ID } from './constants/quizId';
import { RESULT_VERSION } from './constants/resultVersion';
import { CLUB_TYPE_ORDER, CLUB_TYPE_QUESTIONS } from './data/clubTypeData';
import {
  parseAnswers,
  rankClubTypes,
  resultReasons,
} from './utils/rankClubTypes';

const TOTAL = CLUB_TYPE_QUESTIONS.length;

/**
 * 내 결과는 기존 ?a= 주소로 복원하고 공유할 때는 ?friend= 유형만 전달한다.
 */
const ClubTypePage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [started, setStarted] = useState(false);
  // 이전 문항으로 돌아가도 뒤쪽 답은 지우지 않는다. 다시 넘어가면 고른 칸이 칠해진 채로 보인다
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const trackEvent = useMixpanelTrack();
  useTrackPageView(PAGE_VIEW.CLUB_TYPE_PAGE);

  const parsed = parseAnswers(searchParams.get('a'));

  const friendType = CLUB_TYPE_ORDER.find(
    (id) => id === searchParams.get('friend'),
  );
  const ranking = parsed ? rankClubTypes(parsed) : null;
  const mainId = ranking?.[0] ?? friendType;
  if (mainId) {
    const handleRetry = () => {
      if (parsed)
        trackEvent(USER_EVENT.QUIZ_RETRY_BUTTON_CLICKED, {
          quiz: QUIZ_ID,
          type: mainId,
        });
      // 시작 화면을 건너뛰고 바로 Q1로 가므로 퍼널의 시작도 여기서 남긴다
      trackEvent(USER_EVENT.QUIZ_STARTED, {
        quiz: QUIZ_ID,
        source: parsed ? 'retry' : 'friend',
      });
      setAnswers([]);
      setIndex(0);
      setStarted(true);
      navigate('/club-type');
    };

    return (
      <ClubTypeResult
        categories={ranking ?? [mainId]}
        ownLines={
          parsed ? resultReasons(parsed, mainId, searchParams.get('v')) : null
        }
        onRetry={handleRetry}
      />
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
      // 쿼리만 바뀌면 공통 ScrollToTop이 실행되지 않는다. 상세에서 돌아올 때는 위치를 유지한다.
      window.scrollTo(0, 0);
      navigate(`/club-type?a=${next.join('')}&v=${RESULT_VERSION}`, {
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

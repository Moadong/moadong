import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ResponsiveSheet from '@/components/common/ResponsiveSheet/ResponsiveSheet';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import useShare from '@/hooks/useShare';
import RecommendedClubs from '@/pages/PeacePage/components/RecommendedClubs/RecommendedClubs';
import { colors } from '@/styles/theme/colors';
import { Club } from '@/types/club';
import { CLUB_TYPE_QUESTIONS, CLUB_TYPES, ClubTypeId } from './clubTypeData';
import * as Styled from './ClubTypePage.styles';
import ClubTypeAnimal from './components/ClubTypeAnimal';
import ClubTypeCloset from './components/ClubTypeCloset';
import ClubTypeIntro from './components/ClubTypeIntro';
import ClubTypeQuiz from './components/ClubTypeQuiz';
import { parseAnswers, rankClubTypes } from './rankClubTypes';
import useClubTypeCloset, { ClosetItemId } from './useClubTypeCloset';

const TITLE = '나의 동아리 주캐·부캐 찾기';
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

/** 캐릭터 그림·이름·설명·태그. 주캐 카드와 부캐 시트가 같이 쓴다. 꾸미기 아이템은 주캐에만 입힌다 */
const TypeProfile = ({
  id,
  inSheet = false,
  items,
}: {
  id: ClubTypeId;
  inSheet?: boolean;
  items?: ClosetItemId[];
}) => {
  const type = CLUB_TYPES[id];
  return (
    <>
      <Styled.Portrait>
        <ClubTypeAnimal id={id} size={176} items={items} />
      </Styled.Portrait>
      {/* 시트 안에서는 페이지 제목(h1) 아래 단계로 둔다 */}
      <Styled.ResultName as={inSheet ? 'h2' : 'h1'}>
        {type.name}
      </Styled.ResultName>
      {type.description.map((line) => (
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
 * 동아리 유형 테스트. 답은 URL `?a=`에만 담아서 결과 링크를 그대로 공유할 수 있다.
 * `a`가 형식에 맞으면 결과를, 아니면 퀴즈를 보여 준다.
 */
const ClubTypePage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [started, setStarted] = useState(false);
  // 이전 문항으로 돌아가도 뒤쪽 답은 지우지 않는다. 다시 넘어가면 고른 칸이 칠해진 채로 보인다
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const { handleShare } = useShare();
  const [isSubOpen, setIsSubOpen] = useState(false);
  const trackEvent = useMixpanelTrack();
  const closet = useClubTypeCloset();
  useTrackPageView(PAGE_VIEW.CLUB_TYPE_PAGE);

  const parsed = parseAnswers(searchParams.get('a'));

  if (parsed) {
    const [mainId, subId] = rankClubTypes(parsed);
    const main = CLUB_TYPES[mainId];
    const sub = CLUB_TYPES[subId];
    const accent = ACCENT[mainId];

    /** 아이템이 처음 열릴 때만 보낸다. 이미 열린 아이템이면 아무것도 하지 않는다 */
    const unlockItem = (id: ClosetItemId) => {
      if (!closet.unlock(id)) return;
      trackEvent(USER_EVENT.QUIZ_ITEM_UNLOCKED, {
        quiz: QUIZ_ID,
        item_id: id,
        type: mainId,
      });
    };

    const handleItemToggle = (id: ClosetItemId) => {
      const isEquipped = closet.toggleEquipped(id);
      if (isEquipped === null) return;
      trackEvent(USER_EVENT.QUIZ_ITEM_EQUIPPED, {
        quiz: QUIZ_ID,
        item_id: id,
        type: mainId,
        is_equipped: isEquipped,
      });
    };

    const handleRetry = () => {
      trackEvent(USER_EVENT.QUIZ_RETRY_BUTTON_CLICKED, {
        quiz: QUIZ_ID,
        type: mainId,
      });
      // 시작 화면을 건너뛰고 바로 Q1로 가므로 퍼널의 시작도 여기서 남긴다
      trackEvent(USER_EVENT.QUIZ_STARTED, { quiz: QUIZ_ID });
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
      // 공유 창·알림이 뜨기 전에 열어 둬야 돌아왔을 때 학사모가 바로 보인다
      unlockItem('cap');
      const url = window.location.href;
      handleShare({
        title: TITLE,
        text: `나의 동아리 주캐는 '${main.name}'! 너는 뭐야?\n${url}`,
        url,
      });
    };

    const handleSubOpen = () => {
      trackEvent(USER_EVENT.QUIZ_SUB_TYPE_OPENED, {
        quiz: QUIZ_ID,
        type: mainId,
        sub: subId,
      });
      unlockItem('badge');
      setIsSubOpen(true);
    };

    /** 추천 동아리 클릭. role로 주캐 추천인지 부캐 추천인지 가른다 */
    const trackClubClick = (role: 'main' | 'sub') => (club: Club) => {
      trackEvent(USER_EVENT.RECOMMENDED_CLUB_CLICKED, {
        quiz: QUIZ_ID,
        type: mainId,
        sub: subId,
        role,
        club_id: club.id,
        club_name: club.name,
      });
      // 동아리 상세로 넘어가도 저장소에 남아 돌아오면 가방을 멘 채로 보인다
      unlockItem('bag');
    };

    return (
      <Styled.Page>
        <Styled.Eyebrow>나의 동아리 주캐는</Styled.Eyebrow>
        <Styled.ResultCard $accent={accent}>
          <TypeProfile id={mainId} items={closet.equipped} />
          <Styled.SubType type='button' onClick={handleSubOpen}>
            <Styled.SubBadge>
              <ClubTypeAnimal id={subId} size={40} />
            </Styled.SubBadge>
            <Styled.SubText>
              부캐는 <strong>{sub.subPhrase}</strong> ({sub.id})
            </Styled.SubText>
            <Styled.SubMore>부캐 보기</Styled.SubMore>
          </Styled.SubType>
        </Styled.ResultCard>

        <ClubTypeCloset
          unlocked={closet.unlocked}
          equipped={closet.equipped}
          accent={accent}
          onToggle={handleItemToggle}
        />

        <Styled.Section>
          <Styled.SectionTitle>이런 동아리에서 빛나요</Styled.SectionTitle>
          <Styled.ResultLine>{main.shinesIn}</Styled.ResultLine>
          <RecommendedClubs
            category={mainId}
            accent={accent}
            onClubClick={trackClubClick('main')}
          />
        </Styled.Section>

        <Styled.Actions>
          <Styled.PrimaryButton type='button' onClick={handleShareClick}>
            결과 공유하기
          </Styled.PrimaryButton>
          <Styled.SecondaryButton type='button' onClick={handleRetry}>
            다시 하기
          </Styled.SecondaryButton>
        </Styled.Actions>

        <ResponsiveSheet isOpen={isSubOpen} onClose={() => setIsSubOpen(false)}>
          <Styled.SheetBody>
            <Styled.Eyebrow>나의 동아리 부캐는</Styled.Eyebrow>
            <TypeProfile id={subId} inSheet />
            <Styled.Section>
              <Styled.SectionTitle>이런 동아리도 잘 맞아요</Styled.SectionTitle>
              <Styled.ResultLine>{sub.shinesIn}</Styled.ResultLine>
              <RecommendedClubs
                category={subId}
                accent={ACCENT[subId]}
                onClubClick={trackClubClick('sub')}
              />
            </Styled.Section>
          </Styled.SheetBody>
        </ResponsiveSheet>
      </Styled.Page>
    );
  }

  if (!started) {
    const handleStart = () => {
      trackEvent(USER_EVENT.QUIZ_STARTED, { quiz: QUIZ_ID });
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
      const [type, sub] = rankClubTypes(next);
      trackEvent(USER_EVENT.QUIZ_COMPLETED, { quiz: QUIZ_ID, type, sub });
      // 결과에서 뒤로 와도 마지막 문항에 고른 칸이 보이게 저장해 둔다
      setAnswers(next);
      navigate(`/club-type?a=${next.join('')}`);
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

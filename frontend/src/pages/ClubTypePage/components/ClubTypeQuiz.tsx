import { useEffect, useRef, useState } from 'react';
import { ClubTypeQuestion } from '../data/clubTypeData';
import * as Styled from './ClubTypeQuiz.styles';

/** 칸이 칠해진 걸 보여 준 뒤 다음 문항으로 넘어가기까지의 시간 */
const MARK_DELAY_MS = 260;

/** 진행 점 하나의 상태. 지나온 문항·지금 문항·남은 문항 */
const getDotState = (dot: number, current: number) => {
  if (dot < current) return 'done';
  if (dot === current) return 'now';
  return 'todo';
};

interface ClubTypeQuizProps {
  question: ClubTypeQuestion;
  /** 0부터 센 현재 문항 번호 */
  index: number;
  total: number;
  /** 이전 문항으로 돌아왔을 때 전에 고른 보기. 처음 푸는 문항이면 없다 */
  previousAnswer?: number;
  onSelect: (optionIndex: number) => void;
  /** 첫 문항에서는 넘기지 않는다 */
  onBack?: () => void;
}

/**
 * 문항은 칠판에, 보기는 OMR 답안지에. 부모가 문항마다 key를 바꿔 다시 마운트하므로
 * 칠한 칸 상태는 문항 하나 안에서만 산다.
 */
const ClubTypeQuiz = ({
  question,
  index,
  total,
  previousAnswer,
  onSelect,
  onBack,
}: ClubTypeQuizProps) => {
  // 방금 칠해서 다음 문항으로 넘어가기를 기다리는 보기
  const [pending, setPending] = useState<number | null>(null);
  const isMarking = pending !== null;
  const marked = pending ?? previousAnswer;

  const questionRef = useRef<HTMLHeadingElement>(null);

  // 문항마다 다시 마운트되므로, 방금 누른 버튼이 사라져도 키보드·스크린리더가 새 문항부터 읽게 한다
  useEffect(() => {
    questionRef.current?.focus();
  }, []);

  // 칠한 뒤 잠깐 보여 주고 넘긴다. 그 사이 화면을 떠나면(뒤로가기 등) 예약을 취소해서
  // 떠난 화면이 결과로 이동시키거나 완료 이벤트를 보내지 않게 한다
  useEffect(() => {
    if (pending === null) return;
    const timer = setTimeout(() => onSelect(pending), MARK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pending, onSelect]);

  const handleMark = (optionIndex: number) => {
    // 칠하는 중에 다른 칸을 또 눌러도 처음 고른 답만 넘긴다
    if (isMarking) return;
    setPending(optionIndex);
  };

  return (
    <Styled.Page>
      <Styled.Board>
        <Styled.BoardTop>
          <Styled.QuestionNumber>Q{index + 1}</Styled.QuestionNumber>
          <Styled.Dots
            role='img'
            aria-label={`${total}문항 중 ${index + 1}번째`}
          >
            {Array.from({ length: total }, (_, i) => (
              <Styled.Dot key={i} $state={getDotState(i, index)} />
            ))}
          </Styled.Dots>
        </Styled.BoardTop>
        <Styled.Question ref={questionRef} tabIndex={-1}>
          {question.text}
        </Styled.Question>
        <Styled.Ledge />
      </Styled.Board>

      <Styled.Sheet>
        <Styled.TimingMarks aria-hidden />
        <Styled.SheetFrame>
          <Styled.SheetHeader>
            <span>답안 표기란</span>
            <Styled.SheetNote>하나만 골라 칠해 주세요</Styled.SheetNote>
          </Styled.SheetHeader>
          <Styled.Options>
            {question.options.map((option, i) => (
              <li key={option.label}>
                <Styled.Option
                  type='button'
                  aria-pressed={marked === i}
                  onClick={() => handleMark(i)}
                >
                  <Styled.Bubble $marked={marked === i} aria-hidden>
                    {i + 1}
                  </Styled.Bubble>
                  {option.label}
                </Styled.Option>
              </li>
            ))}
          </Styled.Options>
        </Styled.SheetFrame>
      </Styled.Sheet>

      {onBack && (
        // 칠하는 중에 돌아가면 예약된 답이 뒤늦게 들어가므로 막는다
        <Styled.BackButton type='button' onClick={onBack} disabled={isMarking}>
          이전 문항
        </Styled.BackButton>
      )}
    </Styled.Page>
  );
};

export default ClubTypeQuiz;

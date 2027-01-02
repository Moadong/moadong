import {
  INSIGHT_RESULT_VERSION,
  PROFILE_RESULT_VERSION,
} from '../constants/resultVersion';
import {
  CLUB_TYPE_ORDER,
  CLUB_TYPE_QUESTIONS,
  CLUB_TYPES,
  ClubTypeId,
} from '../data/clubTypeData';

/** 문항 수만큼 0~3 숫자를 이은 문자열. 결과 링크의 `?a=` 값이다 */
export const ANSWERS_PATTERN = new RegExp(
  `^[0-3]{${CLUB_TYPE_QUESTIONS.length}}$`,
);

/** answers[i] = i번째 문항에서 고른 보기 인덱스. 문항 수와 길이가 같아야 한다 */
export const scoreClubTypes = (
  answers: number[],
): Record<ClubTypeId, number> => {
  if (answers.length !== CLUB_TYPE_QUESTIONS.length) {
    throw new Error(
      `answers must have ${CLUB_TYPE_QUESTIONS.length} items, got ${answers.length}`,
    );
  }

  const scores = Object.fromEntries(
    CLUB_TYPE_ORDER.map((id) => [id, 0]),
  ) as Record<ClubTypeId, number>;

  answers.forEach((optionIndex, i) => {
    const { points } = CLUB_TYPE_QUESTIONS[i].options[optionIndex];
    for (const [id, point] of Object.entries(points)) {
      scores[id as ClubTypeId] += point;
    }
  });

  return scores;
};

/** 한 보기에서 2점을 통째로 받은 횟수. 1점씩 나눈 보기보다 그 성향을 분명히 고른 것으로 본다 */
const countSolo = (answers: number[], id: ClubTypeId) =>
  answers.filter(
    (optionIndex, i) =>
      CLUB_TYPE_QUESTIONS[i].options[optionIndex].points[id] === 2,
  ).length;

/** 마지막으로 점수를 받은 문항 번호. 점수가 없으면 -1 */
const lastScoredAt = (answers: number[], id: ClubTypeId) => {
  for (let i = answers.length - 1; i >= 0; i--) {
    if (CLUB_TYPE_QUESTIONS[i].options[answers[i]].points[id]) return i;
  }
  return -1;
};

/**
 * 점수 내림차순. [0]이 최종 결과.
 * 총점이 정수라 동점이 잦다(무작위 응답 기준 주캐 동점 약 21%). 고정 순서로만 가르면
 * 앞 순서 유형이 몰리므로, 단독 2점 횟수 → 마지막으로 점수 받은 문항 → CLUB_TYPE_ORDER 순으로 가른다.
 */
export const rankClubTypes = (answers: number[]): ClubTypeId[] => {
  const scores = scoreClubTypes(answers);
  return [...CLUB_TYPE_ORDER].sort(
    (a, b) =>
      scores[b] - scores[a] ||
      countSolo(answers, b) - countSolo(answers, a) ||
      lastScoredAt(answers, b) - lastScoredAt(answers, a),
  );
};

/** URL의 `a` 값을 답 배열로 바꾼다. 형식이 틀리면 null */
export const parseAnswers = (raw: string | null): number[] | null =>
  raw && ANSWERS_PATTERN.test(raw) ? [...raw].map(Number) : null;

/**
 * 단독 득점과 뒤 문항을 우선한다. 주소를 만들 당시의 보기로 근거를 복원한다.
 * 버전이 없는 주소는 근거 두 줄, 이후 버전은 성향과 첫 근거를 보여 준다.
 */
export const resultReasons = (
  answers: number[],
  type: ClubTypeId,
  version: string | null,
) => {
  const reasons = answers
    .map((answer, i) => CLUB_TYPE_QUESTIONS[i].options[answer])
    .reverse()
    .filter((option) => option.points[type])
    .sort((a, b) => (b.points[type] ?? 0) - (a.points[type] ?? 0))
    .slice(0, 2);

  if (version === PROFILE_RESULT_VERSION)
    return [CLUB_TYPES[type].insight, reasons[0].reason];
  if (version === INSIGHT_RESULT_VERSION)
    return [CLUB_TYPES[type].insight, reasons[0].v2Reason ?? reasons[0].reason];
  return reasons.map(
    (option) => option.legacyReason ?? option.v2Reason ?? option.reason,
  );
};

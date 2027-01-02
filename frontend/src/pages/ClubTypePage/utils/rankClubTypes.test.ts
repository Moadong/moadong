import { CLUB_TYPE_ORDER, CLUB_TYPE_QUESTIONS } from '../data/clubTypeData';
import { parseAnswers, rankClubTypes, scoreClubTypes } from './rankClubTypes';

describe('동아리 유형 테스트 데이터', () => {
  it('모든 보기의 점수 합은 2이고 채점 유형만 쓴다', () => {
    CLUB_TYPE_QUESTIONS.forEach((q) => {
      expect(q.options).toHaveLength(4);
      q.options.forEach((option) => {
        const ids = Object.keys(option.points);
        ids.forEach((id) => expect(CLUB_TYPE_ORDER).toContain(id));
        const sum = Object.values(option.points).reduce((a, b) => a + b, 0);
        expect(sum).toBe(2);
      });
    });
  });

  it('유형별로 받을 수 있는 최대 점수 차이가 1 이하다', () => {
    const max = CLUB_TYPE_ORDER.map((id) =>
      CLUB_TYPE_QUESTIONS.reduce(
        (acc, q) => acc + Math.max(...q.options.map((o) => o.points[id] ?? 0)),
        0,
      ),
    );
    expect(Math.max(...max) - Math.min(...max)).toBeLessThanOrEqual(1);
  });
});

describe('rankClubTypes', () => {
  it('총점은 항상 문항 수의 2배다', () => {
    const scores = scoreClubTypes(Array(10).fill(1));
    const total = Object.values(scores).reduce((a, b) => a + b, 0);
    expect(total).toBe(CLUB_TYPE_QUESTIONS.length * 2);
  });

  it('운동 보기만 고르면 주캐는 운동이다', () => {
    const answers = CLUB_TYPE_QUESTIONS.map((q) => {
      const i = q.options.findIndex((o) => o.points['운동'] === 2);
      return i === -1 ? 0 : i;
    });
    expect(rankClubTypes(answers)[0]).toBe('운동');
  });

  it('점수가 내림차순이다', () => {
    const answers = [3, 2, 0, 1, 3, 1, 3, 0, 2, 3];
    const ranked = rankClubTypes(answers);
    const scores = scoreClubTypes(answers);
    for (let i = 1; i < ranked.length; i++) {
      expect(scores[ranked[i - 1]]).toBeGreaterThanOrEqual(scores[ranked[i]]);
    }
  });

  it('동점이면 한 보기에서 2점을 통째로 받은 횟수가 많은 유형이 앞선다', () => {
    // 봉사·취미교양 동점, 단독 2점은 취미교양이 더 많다. 고정 순서였다면 봉사가 이겼다
    const answers = [1, 1, 1, 3, 1, 1, 3, 0, 0, 0];
    const scores = scoreClubTypes(answers);
    expect(scores['봉사']).toBe(scores['취미교양']);
    expect(rankClubTypes(answers)[0]).toBe('취미교양');
  });

  it('단독 2점 횟수도 같으면 더 뒤 문항에서 점수를 받은 유형이 앞선다', () => {
    // 운동·공연 동점, 마지막 점수는 운동 Q5·공연 Q10. 고정 순서였다면 운동이 이겼다
    const answers = [3, 0, 1, 1, 0, 0, 0, 0, 0, 0];
    const scores = scoreClubTypes(answers);
    expect(scores['운동']).toBe(scores['공연']);
    expect(rankClubTypes(answers)[0]).toBe('공연');
  });
});

describe('parseAnswers', () => {
  it('문항 수만큼 0~3 숫자면 배열로 바꾼다', () => {
    expect(parseAnswers('0123012301')).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1]);
  });

  it.each([null, '', '012', '01230123014', '012301230x'])(
    '형식이 틀리면 null이다: %s',
    (raw) => {
      expect(parseAnswers(raw)).toBeNull();
    },
  );
});

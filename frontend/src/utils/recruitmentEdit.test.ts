import { periodChanges, readPeriod, samePeriod } from './recruitmentEdit';

const draft = {
  start: new Date('2026-10-01T01:00:01.001Z'),
  end: new Date('2026-10-08T03:00:42.590Z'),
};

describe('모집 기간 비교와 전송', () => {
  it('상세 조회와 같은 분이면 초와 밀리초만으로 충돌하지 않는다', () => {
    const latest = readPeriod({
      recruitmentStart: '2026.10.01 10:00',
      recruitmentEnd: '2026.10.08 12:00',
    });
    expect(samePeriod(draft, latest)).toBe(true);
  });

  it('1밀리초 차이라도 분 경계를 넘으면 서로 다른 기간이다', () => {
    expect(
      samePeriod(
        { ...draft, end: new Date('2026-10-08T14:59:59.999Z') },
        { ...draft, end: new Date('2026-10-08T15:00:00.000Z') },
      ),
    ).toBe(false);
  });

  it('미정과 자정은 구분하고 비교 후에도 원래 시각을 전송한다', () => {
    expect(
      samePeriod(
        { start: null, end: null },
        { start: new Date(0), end: new Date(0) },
      ),
    ).toBe(false);
    samePeriod(draft, {
      start: new Date('2026-10-01T01:00:00Z'),
      end: new Date('2026-10-08T03:00:00Z'),
    });
    expect(periodChanges(draft)).toEqual({
      recruitmentStart: '2026-10-01T01:00:01.001Z',
      recruitmentEnd: '2026-10-08T03:00:42.590Z',
    });
  });
});

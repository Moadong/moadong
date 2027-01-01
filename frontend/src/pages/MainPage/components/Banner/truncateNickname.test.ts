import truncateNickname from './truncateNickname';

describe('truncateNickname', () => {
  it('5자 이하면 그대로 반환한다', () => {
    expect(truncateNickname('모아동', 5)).toBe('모아동');
    expect(truncateNickname('12345', 5)).toBe('12345');
  });

  it('5자 초과면 잘라서 ...을 붙인다', () => {
    expect(truncateNickname('모아동런너게임', 5)).toBe('모아동런너...');
    expect(truncateNickname('123456', 5)).toBe('12345...');
  });

  it('이모지를 코드 포인트 단위로 자른다', () => {
    expect(truncateNickname('😀😀😀😀😀😀', 5)).toBe('😀😀😀😀😀...');
    expect(truncateNickname('가😀나😀다😀', 5)).toBe('가😀나😀다...');
  });

  it('빈 문자열은 그대로 반환한다', () => {
    expect(truncateNickname('', 5)).toBe('');
  });

  it('정확히 max 길이면 자르지 않는다', () => {
    expect(truncateNickname('가나다라마', 5)).toBe('가나다라마');
  });
});

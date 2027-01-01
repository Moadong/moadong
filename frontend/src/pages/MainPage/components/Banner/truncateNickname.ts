/**
 * 코드 포인트 단위로 문자열을 자르고, 초과 시 '...'을 붙인다.
 * 이모지 등 서로게이트 쌍이 깨지지 않는다.
 */
const truncateNickname = (s: string, max: number): string => {
  const chars = [...s];
  return chars.length > max ? chars.slice(0, max).join('') + '...' : s;
};

export default truncateNickname;

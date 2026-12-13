import { ApiError, NetworkError } from '@/errors';
import { getRunnerScoreRejectionCode } from './useRunnerLeaderboard';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost',
}));

describe('getRunnerScoreRejectionCode', () => {
  it.each(['990-3', '990-4'])('%s 거절이면 코드를 돌려준다', (code) => {
    const error = new ApiError(400, 'Bad Request', code);
    expect(getRunnerScoreRejectionCode(error)).toBe(code);
  });

  it('런 토큰 검증이 아닌 400(@Max 초과 등)은 거절로 보지 않는다', () => {
    const error = new ApiError(400, 'Bad Request', 'BAD_REQUEST');
    expect(getRunnerScoreRejectionCode(error)).toBeNull();
  });

  it('닉네임 중복(990-1)은 거절로 보지 않는다', () => {
    const error = new ApiError(409, 'Conflict', '990-1');
    expect(getRunnerScoreRejectionCode(error)).toBeNull();
  });

  it('네트워크 오류는 거절로 보지 않는다', () => {
    expect(getRunnerScoreRejectionCode(new NetworkError())).toBeNull();
  });
});

import { getRunnerLastWeekChampions, getRunnerLeaderboard } from './runner';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost',
}));

it('주간 랭킹은 일간 경로 대신 이번 주와 지난주 전용 경로로 조회한다', async () => {
  fetchMock.resetMocks();
  fetchMock.mockResponse(JSON.stringify({ data: [] }), {
    headers: { 'content-type': 'application/json' },
  });
  await getRunnerLeaderboard();
  await getRunnerLastWeekChampions();
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    'http://localhost/api/runner/leaderboard/this-week',
    'http://localhost/api/runner/leaderboard/last-week',
  ]);
});

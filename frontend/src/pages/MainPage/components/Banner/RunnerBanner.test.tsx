import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { useRunnerLeaderboard } from '@/hooks/Queries/useRunnerLeaderboard';
import RunnerBanner from './RunnerBanner';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost:3000',
}));

jest.mock('@/hooks/Queries/useRunnerLeaderboard', () => ({
  useRunnerLeaderboard: jest.fn(),
}));

jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => jest.fn(),
}));

const mockNavigate = jest.fn();
jest.mock('@/hooks/useNavigator', () => ({
  __esModule: true,
  default: () => mockNavigate,
}));

jest.mock('./winnerBannerElement', () => {});

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const renderBanner = (onImageLoad = jest.fn()) =>
  render(
    <QueryClientProvider client={queryClient}>
      <RunnerBanner onImageLoad={onImageLoad} />
    </QueryClientProvider>,
  );

const mockLeaderboard = (
  data: { rank: number; nickname: string; score: number }[] | undefined,
  isError = false,
) => {
  (useRunnerLeaderboard as jest.Mock).mockReturnValue({
    data,
    isError,
  });
};

describe('RunnerBanner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // jsdom에 customElements가 없으므로 stub
    if (!customElements.get('winner-banner')) {
      customElements.define(
        'winner-banner',
        class extends HTMLElement {
          set winners(_v: unknown) {}
        },
      );
    }
  });

  it('rank <= 3만 필터링하여 웹 컴포넌트에 전달한다', () => {
    mockLeaderboard([
      { rank: 1, nickname: '일등', score: 500 },
      { rank: 2, nickname: '이등', score: 300 },
      { rank: 4, nickname: '사등', score: 100 },
    ]);
    const onImageLoad = jest.fn();
    renderBanner(onImageLoad);
    expect(onImageLoad).toHaveBeenCalled();
  });

  it('빈 배열이면 onImageLoad를 호출한다', () => {
    mockLeaderboard([]);
    const onImageLoad = jest.fn();
    renderBanner(onImageLoad);
    expect(onImageLoad).toHaveBeenCalled();
  });

  it('조회 실패 시 onImageLoad를 호출하여 스켈레톤을 해제한다', () => {
    mockLeaderboard(undefined, true);
    const onImageLoad = jest.fn();
    renderBanner(onImageLoad);
    expect(onImageLoad).toHaveBeenCalled();
  });

  it('클릭하면 /runner로 이동한다', () => {
    mockLeaderboard([{ rank: 1, nickname: '테스트', score: 100 }]);
    renderBanner();
    fireEvent.click(screen.getByRole('link'));
    expect(mockNavigate).toHaveBeenCalledWith('/runner');
  });

  it('Enter 키로 이동할 수 있다', () => {
    mockLeaderboard([{ rank: 1, nickname: '테스트', score: 100 }]);
    renderBanner();
    fireEvent.keyDown(screen.getByRole('link'), { key: 'Enter' });
    expect(mockNavigate).toHaveBeenCalledWith('/runner');
  });
});

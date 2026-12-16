import { ReactNode, Suspense } from 'react';
import {
  createMemoryRouter,
  RouterProvider,
  useParams,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { getClubDetail } from '@/apis/club';
import { clubQueries, useGetClubDetail } from '@/hooks/Queries/useClub';
import PrefetchClubDetail from './PrefetchClubDetail';

jest.mock('@/apis/club', () => ({
  getClubDetail: jest.fn(),
}));

const mockedGetClubDetail = getClubDetail as jest.Mock;

/** 페이지(`ClubDetailPage`)와 같은 방식으로 파라미터를 읽어 상세를 받는다 */
const DetailPage = () => {
  const { clubId, clubName } = useParams<{
    clubId: string;
    clubName: string;
  }>();
  const { data } = useGetClubDetail((clubName ?? clubId) || '');
  return <div>{data ? `loaded:${data.name}` : 'loading'}</div>;
};

/** 페이지 청크가 아직 오지 않아 렌더가 멈춘 상태 */
const NeverLoadingPage = () => {
  throw new Promise(() => {});
};

const renderDetailRoute = (
  entry: string,
  page: ReactNode,
  queryClient = new QueryClient(),
) => {
  const element = (
    <PrefetchClubDetail>
      <Suspense fallback={null}>{page}</Suspense>
    </PrefetchClubDetail>
  );
  const router = createMemoryRouter(
    [
      { path: '/clubDetail/:clubId', element },
      { path: '/clubDetail/@:clubName', element },
    ],
    { initialEntries: [entry] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
};

describe('PrefetchClubDetail', () => {
  beforeEach(() => {
    mockedGetClubDetail.mockReset();
    mockedGetClubDetail.mockResolvedValue({
      name: '모아동',
      logo: '',
      feeds: [],
    });
  });

  // `@:clubName`은 리터럴 경로라 `@이름`도 `:clubId`가 `@`째로 받는다
  it.each([
    ['/clubDetail/42', '42'],
    ['/clubDetail/@UCDC', '@UCDC'],
  ])(
    '%s: 미리 보낸 요청을 페이지가 이어받아 상세 요청은 한 번만 나간다',
    async (entry, clubParam) => {
      renderDetailRoute(entry, <DetailPage />);

      await screen.findByText('loaded:모아동');
      expect(mockedGetClubDetail).toHaveBeenCalledTimes(1);
      expect(mockedGetClubDetail).toHaveBeenCalledWith(clubParam);
    },
  );

  it('같은 키의 쿼리가 요청 없이 먼저 만들어져 있어도, 페이지가 뜨기 전에 요청을 보낸다', async () => {
    // 캐시 복원 중에 FloatingButtonGroup이 같은 키로 쿼리만 만들어 두는 상황
    const queryClient = new QueryClient();
    queryClient.getQueryCache().build(queryClient, {
      queryKey: clubQueries.detail('@UCDC').queryKey,
    });

    renderDetailRoute('/clubDetail/@UCDC', <NeverLoadingPage />, queryClient);

    await waitFor(() =>
      expect(mockedGetClubDetail).toHaveBeenCalledWith('@UCDC'),
    );
    expect(mockedGetClubDetail).toHaveBeenCalledTimes(1);
  });
});

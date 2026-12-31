import '@testing-library/jest-dom';
import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'styled-components';
import { useGetBanners } from '@/hooks/Queries/useBanner';
import { theme } from '@/styles/theme';
import Banner from './Banner';

const ORIGINAL_URL = 'https://banner.moadong.com/web/x.png';
const TRANSFORM_URL =
  'https://banner.moadong.com/cdn-cgi/image/format=auto,width=2360,height=2360,fit=scale-down,onerror=redirect/web/x.png';

// constants/api가 import.meta를 쓰는데 jest에서 파싱되지 않는다
jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost:3000',
}));

jest.mock('@/hooks/Queries/useBanner', () => ({
  useGetBanners: jest.fn(),
}));

jest.mock('@/hooks/useDevice', () => ({
  __esModule: true,
  default: () => ({ isMobile: false }),
}));

jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => jest.fn(),
}));

jest.mock('@/hooks/useNavigator', () => ({
  __esModule: true,
  default: () => jest.fn(),
}));

jest.mock('./RunnerBanner', () => ({
  __esModule: true,
  default: () => <div data-testid="runner-banner" />,
}));

// jsdom에서 Swiper는 슬라이드를 렌더하지 않아 슬라이드만 그대로 내보낸다
jest.mock('swiper/react', () => ({
  Swiper: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SwiperSlide: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
jest.mock('swiper/modules', () => ({ Autoplay: {}, Navigation: {} }));

const mockBanners = (imageUrl: string) => {
  (useGetBanners as jest.Mock).mockReturnValue({
    data: [{ id: 'b1', imageUrl, linkTo: null, alt: '배너' }],
    isPending: false,
    isFetched: true,
  });
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const renderBanner = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <Banner />
      </ThemeProvider>
    </QueryClientProvider>,
  );

// BannerWrapper의 첫 자식은 이미지가 로드되기 전에만 있는 스켈레톤 오버레이다
const getWrapperChildCount = (container: HTMLElement) =>
  container.firstElementChild?.firstElementChild?.childElementCount;

describe('Banner 이미지 오류 처리', () => {
  it('변환 URL이 실패하면 원본으로 바꾸고, 원본도 실패하면 숨기고 스켈레톤을 걷는다', () => {
    mockBanners(ORIGINAL_URL);
    const { container } = renderBanner();
    const img = screen.getByRole('img', { name: '배너' });
    const countBefore = getWrapperChildCount(container);

    expect(img.getAttribute('src')).toBe(TRANSFORM_URL);

    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe(ORIGINAL_URL);
    expect(img.style.display).not.toBe('none');
    expect(getWrapperChildCount(container)).toBe(countBefore);

    fireEvent.error(img);
    expect(img.style.display).toBe('none');
    expect(getWrapperChildCount(container)).toBe((countBefore ?? 0) - 1);
  });

  it('변환할 수 없는 URL은 첫 오류에서 바로 숨긴다', () => {
    mockBanners('/assets/banner.png');
    renderBanner();
    const img = screen.getByRole('img', { name: '배너' });

    expect(img.getAttribute('src')).toBe('/assets/banner.png');

    fireEvent.error(img);
    expect(img.style.display).toBe('none');
  });
});

describe('Banner 이동 버튼', () => {
  it('러너 배너 포함 2장 이상이면 이동 버튼을 보여 준다', () => {
    mockBanners('/a.png');
    renderBanner();
    // 러너 배너 + 이미지 배너 1장 = 2장이므로 이동 버튼이 보인다
    expect(screen.getByLabelText('다음 배너')).toBeInTheDocument();
  });
});

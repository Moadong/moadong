import { Suspense } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import AppLayout from './AppLayout';

jest.mock('@/utils/isInAppWebView', () => ({
  __esModule: true,
  default: () => true,
}));

jest.mock('@/hooks/useDevice', () => ({
  __esModule: true,
  default: () => ({ isMobile: false }),
}));

jest.mock('@/hooks/Queries/usePromotionNotification', () => ({
  __esModule: true,
  default: () => undefined,
}));

jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => jest.fn(),
}));

/** 페이지 청크가 아직 오지 않아 렌더가 멈춘 상태 */
const NeverLoadingPage = () => {
  throw new Promise(() => {});
};

describe('AppLayout', () => {
  it('하위 페이지가 청크를 기다리는 동안에도 바텀네비는 남는다', () => {
    const router = createMemoryRouter(
      [
        {
          element: <AppLayout />,
          children: [{ path: '/menu', element: <NeverLoadingPage /> }],
        },
      ],
      { initialEntries: ['/menu'] },
    );

    // AppRoutes의 최상위 Suspense 자리
    render(
      <Suspense fallback={<div>최상위 대기</div>}>
        <RouterProvider router={router} />
      </Suspense>,
    );

    expect(screen.queryByText('최상위 대기')).toBeNull();
    // 바텀네비는 기본 display: none이고 media.tablet에서만 보인다. jsdom은 미디어쿼리를
    // 적용하지 않아 접근성 트리에서는 숨은 요소로 잡히고(이름도 빈 문자열이 된다),
    // getByRole로는 이름으로 찾을 수 없다. 그래서 aria-label로 찾는다. 경계가 없으면
    // nav가 DOM에 아예 없어(최상위 대기 화면만 뜬다) 이 단언이 실패한다.
    expect(screen.getByLabelText('하단 네비게이션').tagName).toBe('NAV');
  });
});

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
    expect(screen.getByRole('navigation', { hidden: true })).toBeTruthy();
  });
});

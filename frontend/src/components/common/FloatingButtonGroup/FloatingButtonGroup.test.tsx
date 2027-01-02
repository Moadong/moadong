import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FloatingButtonGroup } from './FloatingButtonGroup';

jest.mock('@/hooks/Scroll/useScrollTrigger', () => ({
  useScrollTrigger: () => ({ isScrollingUp: true }),
}));

jest.mock('@/hooks/Scroll/useScrollTo', () => ({
  useScrollTo: () => ({ scrollToTop: jest.fn() }),
}));

const mockHandleShare = jest.fn();
const mockTrackEvent = jest.fn();
let mockClubDetail: { id: string; name: string } | undefined;

jest.mock('@/hooks/useShare', () => ({
  __esModule: true,
  default: () => ({ handleShare: mockHandleShare }),
}));

jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => mockTrackEvent,
}));

jest.mock('@/hooks/Queries/useClub', () => ({
  useGetClubDetail: () => ({ data: mockClubDetail }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockClubDetail = undefined;
});

describe('FloatingButtonGroup', () => {
  it.each(['/admin', '/login/callback', '/account/delete'])(
    '%s에서는 공유 버튼을 숨긴다',
    (path) => {
      render(
        <MemoryRouter initialEntries={[path]}>
          <FloatingButtonGroup />
        </MemoryRouter>,
      );

      expect(screen.queryByLabelText('위로 이동하기')).toBeNull();
      expect(screen.queryByLabelText('현재 페이지 공유하기')).toBeNull();
    },
  );

  it('동아리 유형 테스트에서는 공유 버튼을 숨긴다', () => {
    render(
      <MemoryRouter initialEntries={['/club-type']}>
        <FloatingButtonGroup />
      </MemoryRouter>,
    );

    expect(screen.queryByLabelText('현재 페이지 공유하기')).toBeNull();
    expect(screen.getByLabelText('위로 이동하기')).toBeInTheDocument();
  });

  it('동아리 상세에서 공유하면 동아리 링크를 넘기고 공유 방식(method)을 함께 보낸다', async () => {
    mockClubDetail = { id: 'club-1', name: '모아동' };
    mockHandleShare.mockResolvedValue('web_share');

    render(
      <MemoryRouter initialEntries={['/clubDetail/@모아동']}>
        <FloatingButtonGroup />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByLabelText('현재 페이지 공유하기'));

    const url = 'https://www.moadong.com/clubDetail/@모아동';
    await waitFor(() =>
      expect(mockHandleShare).toHaveBeenCalledWith({
        title: '모아동',
        text: `지금 모아동에서 모아동 동아리를 확인해보세요!\n${url}`,
        url,
      }),
    );
    await waitFor(() =>
      expect(mockTrackEvent).toHaveBeenCalledWith('Share Button Clicked', {
        club_id: 'club-1',
        club_name: '모아동',
        method: 'web_share',
      }),
    );
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { USER_EVENT } from '@/constants/eventName';
import { theme } from '@/styles/theme';
import ClubFeed from './ClubFeed';

const mockTrackEvent = jest.fn();
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => mockTrackEvent);
jest.mock('@/hooks/useDevice', () => () => ({
  isLaptop: true,
  isDesktop: false,
}));
// 모달 안쪽(Swiper)은 이 테스트와 관계없다
jest.mock(
  '@/pages/ClubDetailPage/components/PhotoModal/PhotoModal',
  () => () => null,
);

const feed = [
  'https://cdn.moadong.com/club/feed/0.jpg',
  'https://cdn.moadong.com/club/feed/1.jpg',
  'https://cdn.moadong.com/club/feed/2.jpg',
];

describe('ClubFeed 활동사진 열기 이벤트', () => {
  beforeEach(() => mockTrackEvent.mockClear());

  it('사진을 누르면 동아리와 누른 사진 순서를 담아 보낸다', () => {
    render(
      <ThemeProvider theme={theme}>
        <ClubFeed feed={feed} clubId='club-1' clubName='산악부' />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByAltText('활동사진 2'));

    expect(mockTrackEvent).toHaveBeenCalledTimes(1);
    expect(mockTrackEvent).toHaveBeenCalledWith(USER_EVENT.CLUB_PHOTO_OPENED, {
      club_id: 'club-1',
      club_name: '산악부',
      photo_index: 1,
      photo_count: 3,
    });
  });
});

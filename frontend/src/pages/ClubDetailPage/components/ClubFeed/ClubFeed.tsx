import { useEffect, useState } from 'react';
import { USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useDevice from '@/hooks/useDevice';
import PhotoModal from '@/pages/ClubDetailPage/components/PhotoModal/PhotoModal';
import cdnImage, { fallbackToOriginal } from '@/utils/cdnImage';
import * as Styled from './ClubFeed.styles';

const DESKTOP_EAGER_IMAGE_COUNT = 15;
const MOBILE_EAGER_IMAGE_COUNT = 6;

interface Props {
  feed: string[];
  clubId?: string;
  clubName?: string;
}

const ClubFeed = ({ feed, clubId, clubName = '동아리' }: Props) => {
  const { isLaptop, isDesktop } = useDevice();
  const trackEvent = useMixpanelTrack();

  const loadingThreshold =
    isDesktop || isLaptop
      ? DESKTOP_EAGER_IMAGE_COUNT
      : MOBILE_EAGER_IMAGE_COUNT;

  const [isOpen, setIsOpen] = useState(false);
  const [index, setIndex] = useState(0);

  const open = (i: number) => {
    setIndex(i);
    setIsOpen(true);
  };
  const handlePhotoClick = (i: number) => {
    open(i);
    trackEvent(USER_EVENT.CLUB_PHOTO_OPENED, {
      club_id: clubId,
      club_name: clubName,
      photo_index: i,
      photo_count: feed.length,
    });
  };
  const close = () => setIsOpen(false);

  useEffect(() => {
    if (!feed || feed.length === 0) {
      setIsOpen(false);
      setIndex(0);
    } else if (index >= feed.length) {
      setIndex(feed.length - 1);
    }
  }, [feed, index]);

  if (!feed || feed.length === 0) {
    return (
      <Styled.EmptyState>
        곧 새로운 활동사진이 업데이트될 예정이에요
      </Styled.EmptyState>
    );
  }

  return (
    <>
      <Styled.Container>
        <Styled.PhotoGrid>
          {feed.map((f, index) => (
            <Styled.PhotoItem
              key={`${f}-${index}`}
              onClick={() => handlePhotoClick(index)}
            >
              <Styled.PhotoImage
                src={cdnImage(f, 'grid')}
                onError={fallbackToOriginal(f)}
                alt={`활동사진 ${index + 1}`}
                loading={index < loadingThreshold ? 'eager' : 'lazy'}
              />
            </Styled.PhotoItem>
          ))}
        </Styled.PhotoGrid>
      </Styled.Container>

      <PhotoModal
        isOpen={isOpen}
        onClose={close}
        clubName={clubName}
        photos={{
          currentIndex: index,
          urls: feed,
          onChangeIndex: setIndex,
        }}
      />
    </>
  );
};

export default ClubFeed;

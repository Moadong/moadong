import { useState, type SyntheticEvent } from 'react';
import type { Swiper as SwiperType } from 'swiper';
import { Autoplay, Navigation } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import NextButton from '@/assets/images/icons/next_button_icon.svg';
import PrevButton from '@/assets/images/icons/prev_button_icon.svg';
import { USER_EVENT, WEBVIEW_LINK_TARGET } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useGetBanners } from '@/hooks/Queries/useBanner';
import useDevice from '@/hooks/useDevice';
import useNavigator from '@/hooks/useNavigator';
import { detectPlatform, getAppStoreLink } from '@/utils/appStoreLink';
import cdnImage from '@/utils/cdnImage';
import * as Styled from './Banner.styles';
import BANNERS from './bannerData';
import RunnerBanner from './RunnerBanner';

interface BannerProps {
  isWebview?: boolean;
}

const Banner = ({ isWebview = false }: BannerProps) => {
  const { isMobile } = useDevice();
  const handleLink = useNavigator();
  const trackEvent = useMixpanelTrack();
  const [swiperInstance, setSwiperInstance] = useState<SwiperType | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isImageLoaded, setIsImageLoaded] = useState(false);
  const bannerType = isWebview ? 'APP_HOME' : isMobile ? 'WEB_MOBILE' : 'WEB';
  const { data: banners, isPending, isFetched } = useGetBanners(bannerType);

  const fallbackBanners = BANNERS.map((banner) => ({
    id: banner.id,
    imageUrl: isMobile ? banner.mobileImage : banner.desktopImage,
    linkTo: banner.linkTo ?? null,
    alt: banner.alt,
  }));

  const hasApiBanners = (banners?.length ?? 0) > 0;
  const shouldUseFallback = isFetched && !hasApiBanners;
  const displayBanners = hasApiBanners
    ? banners
    : shouldUseFallback
      ? fallbackBanners
      : [];
  const totalSlides = (displayBanners?.length ?? 0) + 1;
  const hasMultipleBanners = totalSlides > 1;

  const handlePrev = () => {
    swiperInstance?.slidePrev();
    trackEvent(USER_EVENT.BANNER_NAVIGATION_CLICKED, {
      direction: 'prev',
      from_index: currentIndex,
    });
  };

  const handleNext = () => {
    swiperInstance?.slideNext();
    trackEvent(USER_EVENT.BANNER_NAVIGATION_CLICKED, {
      direction: 'next',
      from_index: currentIndex,
    });
  };

  const handleImageError = (
    e: SyntheticEvent<HTMLImageElement>,
    index: number,
    originalUrl: string,
  ) => {
    const img = e.currentTarget;
    // 변환 주소가 실패하면 원본으로 한 번 바꿔 다시 시도한다. 원본도 실패했을 때만 숨긴다
    if (img.getAttribute('src') !== originalUrl) {
      img.src = originalUrl;
      return;
    }
    if (index === 0) setIsImageLoaded(true);
    img.style.display = 'none';
  };

  const handleBannerClick = (
    bannerId: string,
    bannerName: string,
    url?: string,
  ) => {
    if (!url) return;

    trackEvent(USER_EVENT.BANNER_CLICKED, {
      banner_id: bannerId,
      banner_name: bannerName,
      link_to: url,
    });

    if (url === WEBVIEW_LINK_TARGET.CLUB_FESTIVAL) {
      handleLink('/promotions/club-fest-2026');
      return;
    }

    if (url === 'APP_STORE_LINK') {
      const storeLink = getAppStoreLink('main_banner');
      trackEvent(USER_EVENT.APP_DOWNLOAD_BANNER_CLICKED, {
        banner_id: bannerId,
        banner_name: bannerName,
        platform: detectPlatform(),
      });
      handleLink(storeLink);
      return;
    }

    handleLink(url);
  };

  if (isPending) {
    return (
      <Styled.BannerContainer>
        <Styled.SkeletonBannerWrapper />
      </Styled.BannerContainer>
    );
  }

  return (
    <Styled.BannerContainer>
      <Styled.BannerWrapper>
        {!isImageLoaded && <Styled.SkeletonOverlay />}
        {hasMultipleBanners && (
          <Styled.ButtonContainer>
            <Styled.SlideButton onClick={handlePrev} aria-label='이전 배너'>
              <img src={PrevButton} alt='' />
            </Styled.SlideButton>
            <Styled.SlideButton onClick={handleNext} aria-label='다음 배너'>
              <img src={NextButton} alt='' />
            </Styled.SlideButton>
          </Styled.ButtonContainer>
        )}

        <Swiper
          modules={[Navigation, Autoplay]}
          onSlideChange={(swiper) => setCurrentIndex(swiper.realIndex)}
          onSwiper={setSwiperInstance}
          loop={true}
          autoplay={{
            delay: 3000,
            disableOnInteraction: false,
          }}
          speed={500}
        >
          <SwiperSlide key='runner-banner'>
            <Styled.BannerItem $isClickable>
              <RunnerBanner
                onImageLoad={() => setIsImageLoaded(true)}
              />
            </Styled.BannerItem>
          </SwiperSlide>
          {displayBanners?.map((banner, index) => (
            <SwiperSlide key={banner.id}>
              <Styled.BannerItem
                $isClickable={!!banner.linkTo}
                onClick={() =>
                  handleBannerClick(
                    banner.id,
                    banner.alt,
                    banner.linkTo || undefined,
                  )
                }
              >
                <img
                  src={cdnImage(banner.imageUrl, 'banner')}
                  alt={banner.alt}
                  onError={(e) => handleImageError(e, index, banner.imageUrl)}
                />
              </Styled.BannerItem>
            </SwiperSlide>
          ))}
        </Swiper>
        {(isMobile || isWebview) && (
          <Styled.NumericPagination>
            {currentIndex + 1} / {totalSlides}
          </Styled.NumericPagination>
        )}

        {!isMobile && !isWebview && hasMultipleBanners && (
          <Styled.DotPagination>
            {Array.from({ length: totalSlides }, (_, index) => (
              <Styled.Dot key={index} $active={currentIndex === index} />
            ))}
          </Styled.DotPagination>
        )}
      </Styled.BannerWrapper>
    </Styled.BannerContainer>
  );
};

export default Banner;

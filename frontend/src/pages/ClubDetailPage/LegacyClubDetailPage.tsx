import { useCallback, useEffect } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import Footer from '@/components/common/Footer/Footer';
import Header from '@/components/common/Header/Header';
import UnderlineTabs from '@/components/common/UnderlineTabs/UnderlineTabs';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import { registerClubDetailVisit } from '@/feedbackPrompt/clubDetailVisit';
import useTrackClubDetailDuration from '@/hooks/Analytics/useTrackClubDetailDuration';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useScrollTracking from '@/hooks/Mixpanel/useScrollTracking';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import { useGetClubDetail } from '@/hooks/Queries/useClub';
import ClubFeed from '@/pages/ClubDetailPage/components/ClubFeed/ClubFeed';
import ClubIntroContent from '@/pages/ClubDetailPage/components/ClubIntroContent/ClubIntroContent';
import ClubProfileCard from '@/pages/ClubDetailPage/components/ClubProfileCard/ClubProfileCard';
import * as Styled from './ClubDetailPage.styles';
import ClubApplyButton from './components/ClubApplyButton/ClubApplyButton';

export const TAB_TYPE = {
  INTRO: 'intro',
  PHOTOS: 'photos',
} as const;

type TabType = (typeof TAB_TYPE)[keyof typeof TAB_TYPE];

const LegacyClubDetailPage = () => {
  const location = useLocation();
  const trackEvent = useMixpanelTrack();

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as TabType | null;

  const activeTab: TabType =
    tabParam && Object.values(TAB_TYPE).includes(tabParam)
      ? tabParam
      : TAB_TYPE.INTRO;

  const { clubId } = useParams<{ clubId: string }>();
  const { data: clubDetail, error } = useGetClubDetail(clubId || '');

  useTrackPageView(PAGE_VIEW.CLUB_DETAIL_PAGE, {
    clubId: clubDetail?.id,
    clubName: clubDetail?.name,
    skip: !clubDetail,
  });
  useScrollTracking(PAGE_VIEW.CLUB_DETAIL_PAGE, {
    clubId: clubDetail?.id,
    clubName: clubDetail?.name,
    tab: activeTab,
  });
  useTrackClubDetailDuration({
    clubId: clubDetail?.id,
    clubName: clubDetail?.name,
    skip: !clubDetail,
  });
  useEffect(() => {
    if (clubDetail?.id && !error)
      registerClubDetailVisit(clubDetail.id, location.pathname);
  }, [clubDetail?.id, error, location.pathname]);

  const handleTabClick = useCallback(
    (tabKey: TabType) => {
      setSearchParams({ tab: tabKey }, { replace: true });
      trackEvent(USER_EVENT.CLUB_DETAIL_TAB_CLICKED, {
        tab: tabKey,
        club_id: clubDetail?.id,
        club_name: clubDetail?.name,
      });
    },
    [setSearchParams, trackEvent, clubDetail?.id, clubDetail?.name],
  );

  if (error) {
    return <div>동아리 정보를 불러오는데 실패했습니다.</div>;
  }

  if (!clubDetail) {
    return null;
  }

  return (
    <>
      <Header hideOn={['mobile', 'tablet']} />
      <Styled.Container>
        <Styled.ContentWrapper>
          <ClubProfileCard
            clubId={clubDetail.id}
            name={clubDetail.name}
            logo={clubDetail.logo}
            cover={clubDetail.cover}
            recruitmentStatus={clubDetail.recruitmentStatus}
            socialLinks={clubDetail.socialLinks}
            introDescription={clubDetail.description.introDescription}
          />

          <Styled.RightSection>
            <UnderlineTabs
              tabs={[
                { key: TAB_TYPE.INTRO, label: '소개 내용' },
                { key: TAB_TYPE.PHOTOS, label: '활동사진' },
              ]}
              activeKey={activeTab}
              onTabClick={(tabKey) => handleTabClick(tabKey as TabType)}
              centerOnMobile
            />

            <Styled.TabContent>
              <div
                style={{
                  display: activeTab === TAB_TYPE.INTRO ? 'block' : 'none',
                }}
              >
                <ClubIntroContent {...clubDetail.description} />
              </div>
              <div
                style={{
                  display: activeTab === TAB_TYPE.PHOTOS ? 'block' : 'none',
                }}
              >
                <ClubFeed
                  feed={clubDetail.feeds}
                  clubId={clubDetail.id}
                  clubName={clubDetail.name}
                />
              </div>
            </Styled.TabContent>
          </Styled.RightSection>
        </Styled.ContentWrapper>
      </Styled.Container>
      <Footer />
      <ClubApplyButton />
    </>
  );
};

export default LegacyClubDetailPage;

import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { PageViewName, USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import getDeviceType from '@/utils/getDeviceType';

const DEPTH_MILESTONES = [25, 50, 75, 100] as const;

interface ScrollTrackingOptions {
  /** 동아리 페이지면 넣는다. 페이지뷰와 같은 키로 보내 동아리별로 나눠 본다 */
  clubId?: string;
  clubName?: string;
}

/**
 * 스크롤 깊이 마일스톤(25·50·75·100%)에 처음 도달할 때 Scroll Depth Reached를 보낸다.
 *
 * 깊이 = window.scrollY / (문서 높이 - 뷰포트 높이). 첫 화면에 보이는 영역은 깊이에 넣지 않는다.
 * 스크롤할 거리가 없는 페이지(문서 높이 ≤ 뷰포트)는 아무 이벤트도 보내지 않는다.
 * 경로가 바뀌면 도달 기록을 비운다(같은 컴포넌트로 다른 동아리 상세에 들어가는 경우).
 */
const useScrollTracking = (
  pageName: PageViewName,
  { clubId, clubName }: ScrollTrackingOptions = {},
) => {
  const { pathname } = useLocation();
  const reached = useRef(new Set<number>());
  const clubIdRef = useRef(clubId);
  const clubNameRef = useRef(clubName);
  const trackEvent = useMixpanelTrack();

  // 데이터가 늦게 와도 도달 기록은 그대로 두고, 보낼 때 최신 값을 붙인다
  useEffect(() => {
    clubIdRef.current = clubId;
    clubNameRef.current = clubName;
  }, [clubId, clubName]);

  useEffect(() => {
    reached.current = new Set<number>();

    const handleScroll = () => {
      const scrollY = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;

      const percent = Math.round((scrollY / docHeight) * 100);

      DEPTH_MILESTONES.forEach((milestone) => {
        if (percent >= milestone && !reached.current.has(milestone)) {
          reached.current.add(milestone);
          trackEvent(USER_EVENT.SCROLL_DEPTH_REACHED, {
            depth_percent: milestone,
            scroll_y: Math.round(scrollY),
            page_name: pageName,
            // page는 page_name으로 옮기는 전환기 동안만 같이 보낸다. 리포트 이전이 끝나면 지운다
            page: pageName,
            device_type: getDeviceType(),
            club_id: clubIdRef.current,
            club_name: clubNameRef.current,
          });
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [pageName, pathname, trackEvent]);
};

export default useScrollTracking;

import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { PageViewName, USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import getDeviceType from '@/utils/getDeviceType';

const DEPTH_MILESTONES = [25, 50, 75, 100] as const;
/** POP 진입 뒤 브라우저가 스크롤을 복원할 수 있는 시간. 재현에서는 진입 후 37~64ms였다 */
const RESTORE_WINDOW_MS = 1000;
/** 사용자가 직접 스크롤을 시작했다고 보는 입력. 브라우저의 스크롤 복원과 구분한다 */
const USER_SCROLL_INPUTS = [
  'wheel',
  'touchstart',
  'keydown',
  'pointerdown',
] as const;

interface ScrollTrackingOptions {
  /** 동아리 페이지면 넣는다. 페이지뷰와 같은 키로 보내 동아리별로 나눠 본다 */
  clubId?: string;
  clubName?: string;
  /** 한 경로 안에서 내용이 바뀌는 탭. 바뀌면 그 탭을 처음부터 다시 잰다 */
  tab?: string;
}

/**
 * 스크롤 깊이 마일스톤(25·50·75·100%)에 처음 도달할 때 Scroll Depth Reached를 보낸다.
 *
 * 깊이 = (scrollY - 시작 위치) / (최대 scrollY - 시작 위치). 시작 위치는 측정을 시작한 순간의 scrollY다.
 * 진입·경로 변경 때는 ScrollToTop 덕에 0이라 첫 화면에 보이는 영역은 깊이에 넣지 않는다.
 * 탭 전환처럼 내려간 채로 다시 재기 시작하면, 그 위치부터 얼마나 더 내려갔는지를 잰다.
 * 아직 마일스톤을 하나도 찍지 않았을 때 시작 위치보다 위로 올라가면 그 지점을 새 시작 위치로 삼는다.
 * 찍은 뒤에는 기준을 바꾸지 않는다(한 측정 안에서 마일스톤마다 기준이 달라지지 않게).
 * POP 진입(뒤로가기·새로고침·첫 진입)은 브라우저가 이전 위치를 복원할 수 있어서, 사용자 입력이 있거나
 * RESTORE_WINDOW_MS가 지나기 전까지는 복원된 위치를 시작 위치로 따라간다.
 * 더 내려갈 거리가 없으면 아무 이벤트도 보내지 않는다.
 * 경로(같은 컴포넌트로 다른 동아리 상세에 들어가는 경우)나 탭이 바뀌면 도달 기록을 비운다.
 */
const useScrollTracking = (
  pageName: PageViewName,
  { clubId, clubName, tab }: ScrollTrackingOptions = {},
) => {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const reached = useRef(new Set<number>());
  const clubIdRef = useRef(clubId);
  const clubNameRef = useRef(clubName);
  const navigationTypeRef = useRef(navigationType);
  const trackEvent = useMixpanelTrack();

  // 데이터가 늦게 와도 도달 기록은 그대로 두고, 보낼 때 최신 값을 붙인다
  useEffect(() => {
    clubIdRef.current = clubId;
    clubNameRef.current = clubName;
  }, [clubId, clubName]);

  // 같은 탭을 다시 눌러도 setSearchParams(replace)로 REPLACE가 되므로 측정을 다시 시작하는 기준에서는 뺀다.
  // 경로와 함께 POP으로 바뀐 커밋에서 아래 측정 effect가 최신 값을 읽도록, 이 effect는 측정 effect보다 먼저 선언해야 한다.
  useEffect(() => {
    navigationTypeRef.current = navigationType;
  }, [navigationType]);

  useEffect(() => {
    reached.current = new Set<number>();
    let startY = window.scrollY;
    let isRestoring = navigationTypeRef.current === 'POP';

    const stopRestoring = () => {
      isRestoring = false;
    };
    // 스크롤바 드래그처럼 입력 이벤트가 window까지 오지 않는 스크롤도 잴 수 있게 시간으로도 끝낸다
    const restoreTimer = window.setTimeout(stopRestoring, RESTORE_WINDOW_MS);

    const handleScroll = () => {
      const scrollY = window.scrollY;
      if (isRestoring) {
        startY = scrollY;
        return;
      }
      // 탭 전환 직후 본문 상단으로 올라가는 경우처럼, 찍기 전에 위로 가면 그 지점부터 잰다
      if (scrollY < startY && reached.current.size === 0) startY = scrollY;
      const maxScrollY =
        document.documentElement.scrollHeight - window.innerHeight;
      const scrollable = maxScrollY - startY;
      if (scrollable <= 0) return;

      const percent = Math.round(((scrollY - startY) / scrollable) * 100);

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
            tab,
          });
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    USER_SCROLL_INPUTS.forEach((type) =>
      window.addEventListener(type, stopRestoring, { passive: true }),
    );
    return () => {
      window.clearTimeout(restoreTimer);
      window.removeEventListener('scroll', handleScroll);
      USER_SCROLL_INPUTS.forEach((type) =>
        window.removeEventListener(type, stopRestoring),
      );
    };
  }, [pageName, pathname, tab, trackEvent]);
};

export default useScrollTracking;

import { useEffect } from 'react';
import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router-dom';
import Clarity from '@microsoft/clarity';
import * as Sentry from '@sentry/react';
import mixpanel from 'mixpanel-browser';
import isInAppWebView from '@/utils/isInAppWebView';
import registerMixpanelSuperProperties from '@/utils/registerMixpanelSuperProperties';
import { getSentryEnvironment } from '@/utils/sentryEnvironment';

const LOCALHOST_HOSTNAME = 'localhost';

export function initializeMixpanel() {
  if (!import.meta.env.VITE_MIXPANEL_TOKEN) {
    console.warn('믹스패널 환경변수 설정이 안 되어 있습니다.');
    return;
  }

  mixpanel.init(import.meta.env.VITE_MIXPANEL_TOKEN, {
    ignore_dnt: true,
    debug: false,
    // 플래그 지연 재측정용(utils/flagDeliveryCheck.ts). 측정이 끝나면 함께 지운다.
    // 재방문자는 IndexedDB에 저장된 variant(기본 24시간)를 fetch 전에 받는다
    flags: {
      persistence: { variantLookupPolicy: 'persistenceUntilNetworkSuccess' },
    },
  });

  registerMixpanelSuperProperties();

  if (window.location.hostname === LOCALHOST_HOSTNAME) {
    mixpanel.disable();
  } else {
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get('session_id');
    if (sessionId) {
      mixpanel.identify(sessionId);

      urlParams.delete('session_id');
      const newUrl =
        window.location.pathname +
        (urlParams.toString() ? '?' + urlParams.toString() : '');
      window.history.replaceState({}, document.title, newUrl);
    }
  }
}

export function initializeClarity() {
  if (!import.meta.env.VITE_CLARITY_PROJECT_ID) {
    console.warn('Clarity 환경변수 설정이 안 되어 있습니다.');
    return;
  }

  if (import.meta.env.DEV) {
    return;
  }

  Clarity.init(import.meta.env.VITE_CLARITY_PROJECT_ID);
}

export function initializeSentry() {
  const enableInDev = import.meta.env.VITE_ENABLE_SENTRY_IN_DEV === 'true';

  if (import.meta.env.DEV && !enableInDev) {
    console.log(
      'Sentry는 개발 환경에서 비활성화되어 있습니다. 테스트하려면 VITE_ENABLE_SENTRY_IN_DEV=true로 설정하세요.',
    );
    return;
  }

  if (!import.meta.env.VITE_SENTRY_DSN) {
    console.warn('Sentry DSN이 설정되지 않았습니다.');
    return;
  }

  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    // v11부터 sendDefaultPii는 무시되고 IP 수집이 기본으로 켜진다.
    dataCollection: { userInfo: false },
    release: import.meta.env.VITE_SENTRY_RELEASE,
    // Developer 플랜 spans 5M/월 대비 1.0에서도 월 약 460K(2026-10 기준)라 전량 수집한다.
    tracesSampleRate: 1.0,
    // 기존 트랜잭션 기준선(p75 LCP·FCP, webview 태그)과 비교하려고 span 스트리밍 대신 트랜잭션 모델을 유지한다.
    traceLifecycle: 'static',
    environment: getSentryEnvironment(window.location.hostname),
    // 트랜잭션 이름을 실제 URL이 아니라 라우트 패턴(/clubDetail/:clubId)으로 묶는다.
    integrations: [
      Sentry.reactRouterV7BrowserTracingIntegration({
        useEffect,
        useLocation,
        useNavigationType,
        createRoutesFromChildren,
        matchRoutes,
      }),
    ],
  });

  // 웹뷰 진입(/webview/main)은 곧바로 /로 redirect되므로 라우트 이름만으로는 웹과 구분할 수 없다.
  Sentry.setTag('webview', isInAppWebView());
}

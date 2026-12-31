import { BrowserRouter } from 'react-router-dom';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { ThemeProvider } from 'styled-components';
import DesignFeedbackToolbar from '@/components/common/DesignFeedbackToolbar/DesignFeedbackToolbar';
import FeedbackPromptHost from '@/components/common/FeedbackPromptHost/FeedbackPromptHost';
import { FloatingButtonGroup } from '@/components/common/FloatingButtonGroup/FloatingButtonGroup';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { ScrollToTop } from '@/hooks/Scroll/ScrollToTop';
import AppRoutes from '@/routes/AppRoutes';
import StudentWebGate from '@/routes/StudentWebGate';
import GlobalStyles from '@/styles/Global.styles';
import { theme } from '@/styles/theme';
import WebviewGlobalStyles from '@/styles/WebviewGlobal.styles';
import isInAppWebView from '@/utils/isInAppWebView';
import shouldPersistQuery from '@/utils/shouldPersistQuery';
import { GlobalBoundary } from './components/common/ErrorBoundary';
import { queryClient } from './queryClient';
import 'swiper/css';

const persister = createAsyncStoragePersister({
  storage: window.localStorage,
  key: STORAGE_KEYS.QUERY_CACHE,
});

const persistOptions = {
  persister,
  // 장애로 refetch를 못 할 때 옛 데이터를 보여줄 상한(모집상태 등 stale 노출 방지).
  maxAge: 60 * 60 * 1000,
  // 배포 버전이 바뀌면(쿼리 구조·데이터 shape 변경 가능) 옛 캐시를 폐기한다.
  // Vercel 빌드는 커밋 SHA(__BUILD_ID__)가 배포마다 자동 주입되고, 그 외엔 SENTRY_RELEASE 폴백.
  buster:
    __BUILD_ID__ ||
    ((import.meta.env.VITE_SENTRY_RELEASE as string | undefined) ?? ''),
  dehydrateOptions: {
    shouldDehydrateQuery: shouldPersistQuery,
  },
};

const App = () => {
  return (
    <>
      <GlobalStyles />
      {isInAppWebView() && <WebviewGlobalStyles />}
      <GlobalBoundary>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={persistOptions}
        >
          <ThemeProvider theme={theme}>
            <BrowserRouter>
              <ScrollToTop />
              <StudentWebGate
                enabled={import.meta.env.VITE_STUDENT_WEB_HOME_ONLY === 'true'}
                webview={isInAppWebView() && !!window.ReactNativeWebView}
              >
                <FloatingButtonGroup />
                <DesignFeedbackToolbar />
                <FeedbackPromptHost />
                <AppRoutes />
              </StudentWebGate>
            </BrowserRouter>
          </ThemeProvider>
        </PersistQueryClientProvider>
      </GlobalBoundary>
    </>
  );
};

export default App;

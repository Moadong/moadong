import { lazy, Suspense, useEffect } from 'react';
import {
  Navigate,
  useLocation,
  useNavigate,
  useRoutes,
} from 'react-router-dom';
import * as Sentry from '@sentry/react';
import { subscribeStudentSession } from '@/apis/auth/studentSession';
import { ContentErrorBoundary } from '@/components/common/ErrorBoundary';
import Spinner from '@/components/common/Spinner/Spinner';
import useStudentAccount from '@/hooks/useStudentAccount';
import AppLayout from '@/layouts/AppLayout';
import PrivateRoute from '@/pages/AdminPage/auth/PrivateRoute/PrivateRoute';
import MainPage from '@/pages/MainPage/MainPage';
import PrefetchClubDetail from './PrefetchClubDetail';
import webviewRoutes from './webviewRoutes';

const AdminRoutes = lazy(() => import('@/pages/AdminPage/AdminRoutes'));
const LoginTab = lazy(() => import('@/pages/AdminPage/auth/LoginTab/LoginTab'));
const ApplicationFormPage = lazy(
  () => import('@/pages/ApplicationFormPage/ApplicationFormPage'),
);
const GoogleCallbackPage = lazy(
  () => import('@/pages/CallbackPage/GoogleCallbackPage'),
);
const AppLoginPage = lazy(() => import('@/pages/LoginPage/AppLoginPage'));
const StudentWithdrawalPage = lazy(
  () => import('@/pages/StudentWithdrawalPage/StudentWithdrawalPage'),
);
const StudentOAuthCallbackPage = lazy(
  () => import('@/pages/CallbackPage/StudentOAuthCallbackPage'),
);
const ClubDetailPage = lazy(
  () => import('@/pages/ClubDetailPage/ClubDetailPage'),
);
const LegacyClubDetailPage = lazy(
  () => import('@/pages/ClubDetailPage/LegacyClubDetailPage'),
);
const ClubMapPage = lazy(() => import('@/pages/ClubMapPage/ClubMapPage'));
const ClubUnionPage = lazy(() => import('@/pages/ClubUnionPage/ClubUnionPage'));
const ErrorTestPage = lazy(() => import('@/pages/ErrorTestPage/ErrorTestPage'));
const FeedbackCompletePage = lazy(
  () => import('@/pages/FeedbackPage/FeedbackCompletePage'),
);
const FeedbackListPage = lazy(
  () => import('@/pages/FeedbackPage/FeedbackListPage'),
);
const FeedbackTypeSelectPage = lazy(
  () => import('@/pages/FeedbackPage/FeedbackTypeSelectPage'),
);
const FeedbackWritePage = lazy(
  () => import('@/pages/FeedbackPage/FeedbackWritePage'),
);
const SentFeedbackDetailPage = lazy(
  () => import('@/pages/FeedbackPage/SentFeedbackDetailPage'),
);
const GamePage = lazy(() => import('@/pages/GamePage/GamePage'));
const IntroducePage = lazy(() => import('@/pages/IntroducePage/IntroducePage'));
const TeamPage = lazy(
  () => import('@/pages/IntroducePage/subpages/TeamPage/TeamPage'),
);
const UpdatesPage = lazy(
  () => import('@/pages/IntroducePage/subpages/UpdatesPage/UpdatesPage'),
);
const LoginPage = lazy(() => import('@/pages/LoginPage/LoginPage'));
const MenuPage = lazy(() => import('@/pages/MenuPage/MenuPage'));
const PeaceIntroPage = lazy(() => import('@/pages/PeacePage/PeaceIntroPage'));
const PeaceQuizPage = lazy(() => import('@/pages/PeacePage/PeaceQuizPage'));
const PeaceResultPage = lazy(() => import('@/pages/PeacePage/PeaceResultPage'));
const PrivacyPolicyPage = lazy(
  () => import('@/pages/PrivacyPolicyPage/PrivacyPolicyPage'),
);
const ProfileSetupPage = lazy(
  () => import('@/pages/ProfileSetupPage/ProfileSetupPage'),
);
const PromotionDetailPage = lazy(
  () => import('@/pages/PromotionPage/PromotionDetailPage'),
);
const PromotionListPage = lazy(
  () => import('@/pages/PromotionPage/PromotionListPage'),
);
const RecruitPage = lazy(() => import('@/pages/RecruitPage/RecruitPage'));
const RecruitPositionPage = lazy(
  () => import('@/pages/RecruitPage/RecruitPositionPage'),
);
const RunnerGamePage = lazy(
  () => import('@/pages/RunnerGamePage/RunnerGamePage'),
);
const SubscriptionsPage = lazy(
  () => import('@/pages/SubscriptionsPage/SubscriptionsPage'),
);
// 학생용 화면에서 react-markdown을 쓰는 곳은 이 페이지뿐이라, 정적 import하면 첫 로드에 마크다운 청크가 딸려 온다.
const LetterDetailPage = lazy(
  () => import('@/pages/FeedbackPage/LetterDetailPage'),
);

function MenuProfileEditor() {
  const hasAccount = useStudentAccount();
  return hasAccount ? (
    <ProfileSetupPage edit />
  ) : (
    <Navigate to='/menu' replace />
  );
}

// Sentry init 이후에 평가되어야 감싸진다 (src/instrument.ts 참고).
const useSentryRoutes = Sentry.wrapUseRoutesV7(useRoutes);

// 페이지는 지연 로딩이라 직접 진입하면 청크가 올 때까지 렌더가 멈춘다.
// 여기서 받지 않으면 GlobalBoundary의 전체 화면 스피너가 앱 전체를 덮었다가 내용으로 바뀌어
// 레이아웃이 밀린다. 페이지는 원래 데이터가 오기 전 빈 화면이라 같은 모습으로 맞춘다.
const AppRoutes = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (
      pathname !== '/onboarding/profile' &&
      pathname !== '/menu/profile' &&
      pathname !== '/menu' &&
      !pathname.startsWith('/feedback')
    )
      return;
    return subscribeStudentSession((change) => {
      if (change === 'expired') navigate('/login', { replace: true });
      if (change === 'external') navigate('/', { replace: true });
    });
  }, [navigate, pathname]);

  const routes = useSentryRoutes([
    /* 바텀 네비게이션이 있는 일반 웹 페이지 */
    {
      element: <AppLayout />,
      children: [
        {
          path: '/',
          element: (
            <ContentErrorBoundary>
              <MainPage />
            </ContentErrorBoundary>
          ),
        },
        {
          // 개편 홈에서만 쓰던 목록 화면. 홈이 곧 목록이라 제거했고,
          // 공유된 링크가 깨지지 않도록 홈으로 보낸다.
          path: '/clubs',
          element: <Navigate to='/' replace />,
        },
        {
          path: '/recruit',
          element: (
            <ContentErrorBoundary>
              <RecruitPage />
            </ContentErrorBoundary>
          ),
        },
        {
          path: '/privacy-policy',
          element: (
            <ContentErrorBoundary>
              <PrivacyPolicyPage />
            </ContentErrorBoundary>
          ),
        },
        {
          path: '/club-union',
          element: (
            <ContentErrorBoundary>
              <ClubUnionPage />
            </ContentErrorBoundary>
          ),
        },
        {
          path: '/promotions',
          element: (
            <ContentErrorBoundary>
              <PromotionListPage />
            </ContentErrorBoundary>
          ),
        },
        {
          path: '/subscriptions',
          element: (
            <ContentErrorBoundary>
              <SubscriptionsPage />
            </ContentErrorBoundary>
          ),
        },
        {
          path: '/menu',
          element: (
            <ContentErrorBoundary>
              <MenuPage />
            </ContentErrorBoundary>
          ),
        },
      ],
    },

    /* 소개 페이지들: 모아동 메인 헤더·하단바 없이 소개 전용 헤더를 쓰는 별도 화면 */
    {
      path: '/introduce',
      element: (
        <ContentErrorBoundary>
          <IntroducePage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/introduce/updates',
      element: (
        <ContentErrorBoundary>
          <UpdatesPage />
        </ContentErrorBoundary>
      ),
    },

    /* 기존 웹 & 안드로이드 url (android: v1.1.0) */
    {
      path: '/introduce/team',
      element: (
        <ContentErrorBoundary>
          <TeamPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/club/:clubId',
      element: (
        <ContentErrorBoundary>
          <LegacyClubDetailPage />
        </ContentErrorBoundary>
      ),
    },
    /* 웹 유저에게 신규 상세페이지 보여주기 위한 임시 url */
    {
      path: '/clubDetail/:clubId',
      element: (
        <ContentErrorBoundary>
          <PrefetchClubDetail>
            <ClubDetailPage />
          </PrefetchClubDetail>
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/clubDetail/:clubId/map',
      element: (
        <ContentErrorBoundary>
          <ClubMapPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/clubDetail/@:clubName',
      element: (
        <ContentErrorBoundary>
          <PrefetchClubDetail>
            <ClubDetailPage />
          </PrefetchClubDetail>
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/clubDetail/@:clubName/map',
      element: (
        <ContentErrorBoundary>
          <ClubMapPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/promotions/:promotionId',
      element: (
        <ContentErrorBoundary>
          <PromotionDetailPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/application/:clubId/:applicationFormId',
      element: (
        <ContentErrorBoundary>
          <ApplicationFormPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/game',
      element: (
        <ContentErrorBoundary>
          <GamePage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/runner',
      element: (
        <ContentErrorBoundary>
          <RunnerGamePage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/recruit/:position',
      element: (
        <ContentErrorBoundary>
          <RecruitPositionPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/peace',
      element: (
        <ContentErrorBoundary>
          <PeaceIntroPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/peace/quiz',
      element: (
        <ContentErrorBoundary>
          <PeaceQuizPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/peace/result',
      element: (
        <ContentErrorBoundary>
          <PeaceResultPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/feedback',
      element: (
        <ContentErrorBoundary>
          <FeedbackListPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/feedback/complete',
      element: (
        <ContentErrorBoundary>
          <FeedbackCompletePage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/feedback/write',
      element: (
        <ContentErrorBoundary>
          <FeedbackTypeSelectPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/feedback/write/:type',
      element: (
        <ContentErrorBoundary>
          <FeedbackWritePage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/feedback/letters/:letterId',
      element: (
        <ContentErrorBoundary>
          <LetterDetailPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/feedback/sent/:feedbackId',
      element: (
        <ContentErrorBoundary>
          <SentFeedbackDetailPage />
        </ContentErrorBoundary>
      ),
    },

    /* 인증 */
    {
      path: '/callback/google',
      element: <GoogleCallbackPage />,
    },
    {
      path: '/login/app',
      element: <AppLoginPage />,
    },
    {
      path: '/account/delete',
      element: <StudentWithdrawalPage />,
    },
    {
      path: '/login/callback',
      element: <StudentOAuthCallbackPage />,
    },
    {
      path: '/login',
      element: <LoginPage />,
    },
    {
      path: '/menu/profile',
      element: (
        <ContentErrorBoundary>
          <MenuProfileEditor />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/onboarding/profile',
      element: (
        <ContentErrorBoundary>
          <ProfileSetupPage />
        </ContentErrorBoundary>
      ),
    },
    {
      path: '/admin/login',
      element: <LoginTab />,
    },
    {
      path: '/admin/*',
      element: (
        <ContentErrorBoundary>
          <PrivateRoute>
            <Suspense fallback={<Spinner />}>
              <AdminRoutes />
            </Suspense>
          </PrivateRoute>
        </ContentErrorBoundary>
      ),
    },

    /* 웹뷰 */
    ...webviewRoutes,

    /* 개발 환경 전용 */
    ...(import.meta.env.DEV
      ? [{ path: '/error-test', element: <ErrorTestPage /> }]
      : []),

    { path: '*', element: <Navigate to='/' replace /> },
  ]);

  return <Suspense fallback={null}>{routes}</Suspense>;
};

export default AppRoutes;

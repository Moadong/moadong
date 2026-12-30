import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import {
  ACTIVITY_DESCRIPTION_MAX,
  BENEFITS_MAX,
  IDEAL_CANDIDATE_MAX,
  INTRO_DESCRIPTION_MAX,
} from '@/constants/adminFieldLimits';
import {
  Background,
  Layout,
  MainContent,
} from '@/pages/AdminPage/AdminPage.styles';
import ClubIntroEditTabMobile from '@/pages/AdminPage/tabs/ClubIntroEditTab/ClubIntroEditTabMobile';
import GlobalStyles from '@/styles/Global.styles';
import { theme } from '@/styles/theme';

const filled = location.search === '?filled';
const text = filled ? '매주 함께 모여 활동합니다. '.repeat(8) : '';
const awards = filled
  ? [5, 2, 3].map((count, i) => ({
      year: i === 0 ? 2025 : 2026,
      semesterTerm: i === 1 ? 'FIRST' : 'SECOND',
      achievements: Array(count).fill('수상'),
    }))
  : [];

// 실제 모바일 레이아웃과 폼을 렌더링하고 조회·저장 경로는 연결하지 않는다.
createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <ThemeProvider theme={theme}>
      <GlobalStyles />
      <Background>
        <Layout>
          <MainContent>
            <ClubIntroEditTabMobile
              fieldLimits={{
                introDescription: {
                  maxLength: INTRO_DESCRIPTION_MAX,
                  showMaxChar: true,
                },
                activityDescription: {
                  maxLength: ACTIVITY_DESCRIPTION_MAX,
                  showMaxChar: true,
                },
                idealCandidate: {
                  maxLength: IDEAL_CANDIDATE_MAX,
                  showMaxChar: true,
                },
                benefits: { maxLength: BENEFITS_MAX, showMaxChar: true },
              }}
              isPending={false}
              saveLabel='저장하기'
              introDescription={text}
              activityDescription={text.repeat(2)}
              idealCandidate={{ content: text, tags: [] }}
              benefits={text.repeat(2)}
              awards={awards}
              faqs={
                filled
                  ? [{ question: '처음 참여해도 되나요?', answer: text }]
                  : []
              }
              isDirty={false}
            />
          </MainContent>
        </Layout>
      </Background>
    </ThemeProvider>
  </MemoryRouter>,
);

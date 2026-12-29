import { PropsWithChildren } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { queryKeys } from '@/constants/queryKeys';
import useClubInfoEdit from './ClubInfoEditTab/hooks/useClubInfoEdit';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));
jest.mock('@/feedbackPrompt/feedbackPromptController', () => ({
  requestFeedbackPrompt: jest.fn(),
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => jest.fn());

const original = {
  introDescription: '  ' + '소'.repeat(597) + '\n',
  activityDescription: '활'.repeat(1000) + '동 ',
  idealCandidate: { tags: ['사진'], content: '인'.repeat(699) + '🙂' },
  benefits: '혜'.repeat(1000) + '\n택',
  awards: [{ year: 2024, semesterTerm: 'FIRST', achievements: ['입상'] }],
  faqs: [{ question: '질문', answer: '답변' }],
};

function setup<T>(
  hook: () => T,
  description: unknown = original,
  client = new QueryClient(),
) {
  const club = {
    id: 'club',
    name: '사진',
    category: '취미교양',
    division: '중동',
    tags: ['사진', '영상'],
    introduction: '한 줄 소개',
    presidentName: '',
    presidentPhoneNumber: '',
    socialLinks: { instagram: '', youtube: '', x: '' },
    description,
  };
  client.setQueryData(queryKeys.club.detail(club.id), club);
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={club} />}>
            <Route index element={children} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return renderHook(hook, { wrapper }).result;
}

beforeEach(() => {
  fetchMock.resetMocks();
  jest.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

async function requestBody() {
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe('https://test.invalid/api/club/info');
  expect(options?.method).toBe('PUT');
  return JSON.parse(String(options?.body));
}

it.each(['기본 정보', '링크', '자유 태그'])(
  '%s 저장 시 소개 전체를 보존한다',
  async (path) => {
    const editor = setup(useClubInfoEdit);
    const tags = ['기록', '전시'];
    const links = {
      instagram: 'https://www.instagram.com/example/',
      youtube: '',
    };
    if (path === '기본 정보') {
      act(() => editor.current.setIntroduction('바꾼 한 줄 소개'));
      act(() => editor.current.handleUpdateClub());
    } else if (path === '링크') {
      act(() => editor.current.handleUpdateClubWithLinks(links));
    } else {
      act(() => editor.current.handleUpdateClubWithTags(tags));
    }
    const body = await requestBody();
    expect(body.description).toEqual(original);
    if (path === '기본 정보') expect(body.introduction).toBe('바꾼 한 줄 소개');
    if (path === '링크') expect(body.socialLinks).toMatchObject(links);
    if (path === '자유 태그') expect(body.tags).toEqual(tags);
  },
);

it('기본 정보 저장 시 기존 description이 null이어도 필수 객체를 보낸다', async () => {
  const editor = setup(useClubInfoEdit, null);
  act(() => editor.current.setIntroduction('한 줄'));
  act(() => editor.current.handleUpdateClub());
  expect((await requestBody()).description).toMatchObject({
    introDescription: '',
    activityDescription: '',
    idealCandidate: { content: '' },
    benefits: '',
  });
});

it('기본 정보 저장 직후 소개 탭이 읽는 캐시에도 새 태그와 기존 장문이 함께 남는다', async () => {
  const client = new QueryClient();
  const editor = setup(useClubInfoEdit, original, client);
  const tags = ['산책', '문화'];
  act(() => editor.current.handleUpdateClubWithTags(tags));
  await requestBody();
  await waitFor(() =>
    expect(client.getQueryData(queryKeys.club.detail('club'))).toMatchObject({
      tags,
      description: original,
    }),
  );
});

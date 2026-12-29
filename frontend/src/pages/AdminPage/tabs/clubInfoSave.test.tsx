import { PropsWithChildren } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { queryKeys } from '@/constants/queryKeys';
import useClubInfoEdit from './ClubInfoEditTab/hooks/useClubInfoEdit';
import useClubIntroEdit from './ClubIntroEditTab/hooks/useClubIntroEdit';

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

it('소개를 같은 길이로 교체해도 활동, 인재상 태그와 내용, 혜택을 그대로 보낸다', async () => {
  const editor = setup(useClubIntroEdit);
  const introDescription = '새'.repeat(600);
  act(() => editor.current.setIntroDescription(introDescription));
  act(() => editor.current.handleUpdateClub());
  expect((await requestBody()).description).toEqual({
    ...original,
    introDescription,
  });
});

it('FAQ만 변경할 때 공백과 줄바꿈을 포함한 장문 네 개를 그대로 보낸다', async () => {
  const editor = setup(useClubIntroEdit);
  const faqs = [{ question: '질문', answer: '새 답변' }];
  act(() => editor.current.setFaqs(faqs));
  act(() => editor.current.handleUpdateClub());
  expect((await requestBody()).description).toEqual({ ...original, faqs });
});

it('수상 내역만 저장하면 원문과 태그를 그대로 보낸다', async () => {
  const editor = setup(useClubIntroEdit);
  act(() => editor.current.handleUpdateClubWithAwards([]));
  expect((await requestBody()).description).toEqual({
    ...original,
    awards: [],
  });
});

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

it('수상 내역 저장 시 수정하지 않은 null 본문과 인재상을 빈 문자열로 바꾸지 않는다', async () => {
  const description = {
    ...original,
    introDescription: null,
    idealCandidate: null,
    benefits: null,
  };
  const editor = setup(useClubIntroEdit, description);
  act(() => editor.current.handleUpdateClubWithAwards([]));
  expect((await requestBody()).description).toEqual({
    ...description,
    awards: [],
  });
});

it.each([400, 409])(
  '%i 응답 뒤 편집값을 유지하고 자동으로 재시도하지 않는다',
  async (status) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockResponseOnce(
      JSON.stringify({ statuscode: status === 400 ? '600-19' : 'CONFLICT' }),
      { status },
    );
    const editor = setup(useClubIntroEdit);
    const draft = '수'.repeat(550);
    act(() => editor.current.setIntroDescription(draft));
    act(() => editor.current.handleUpdateClub());
    await waitFor(() =>
      expect(window.alert).toHaveBeenCalledWith(
        expect.stringContaining('실패'),
      ),
    );
    expect(editor.current.introDescription).toBe(draft);
    expect(editor.current.fieldLimits.introDescription.maxLength).toBe(600);
    expect(editor.current.isDirty).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);

it('소개 저장 직후 재조회가 끝나기 전에도 다른 탭은 축소해 저장한 소개를 읽는다', async () => {
  const client = new QueryClient();
  const editor = setup(useClubIntroEdit, original, client);
  const shortened = '가'.repeat(550);
  act(() => editor.current.setIntroDescription(shortened));
  act(() => editor.current.handleUpdateClub());
  await waitFor(() => expect(editor.current.isDirty).toBe(false));
  expect(client.getQueryData(queryKeys.club.detail('club'))).toMatchObject({
    description: { ...original, introDescription: shortened },
  });
});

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

it('저장 중 추가로 입력한 값은 남기고 전송한 길이만 다음 한도로 적용한다', async () => {
  const editor = setup(useClubIntroEdit);
  const sent = '가'.repeat(550);
  const next = '나'.repeat(520);
  act(() => editor.current.setIntroDescription(sent));
  act(() => {
    editor.current.handleUpdateClub();
    editor.current.setIntroDescription(next);
  });
  expect((await requestBody()).description.introDescription).toBe(sent);
  await waitFor(() =>
    expect(editor.current.fieldLimits.introDescription.maxLength).toBe(550),
  );
  expect(editor.current.introDescription).toBe(next);
  expect(editor.current.isDirty).toBe(true);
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

it('인재상 본문만 교체할 때 null 태그를 그대로 보낸다', async () => {
  const editor = setup(useClubIntroEdit, {
    ...original,
    idealCandidate: { tags: null, content: '기존' },
  });
  act(() =>
    editor.current.setIdealCandidate({
      ...editor.current.idealCandidate,
      content: '교체',
    }),
  );
  act(() => editor.current.handleUpdateClub());
  expect((await requestBody()).description.idealCandidate).toEqual({
    tags: null,
    content: '교체',
  });
});

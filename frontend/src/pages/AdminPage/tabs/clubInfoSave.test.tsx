import { PropsWithChildren, useLayoutEffect } from 'react';
import {
  MemoryRouter,
  Outlet,
  Route,
  Routes,
  useOutletContext,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { queryKeys } from '@/constants/queryKeys';
import { clubQueries, useGetClubDetail } from '@/hooks/Queries/useClub';
import { adminClubId, signInAdmin } from '@/mocks/adminSession';
import type { ClubDetail } from '@/types/club';
import useClubInfoEdit from './ClubInfoEditTab/hooks/useClubInfoEdit';
import useClubIntroEdit from './ClubIntroEditTab/hooks/useClubIntroEdit';

beforeEach(signInAdmin);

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

// 캐시 변경은 화면에 전달하되 GET 요청 시점은 각 테스트에서 제어한다.
function ClubOutlet() {
  const { data } = useGetClubDetail(adminClubId, { enabled: false });
  return <Outlet context={data} />;
}

function setup<T>(
  hook: () => T,
  description: unknown = original,
  client = new QueryClient(),
) {
  const club = {
    id: adminClubId,
    version: 12,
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
  fetchMock.mockResponse(async (request) => {
    const { changes, version } = await request.json();
    const saved = {
      ...club,
      ...changes,
      version: version + 1,
      description: changes.description
        ? {
            ...(description ?? {}),
            ...changes.description,
            ...(changes.description.idealCandidate
              ? {
                  idealCandidate: {
                    ...(description as ClubDetail['description'] | null)
                      ?.idealCandidate,
                    ...changes.description.idealCandidate,
                  },
                }
              : {}),
          }
        : description,
    };
    return {
      body: JSON.stringify({ data: { club: saved } }),
      headers: { 'Content-Type': 'application/json' },
    };
  });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Routes>
          <Route element={<ClubOutlet />}>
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
  expect(options?.method).toBe('PATCH');
  const patch = JSON.parse(String(options?.body));
  expect(patch.version).toBe(12);
  return patch.changes;
}

it('소개를 같은 길이로 교체하면 활동, 인재상 태그와 내용, 혜택은 전송하지 않는다', async () => {
  const editor = setup(useClubIntroEdit);
  const introDescription = '새'.repeat(600);
  act(() => editor.current.setIntroDescription(introDescription));
  act(() => editor.current.handleUpdateClub());
  expect((await requestBody()).description).toEqual({
    introDescription,
  });
});

it('FAQ만 변경할 때 공백과 줄바꿈을 포함한 장문 네 개를 보존한다', async () => {
  const client = new QueryClient();
  const editor = setup(useClubIntroEdit, original, client);
  const faqs = [{ id: 'local-only', question: '질문', answer: '새 답변' }];
  act(() => editor.current.setFaqs(faqs));
  act(() => editor.current.handleUpdateClub());
  const savedFaqs = [{ question: '질문', answer: '새 답변' }];
  expect((await requestBody()).description).toEqual({ faqs: savedFaqs });
  await waitFor(() =>
    expect(
      client.getQueryData(queryKeys.club.detail(adminClubId)),
    ).toMatchObject({
      version: 13,
      description: { ...original, faqs: savedFaqs },
    }),
  );
});

it('수상 내역만 저장하면 원문과 태그를 전송하지 않는다', async () => {
  const editor = setup(useClubIntroEdit);
  act(() => editor.current.handleUpdateClubWithAwards([]));
  expect((await requestBody()).description).toEqual({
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
    expect(body).not.toHaveProperty('description');
    if (path === '기본 정보') expect(body.introduction).toBe('바꾼 한 줄 소개');
    if (path === '링크')
      expect(body.socialLinks).toEqual({ instagram: links.instagram });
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
  const client = new QueryClient();
  const editor = setup(useClubIntroEdit, description, client);
  act(() => editor.current.handleUpdateClubWithAwards([]));
  expect((await requestBody()).description).toEqual({ awards: [] });
  await waitFor(() =>
    expect(
      client.getQueryData(queryKeys.club.detail(adminClubId)),
    ).toMatchObject({
      version: 13,
      description: { ...description, awards: [] },
    }),
  );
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
  expect(client.getQueryData(queryKeys.club.detail(adminClubId))).toMatchObject(
    {
      description: { ...original, introDescription: shortened },
    },
  );
});

it('기본 정보 저장 시 기존 description이 null이어도 빈 객체로 덮어쓰지 않는다', async () => {
  const editor = setup(useClubInfoEdit, null);
  act(() => editor.current.setIntroduction('한 줄'));
  act(() => editor.current.handleUpdateClub());
  expect(await requestBody()).toEqual({ introduction: '한 줄' });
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
    expect(
      client.getQueryData(queryKeys.club.detail(adminClubId)),
    ).toMatchObject({
      tags,
      description: original,
    }),
  );
});

it('인재상 본문만 교체할 때 null 태그를 전송하지 않는다', async () => {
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
    content: '교체',
  });
});

async function refetchIntro(client: QueryClient, introDescription: string) {
  const club = client.getQueryData<ClubDetail>(
    queryKeys.club.detail(adminClubId),
  );
  fetchMock.mockResponseOnce(
    JSON.stringify({
      club: { ...club, description: { ...original, introDescription } },
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  await act(async () => {
    await client.fetchQuery({
      ...clubQueries.detail(adminClubId),
      staleTime: 0,
      retry: false,
    });
  });
}

it('편집 전 재조회 결과가 반영된 첫 화면부터 새 원문과 한도를 함께 보여준다', async () => {
  const client = new QueryClient();
  const fresh = '새'.repeat(540);
  const frames: [string, number][] = [];
  setup(
    function useObservedEditor() {
      const editor = useClubIntroEdit();
      const club = useOutletContext<ClubDetail>();
      useLayoutEffect(() => {
        if (club.description.introDescription === fresh) {
          frames.push([
            editor.introDescription,
            editor.fieldLimits.introDescription.maxLength,
          ]);
        }
      });
    },
    original,
    client,
  );

  await refetchIntro(client, fresh);
  await waitFor(() => expect(frames[0]).toEqual([fresh, 540]));
});

function useEditorWithClub() {
  return { ...useClubIntroEdit(), club: useOutletContext<ClubDetail>() };
}

it('편집 중 재조회는 초안과 기존 한도를 유지하고 원복 시 무시했던 응답을 다시 적용하지 않는다', async () => {
  const client = new QueryClient();
  const editor = setup(useEditorWithClub, original, client);
  const draft = '수'.repeat(580);
  act(() => editor.current.setIntroDescription(draft));
  const fresh = '새'.repeat(540);
  await refetchIntro(client, fresh);
  await waitFor(() =>
    expect(editor.current.club.description.introDescription).toBe(fresh),
  );
  expect(editor.current.introDescription).toBe(draft);
  expect(editor.current.fieldLimits.introDescription.maxLength).toBe(600);
  act(() => editor.current.setIntroDescription(original.introDescription));
  expect(editor.current.isDirty).toBe(false);
  expect(editor.current.introDescription).toBe(original.introDescription);
  await refetchIntro(client, '다'.repeat(510));
  await waitFor(() =>
    expect(editor.current.fieldLimits.introDescription.maxLength).toBe(510),
  );
});

async function startPendingIntroSave() {
  const client = new QueryClient();
  const editor = setup(useEditorWithClub, original, client);
  let complete!: (body: string) => void;
  const pending = new Promise<string>((resolve) => {
    complete = resolve;
  });
  fetchMock.mockResponseOnce(async () => ({
    body: await pending,
    headers: { 'Content-Type': 'application/json' },
  }));
  const sent = '가'.repeat(550);
  act(() => editor.current.setIntroDescription(sent));
  act(() => editor.current.handleUpdateClub());
  expect((await requestBody()).description.introDescription).toBe(sent);
  await waitFor(() => expect(editor.current.isPending).toBe(true));
  return {
    client,
    editor,
    complete: () =>
      complete(
        JSON.stringify({
          data: {
            club: {
              ...client.getQueryData<ClubDetail>(
                queryKeys.club.detail(adminClubId),
              ),
              version: 13,
              description: { ...original, introDescription: sent },
            },
          },
        }),
      ),
  };
}

it('저장 중 초안을 원복하면 재조회가 도착해도 원문을 유지한다', async () => {
  const { client, editor, complete } = await startPendingIntroSave();
  act(() => editor.current.setIntroDescription(original.introDescription));
  expect(editor.current.isDirty).toBe(false);
  const fresh = '다'.repeat(520);
  await refetchIntro(client, fresh);
  await waitFor(() =>
    expect(editor.current.club.description.introDescription).toBe(fresh),
  );
  expect(editor.current.isPending).toBe(true);
  expect(editor.current.introDescription).toBe(original.introDescription);
  complete();
  await waitFor(() => expect(editor.current.isPending).toBe(false));
  expect(editor.current.introDescription).toBe(original.introDescription);
  expect(editor.current.isDirty).toBe(true);
  expect(editor.current.fieldLimits.introDescription.helperText).toContain(
    '600 / 550',
  );
});

it('저장 응답과 재조회가 늦게 와도 요청 뒤 늘린 장문은 남기고 재전송을 차단한다', async () => {
  const { client, editor, complete } = await startPendingIntroSave();
  const next = '나'.repeat(580);
  act(() => editor.current.setIntroDescription(next));
  complete();
  await waitFor(() => expect(editor.current.isPending).toBe(false));
  const fresh = '다'.repeat(520);
  await refetchIntro(client, fresh);
  await waitFor(() =>
    expect(editor.current.club.description.introDescription).toBe(fresh),
  );
  expect(editor.current.introDescription).toBe(next);
  expect(editor.current.fieldLimits.introDescription.helperText).toContain(
    '580 / 550',
  );
  act(() => editor.current.handleUpdateClub());
  expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('초과'));
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

import type { PropsWithChildren } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { queryKeys } from '@/constants/queryKeys';
import { clubQueries, useGetClubDetail } from '@/hooks/Queries/useClub';
import { adminClubId, signInAdmin } from '@/mocks/adminSession';
import useClubInfoEdit from '@/pages/AdminPage/tabs/ClubInfoEditTab/hooks/useClubInfoEdit';
import useClubIntroEdit from '@/pages/AdminPage/tabs/ClubIntroEditTab/hooks/useClubIntroEdit';
import useClubInfoDraft from './useClubInfoDraft';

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

const detailUrl = 'https://test.invalid/api/club/' + adminClubId;
const saveUrl = 'https://test.invalid/api/club/info';
const original = {
  id: adminClubId,
  version: 12,
  name: '사진',
  category: '취미교양',
  division: '중동',
  introduction: '한 줄 소개',
  tags: ['사진', '영상'],
  presidentName: '회장',
  presidentPhoneNumber: '',
  socialLinks: {
    instagram: 'https://www.instagram.com/photo/',
    youtube: '',
    x: 'https://x.com/photo',
  },
  description: {
    introDescription: '  ' + '소'.repeat(597) + '\n',
    activityDescription: '활'.repeat(1000) + '동 ',
    idealCandidate: { tags: ['사진'], content: '인'.repeat(699) + '🙂' },
    benefits: '혜'.repeat(1000) + '\n택',
    awards: [{ year: 2024, semesterTerm: 'FIRST', achievements: ['입상'] }],
    faqs: [{ question: '질문', answer: '답변' }],
  },
};

// 두 편집자가 같은 응답을 조회한 시점부터 시작한다. 백그라운드 GET은 테스트가 제어한다.
function ClubOutlet() {
  const { data } = useGetClubDetail(adminClubId, { enabled: false });
  return <Outlet context={data} />;
}

function openEditor<T>(hook: () => T, club: unknown = original) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(queryKeys.club.detail(adminClubId), club);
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
  const { result } = renderHook(hook, { wrapper });
  return { editor: result, client };
}

beforeEach(() => {
  fetchMock.resetMocks();
  jest.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const json = (data: unknown, status = 200) => ({
  body: JSON.stringify(data),
  headers: { 'Content-Type': 'application/json' },
  status,
});

// #2675의 두 경로에서 실제로 덮어쓴 원문을 관찰한다. PUT은 전체 본문을
// 교체하고 PATCH는 조회 버전이 일치할 때만 보낸 필드에 반영한다.
function concurrentSave(
  other: Partial<typeof original.description>,
  conflictOnFirstWrite = false,
) {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let stored = {
    ...original,
    version: 13,
    description: { ...original.description, ...other },
  };
  const writes: { method: string; body: unknown; status: number }[] = [];
  fetchMock.mockResponse(async (request) => {
    if (request.method === 'GET' && request.url === detailUrl) {
      return json({ data: { club: stored } });
    }
    if (request.url !== saveUrl || !['PUT', 'PATCH'].includes(request.method)) {
      return json({}, 404);
    }
    const body = await request.json();
    const put = request.method === 'PUT';
    if (
      (conflictOnFirstWrite && !writes.length) ||
      (!put && body.version !== stored.version)
    ) {
      writes.push({ method: request.method, body, status: 409 });
      return json({ statuscode: '100-1' }, 409);
    }
    const changes = put ? body : body.changes;
    stored = {
      ...stored,
      ...changes,
      version: stored.version + 1,
      description: put
        ? body.description
        : { ...stored.description, ...changes.description },
    };
    writes.push({ method: request.method, body, status: 200 });
    return put
      ? json({ data: 'success update club' })
      : json({ data: { club: stored } });
  });
  return { read: () => stored, writes };
}

async function save(client: QueryClient, submit: () => void) {
  const before = fetchMock.mock.calls.length;
  act(() => {
    submit();
  });
  await waitFor(() => {
    expect(fetchMock.mock.calls.length).toBeGreaterThan(before);
    expect(client.isMutating()).toBe(0);
    expect(client.isFetching()).toBe(0);
  });
}

describe('#2675 동시 편집', () => {
  it('이전 화면에서 이름을 저장해도 다른 관리자가 같은 길이로 교체한 600자 소개를 보존한다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit);
    act(() => editor.current.setClubName('새 이름'));
    const latest = '새'.repeat(600);
    const server = concurrentSave({ introDescription: latest });

    await save(client, editor.current.handleUpdateClub);
    expect({
      method: server.writes[0]?.method,
      introPreserved: server.read().description.introDescription === latest,
    }).toEqual({ method: 'PATCH', introPreserved: true });
    expect(server.writes.map((w) => w.status)).toEqual([409]);
    expect(editor.current.clubName).toBe('새 이름');
    expect(editor.current.isDirty).toBe(true);

    await save(client, editor.current.handleUpdateClub);
    expect(server.writes[1]).toEqual({
      method: 'PATCH',
      body: {
        expectedClubId: adminClubId,
        version: 13,
        changes: { name: '새 이름' },
      },
      status: 200,
    });
    expect(server.read()).toMatchObject({
      name: '새 이름',
      description: { introDescription: latest },
    });
  });

  it('409 후 소개만 수동 재저장하면 다른 관리자가 교체한 활동 원문도 남는다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    const mine = '수'.repeat(550);
    const theirs = '타'.repeat(original.description.activityDescription.length);
    act(() => editor.current.setIntroDescription(mine));
    const server = concurrentSave({ activityDescription: theirs }, true);

    await save(client, editor.current.handleUpdateClub);
    expect(server.writes.map((w) => w.status)).toEqual([409]);
    expect(editor.current.introDescription).toBe(mine);
    expect(editor.current.isDirty).toBe(true);
    await save(client, editor.current.handleUpdateClub);

    const saved = server.read().description;
    expect({
      introSaved: saved.introDescription === mine,
      activityPreserved: saved.activityDescription === theirs,
      retry: server.writes[1]?.method,
    }).toEqual({ introSaved: true, activityPreserved: true, retry: 'PATCH' });
    expect(server.writes[1]).toEqual({
      method: 'PATCH',
      body: {
        expectedClubId: adminClubId,
        version: 13,
        changes: { description: { introDescription: mine } },
      },
      status: 200,
    });
  });

  it('같은 소개가 충돌하면 내 초안을 보존하고 선택 전에는 서버 원문을 덮어쓰지 않는다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    const mine = '내'.repeat(550);
    const theirs = '상'.repeat(550);
    act(() => editor.current.setIntroDescription(mine));
    const server = concurrentSave({ introDescription: theirs }, true);
    await save(client, editor.current.handleUpdateClub);
    expect(server.writes.map((w) => w.status)).toEqual([409]);
    expect(editor.current.introDescription).toBe(mine);

    await act(async () => {
      editor.current.handleUpdateClub();
    });
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect({
      writes: server.writes.map((w) => w.status),
      serverTextPreserved:
        server.read().description.introDescription === theirs,
    }).toEqual({ writes: [409], serverTextPreserved: true });
    expect(editor.current.introDescription).toBe(mine);
  });
});

function expectPatch(changes: unknown) {
  const writes = fetchMock.mock.calls.filter(([url]) => url === saveUrl);
  expect(writes).toHaveLength(1);
  const init = writes[0][1];
  const body = JSON.parse(String(init?.body));
  expect({
    method: init?.method,
    version: body.version,
    keys: Object.keys(body).sort(),
  }).toEqual({
    method: 'PATCH',
    version: 12,
    keys: ['changes', 'expectedClubId', 'version'],
  });
  expect(body.changes).toEqual(changes);
}

describe('#2675 저장 범위', () => {
  beforeEach(() => {
    fetchMock.mockResponse(async (request) => {
      const { changes } = await request.json();
      return json({
        data: {
          club: {
            ...original,
            version: 13,
            ...changes,
            socialLinks: { ...original.socialLinks, ...changes.socialLinks },
            description: { ...original.description, ...changes.description },
          },
        },
      });
    });
  });
  it('기본 정보에서 한 줄 소개만 바꾸면 변경하지 않은 장문과 연락처를 보내지 않는다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit);
    act(() => editor.current.setIntroduction('새 한 줄'));
    await save(client, editor.current.handleUpdateClub);
    expectPatch({ introduction: '새 한 줄' });
  });

  it('소개 객체가 null인 동아리의 이름을 바꿔도 빈 소개 객체를 만들지 않는다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit, {
      ...original,
      description: null,
    });
    act(() => editor.current.setClubName('새 이름'));
    await save(client, editor.current.handleUpdateClub);
    expectPatch({ name: '새 이름' });
  });

  it('모바일 링크 삭제는 해당 플랫폼만 null로 보내고 다른 링크와 미저장 이름을 제외한다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit);
    act(() => editor.current.setClubName('편집 중'));
    await save(client, () =>
      editor.current.handleUpdateClubWithLinks({ instagram: '', youtube: '' }),
    );
    expectPatch({ socialLinks: { instagram: null } });
    expect(editor.current.clubName).toBe('편집 중');
    expect(editor.current.isDirty).toBe(true);
  });

  it('모바일 자유 태그만 저장하면 미저장 한 줄 소개는 보내지 않는다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit);
    act(() => editor.current.setIntroduction('편집 중'));
    await save(client, () => editor.current.handleUpdateClubWithTags(['전시']));
    expectPatch({ tags: ['전시'] });
    expect(editor.current.isDirty).toBe(true);
  });

  it('장문 소개를 같은 길이로 바꾸면 소개 본문만 보낸다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    const introDescription = '새'.repeat(600);
    act(() => editor.current.setIntroDescription(introDescription));
    await save(client, editor.current.handleUpdateClub);
    expectPatch({ description: { introDescription } });
  });

  it('인재상 본문 변경은 기존 태그를 보내지 않는다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    act(() =>
      editor.current.setIdealCandidate({
        ...editor.current.idealCandidate,
        content: '교체',
      }),
    );
    await save(client, editor.current.handleUpdateClub);
    expectPatch({ description: { idealCandidate: { content: '교체' } } });
  });

  it('마지막 FAQ를 삭제하면 빈 FAQ 배열만 보낸다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    act(() => editor.current.setFaqs([]));
    await save(client, editor.current.handleUpdateClub);
    expectPatch({ description: { faqs: [] } });
  });

  it('모바일 수상 내역 삭제는 미저장 소개와 기존 장문을 보내지 않는다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    act(() => editor.current.setIntroDescription('편집 중'));
    await save(client, () => editor.current.handleUpdateClubWithAwards([]));
    expectPatch({ description: { awards: [] } });
    expect(editor.current.introDescription).toBe('편집 중');
    expect(editor.current.isDirty).toBe(true);
  });

  it('편집 중 상세 재조회가 도착해도 초안의 조회 버전만 최신으로 바꾸지 않는다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    act(() => editor.current.setIntroDescription('내 초안'));
    const updated = { ...original, version: 13, name: '변경된 이름' };
    fetchMock.mockResponseOnce(async () => json({ data: { club: updated } }));
    await act(async () => {
      await client.fetchQuery({
        ...clubQueries.detail(adminClubId),
        staleTime: 0,
      });
    });
    await save(client, editor.current.handleUpdateClub);
    expectPatch({ description: { introDescription: '내 초안' } });
  });
});

describe('#2675 저장 기준과 충돌 해결', () => {
  it.each([undefined, null, -1, '12'])(
    '조회 버전이 %p이면 저장하지 않고 초안을 유지한다',
    async (version) => {
      const { editor } = openEditor(useClubInfoEdit, { ...original, version });
      act(() => editor.current.setClubName('초안'));
      await act(async () => {
        editor.current.handleUpdateClub();
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(editor.current.isDirty).toBe(true);
      expect(window.alert).toHaveBeenCalledWith(
        expect.stringContaining('조회'),
      );
    },
  );

  it('이름 중복은 버전 충돌로 처리하지 않는다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit);
    fetchMock.mockResponseOnce(async () => json({ statuscode: '600-11' }, 409));
    act(() => editor.current.setClubName('중복'));
    await save(client, editor.current.handleUpdateClub);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(editor.current.isDirty).toBe(true);
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('이름'));
  });

  it('충돌 후 재조회 실패 시 원래 버전과 초안으로만 다시 시도한다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit);
    act(() => editor.current.setClubName('새 이름'));
    fetchMock
      .mockResponseOnce(async () => json({ statuscode: '100-1' }, 409))
      .mockResponseOnce(async () => json({}, 500))
      .mockResponseOnce(async () =>
        json({ data: { club: { ...original, name: '새 이름', version: 13 } } }),
      );
    await save(client, editor.current.handleUpdateClub);
    expect(editor.current.isDirty).toBe(true);
    expect(fetchMock.mock.calls[1][0]).toBe(detailUrl);
    await save(client, editor.current.handleUpdateClub);
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      expectedClubId: adminClubId,
      version: 12,
      changes: { name: '새 이름' },
    });
  });

  it('저장 중 입력한 이름은 유지하고 두 번째 저장은 응답 버전을 사용한다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit, {
      ...original,
      version: 0,
    });
    fetchMock
      .mockResponseOnce(async () =>
        json({ data: { club: { ...original, name: '첫 이름', version: 1 } } }),
      )
      .mockResponseOnce(async () =>
        json({ data: { club: { ...original, name: '두 번째', version: 2 } } }),
      );
    act(() => editor.current.setClubName('첫 이름'));
    await save(client, () => {
      editor.current.handleUpdateClub();
      editor.current.setClubName('두 번째');
    });
    expect(editor.current.clubName).toBe('두 번째');
    expect(editor.current.isDirty).toBe(true);
    await save(client, editor.current.handleUpdateClub);
    expect(
      fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body))),
    ).toEqual([
      { expectedClubId: adminClubId, version: 0, changes: { name: '첫 이름' } },
      { expectedClubId: adminClubId, version: 1, changes: { name: '두 번째' } },
    ]);
    expect(editor.current.isDirty).toBe(false);
  });

  it('충돌한 장문에서 내 초안을 선택해도 최신 길이를 초과하면 재전송을 차단한다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    const server = concurrentSave({ introDescription: '상'.repeat(520) });
    act(() => editor.current.setIntroDescription('내'.repeat(560)));
    await save(client, editor.current.handleUpdateClub);
    expect(editor.current.conflict?.label).toBe('동아리 소개');
    act(() => editor.current.conflict?.choose('mine'));
    expect(editor.current.fieldLimits.introDescription.helperText).toContain(
      '560 / 520',
    );
    await act(async () => {
      editor.current.handleUpdateClub();
    });
    expect(server.writes).toHaveLength(1);
    act(() => editor.current.setIntroDescription('내'.repeat(510)));
    await save(client, editor.current.handleUpdateClub);
    expect(server.read().description.introDescription).toBe('내'.repeat(510));
  });

  it('여러 항목 중 겹친 소개만 최신 값으로 선택하고 재충돌하면 다시 비교한다', async () => {
    const { editor, client } = openEditor(useClubIntroEdit);
    act(() => {
      editor.current.setIntroDescription('내 소개');
      editor.current.setBenefits('내 혜택');
    });
    const server = concurrentSave({ introDescription: '새 소개' });
    await save(client, editor.current.handleUpdateClub);
    expect(editor.current.conflict?.label).toBe('동아리 소개');
    act(() => editor.current.conflict?.choose('latest'));
    expect(editor.current.introDescription).toBe('새 소개');
    expect(editor.current.benefits).toBe('내 혜택');
    expect(server.writes).toHaveLength(1);
    server.read().version = 14;
    server.read().description.benefits = '새 혜택';
    await save(client, editor.current.handleUpdateClub);
    expect(server.writes[1].body).toEqual({
      expectedClubId: adminClubId,
      version: 13,
      changes: { description: { benefits: '내 혜택' } },
    });
    expect(editor.current.conflict?.label).toBe('혜택');
    act(() => editor.current.conflict?.choose('mine'));
    expect(server.writes).toHaveLength(2);
    await save(client, editor.current.handleUpdateClub);
    expect(server.writes[2].body).toEqual({
      expectedClubId: adminClubId,
      version: 14,
      changes: { description: { benefits: '내 혜택' } },
    });
    expect(server.read().description).toMatchObject({
      introDescription: '새 소개',
      benefits: '내 혜택',
    });
  });
});

it('기존 링크가 현재 형식에 맞지 않아도 이름만 바꿀 수 있다', async () => {
  const { editor, client } = openEditor(useClubInfoEdit, {
    ...original,
    socialLinks: {
      ...original.socialLinks,
      youtube: 'https://www.youtube.com/@photo?si=legacy',
    },
  });
  act(() => editor.current.setClubName('새 이름'));
  fetchMock.mockResponseOnce(async () =>
    json({ data: { club: { ...original, name: '새 이름', version: 13 } } }),
  );
  await save(client, editor.current.handleUpdateClub);
  expectPatch({ name: '새 이름' });
  act(() => editor.current.handleSocialLinkChange('youtube', '형식 오류'));
  await act(async () => {
    editor.current.handleUpdateClub();
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('충돌 후 다른 동아리 응답이 오면 캐시와 편집값을 교체하지 않는다', async () => {
  const { editor, client } = openEditor(useClubInfoEdit);
  act(() => editor.current.setClubName('내 초안'));
  fetchMock
    .mockResponseOnce(async () => json({ statuscode: '100-1' }, 409))
    .mockResponseOnce(async () =>
      json({ data: { club: { ...original, id: 'other', version: 13 } } }),
    );
  await save(client, editor.current.handleUpdateClub);
  expect(client.getQueryData(queryKeys.club.detail(adminClubId))).toMatchObject(
    {
      id: adminClubId,
      version: 12,
    },
  );
  expect(editor.current.clubName).toBe('내 초안');
});

it('모바일 태그 단독 저장 충돌 후 수동 재시도에도 미저장 이름은 포함하지 않는다', async () => {
  const { editor, client } = openEditor(useClubInfoEdit);
  act(() => editor.current.setClubName('미저장 이름'));
  const server = concurrentSave({ introDescription: '타인의 소개' });
  await save(client, () => editor.current.handleUpdateClubWithTags(['태그']));
  expect(editor.current.saveLabel).toBe('자유태그만 저장');
  await save(client, editor.current.handleUpdateClub);
  expect(server.writes[1].body).toEqual({
    expectedClubId: adminClubId,
    version: 13,
    changes: { tags: ['태그'] },
  });
  expect(server.read().name).toBe(original.name);
  expect(editor.current.clubName).toBe('미저장 이름');
  expect(editor.current.isDirty).toBe(true);
  await save(client, editor.current.handleUpdateClub);
  expect(server.writes[2].body).toEqual({
    expectedClubId: adminClubId,
    version: 14,
    changes: { name: '미저장 이름' },
  });
});

it('수상 단독 저장이 충돌해도 미저장 소개는 분리하고 최신 활동을 유지한다', async () => {
  const { editor, client } = openEditor(useClubIntroEdit);
  act(() => editor.current.setIntroDescription('미저장 소개'));
  const server = concurrentSave({ activityDescription: '최신 활동' });
  await save(client, () => editor.current.handleUpdateClubWithAwards([]));
  expect(editor.current.saveLabel).toBe('수상 내역만 저장');
  await save(client, editor.current.handleUpdateClub);
  expect(server.writes[1].body).toEqual({
    expectedClubId: adminClubId,
    version: 13,
    changes: { description: { awards: [] } },
  });
  expect(server.read().description).toMatchObject({
    introDescription: original.description.introDescription,
    activityDescription: '최신 활동',
  });
  expect(editor.current.introDescription).toBe('미저장 소개');
  expect(editor.current.isDirty).toBe(true);
});

it('모바일 링크 화면을 열어 둔 동안 도착한 새 응답으로 조회 버전을 교체하지 않는다', async () => {
  const { editor, client } = openEditor(useClubInfoEdit);
  act(() => editor.current.setSubpageOpen(true));
  act(() => {
    client.setQueryData(queryKeys.club.detail(adminClubId), {
      ...original,
      version: 13,
      name: '재조회',
    });
  });
  await waitFor(() => expect(editor.current.clubDetail?.name).toBe('재조회'));
  fetchMock
    .mockResponseOnce(async () => json({ statuscode: '100-1' }, 409))
    .mockResponseOnce(async () =>
      json({ data: { club: { ...original, version: 13, name: '재조회' } } }),
    );
  await save(client, () =>
    editor.current.handleUpdateClubWithLinks({ instagram: '', youtube: '' }),
  );
  expectPatch({ socialLinks: { instagram: null } });
  expect(editor.current.clubName).toBe('재조회');
});

it('링크 충돌 후 재조회까지 실패해도 링크만 재시도하며 이름 초안을 보존한다', async () => {
  const { editor, client } = openEditor(useClubInfoEdit);
  act(() => editor.current.setClubName('편집 중'));
  fetchMock
    .mockResponseOnce(async () => json({ statuscode: '100-1' }, 409))
    .mockResponseOnce(async () => json({}, 500))
    .mockResponseOnce(async () =>
      json({
        data: {
          club: {
            ...original,
            version: 13,
            socialLinks: { ...original.socialLinks, instagram: null },
          },
        },
      }),
    );
  await save(client, () =>
    editor.current.handleUpdateClubWithLinks({ instagram: '', youtube: '' }),
  );
  expect(editor.current.saveLabel).toBe('인스타그램만 저장');
  await save(client, editor.current.handleUpdateClub);
  expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
    expectedClubId: adminClubId,
    version: 12,
    changes: { socialLinks: { instagram: null } },
  });
  expect(editor.current.clubName).toBe('편집 중');
  expect(editor.current.isDirty).toBe(true);
});

describe('자유태그 입력 칸과 저장값', () => {
  it.each([{ tags: [] }, { tags: ['사진'] }])(
    '기존 태그가 $tags 인 경우 둘째 칸을 원복하면 다른 관리자의 태그와 충돌하지 않는다',
    async ({ tags }) => {
      const { editor, client } = openEditor(useClubInfoEdit, {
        ...original,
        tags,
      });
      const initial = editor.current.clubTags;
      act(() => editor.current.setClubTags([initial[0], '임시']));
      expect(editor.current.clubTags[1]).toBe('임시');
      act(() => editor.current.setClubTags([initial[0], '']));
      expect(editor.current.isDirty).toBe(false);
      await act(async () => {
        editor.current.handleUpdateClub();
      });
      expect(fetchMock).not.toHaveBeenCalled();
      const server = concurrentSave({});
      act(() => editor.current.setClubName('새 이름'));
      await save(client, editor.current.handleUpdateClub);
      expect(server.writes[0].body).toEqual({
        expectedClubId: adminClubId,
        version: 12,
        changes: { name: '새 이름' },
      });
      expect(editor.current.conflict).toBeNull();
      expect(editor.current.clubTags).toEqual(original.tags);
    },
  );
  it.each([
    { slots: ['', '영상'], tags: ['영상'] },
    { slots: ['', ''], tags: [] },
  ])(
    '모바일에서 태그를 지우면 빈 칸 없이 $tags 만 보낸다',
    async ({ slots, tags }) => {
      const { editor, client } = openEditor(useClubInfoEdit);
      fetchMock.mockResponseOnce(async () =>
        json({ data: { club: { ...original, version: 13, tags } } }),
      );
      await save(client, () => editor.current.handleUpdateClubWithTags(slots));
      expectPatch({ tags });
      expect(editor.current.isDirty).toBe(false);
    },
  );
  it('같은 태그를 저장한 다른 편집자와 빈 칸 위치만 다르면 충돌하지 않는다', async () => {
    const { editor, client } = openEditor(useClubInfoEdit);
    const server = concurrentSave({});
    server.read().tags = ['영상'];
    act(() => editor.current.setClubTags(['', '영상']));
    await save(client, editor.current.handleUpdateClub);
    expect(editor.current.conflict).toBeNull();
    expect(editor.current.isDirty).toBe(false);
  });
});

it('두 링크의 재시도 중 하나를 원복하면 남은 플랫폼만 표시하고 전송한다', async () => {
  const { editor, client } = openEditor(useClubInfoEdit);
  const server = concurrentSave({});
  const youtube = 'https://www.youtube.com/@photo';
  act(() => editor.current.setClubName('미저장 이름'));
  await save(client, () =>
    editor.current.handleUpdateClubWithLinks({ instagram: '', youtube }),
  );
  expect(editor.current.saveLabel).toBe('링크만 저장');
  act(() =>
    editor.current.handleSocialLinkChange(
      'instagram',
      original.socialLinks.instagram,
    ),
  );
  expect(editor.current.saveLabel).toBe('유튜브만 저장');
  await save(client, editor.current.handleUpdateClub);
  expect(server.writes[1].body).toEqual({
    expectedClubId: adminClubId,
    version: 13,
    changes: { socialLinks: { youtube } },
  });
  expect(editor.current.saveLabel).toBe('저장하기');
  expect(editor.current.clubName).toBe('미저장 이름');
});

it('링크 외 여러 항목을 부분 저장하면 재시도할 항목의 이름을 표시한다', async () => {
  const { editor, client } = openEditor(useClubInfoDraft);
  const server = concurrentSave({});
  const fields = { name: '새 이름', category: '학술' };
  act(() => editor.current.edit({ introduction: '미저장 소개' }));
  await save(client, () => editor.current.submit('저장 실패', fields));
  expect(editor.current.saveLabel).toBe('동아리명·분과만 저장');
  await save(client, () => editor.current.submit('저장 실패'));
  expect(server.writes[1].body).toEqual({
    expectedClubId: adminClubId,
    version: 13,
    changes: fields,
  });
  expect(editor.current.draft.introduction).toBe('미저장 소개');
});

it('충돌창에서 수상과 FAQ를 표시용으로 변환해도 재저장은 선택한 원문 배열만 보낸다', async () => {
  const { editor, client } = openEditor(useClubInfoDraft);
  const awards = [
    {
      year: 2026,
      semesterTerm: 'SECOND' as const,
      achievements: [' 대상 ', '금상'],
    },
  ];
  const faqs = [{ question: '질문', answer: '  답변\n🙂' }];
  const latestFaqs = [{ question: '서버 질문', answer: '서버 답변' }];
  const server = concurrentSave({
    awards: [{ year: 2025, semesterTerm: 'FIRST', achievements: ['장려상'] }],
    faqs: latestFaqs,
  });
  act(() => editor.current.edit({ awards, faqs }));
  const submit = () => editor.current.submit('저장 실패');
  await save(client, submit);
  expect(editor.current.conflict).toMatchObject({
    label: '수상 내역',
    latest: '2025년 1학기  장려상',
    mine: '2026년 2학기   대상 , 금상',
  });
  act(() => editor.current.conflict?.choose('mine'));
  expect(editor.current.conflict).toMatchObject({
    label: 'FAQ',
    latest: '질문  서버 질문\n답변  서버 답변',
    mine: '질문  질문\n답변    답변\n🙂',
  });
  act(() => editor.current.conflict?.choose('latest'));
  expect(server.writes).toHaveLength(1);
  await save(client, submit);
  expect(server.writes[1].body).toEqual({
    expectedClubId: adminClubId,
    version: 13,
    changes: { description: { awards } },
  });
  expect(server.read().description.faqs).toEqual(latestFaqs);
});

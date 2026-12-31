import type { PropsWithChildren } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { secureFetch } from '@/apis/auth/secureFetch';
import { queryKeys } from '@/constants/queryKeys';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import {
  recruitmentJsonResponse as json,
  recruitmentClubMock,
  toRecruitmentDetailMock,
} from '@/mocks/recruitment';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import { asClubId } from '@/types/branded';
import type { ClubDetail } from '@/types/club';
import useClubInfoDraft from '../hooks/useClubInfoDraft';
import useClubIntroEdit from './ClubIntroEditTab/hooks/useClubIntroEdit';
import { useRecruitmentDraft } from './RecruitEditTab/hooks/useRecruitmentDraft';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());

const A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const tokenKey = STORAGE_KEYS.ACCESS_TOKEN;
const original = {
  ...recruitmentClubMock,
  id: asClubId(A),
  introduction: 'A 원문',
  tags: ['사진'],
  description: { introDescription: '기존 소개' },
};
const detailA = toRecruitmentDetailMock(original) as ClubDetail;

beforeEach(() => {
  fetchMock.resetMocks();
  localStorage.setItem(tokenKey, 'token-a');
  useAdminClubStore.setState({ clubId: A });
  jest.spyOn(window, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  useAdminClubStore.setState({ clubId: null });
  localStorage.clear();
});

function switchTab(token: string | null) {
  const oldValue = localStorage.getItem(tokenKey);
  if (token === null) localStorage.removeItem(tokenKey);
  else localStorage.setItem(tokenKey, token);
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: tokenKey,
      oldValue,
      newValue: token,
      storageArea: localStorage,
    }),
  );
}

// 구버전 호환 서버는 ID가 없으면 토큰의 동아리에 저장한다.
// 응답 ID를 뒤늦게 검사해도 서버에 기록된 변경은 되돌릴 수 없다.
function serve({
  versionB = 12,
  refreshTo,
  mismatch = false,
  beforeReply,
}: {
  versionB?: number;
  refreshTo?: string;
  mismatch?: boolean;
  beforeReply?: () => void;
} = {}) {
  const clubs = {
    [A]: original,
    [B]: { ...original, id: B, introduction: 'B 원문', version: versionB },
  };
  const patches: { path: string; token: string; body: unknown }[] = [];
  const reads: string[] = [];
  const verified: string[] = [];
  fetchMock.mockResponse(async (request) => {
    const path = new URL(request.url).pathname;
    const token = request.headers.get('Authorization') ?? '';
    const owner = token === 'Bearer token-b' ? B : A;
    if (path === '/auth/user/refresh')
      return refreshTo
        ? json({ data: { accessToken: refreshTo } })
        : json({}, 401);
    if (path === '/auth/user/find/club') {
      if (token === 'Bearer null') return json({}, 401);
      verified.push(token);
      return json({ data: { clubId: owner } });
    }
    if (request.method === 'GET') {
      reads.push(path);
      return json({ data: { club: detailA } });
    }
    if (
      request.method !== 'PATCH' ||
      !['/api/club/info', '/api/club/description'].includes(path)
    )
      return json({}, 405);
    const body = await request.json();
    patches.push({ path, token, body });
    if (token === 'Bearer null') return json({}, 401);
    if (refreshTo && token === 'Bearer token-a') return json({}, 401);
    if (
      mismatch ||
      (body.expectedClubId !== undefined && body.expectedClubId !== owner)
    )
      return json({ statuscode: '600-23' }, 409);
    const club = clubs[owner];
    if (body.version !== club.version)
      return json({ statusCode: '100-1' }, 409);
    const saved = { ...club, ...body.changes, version: club.version + 1 };
    clubs[owner] = saved;
    beforeReply?.();
    return json({ data: { club: saved } });
  });
  return { clubs, patches, reads, verified };
}

function editor<T>(hook: () => T, club = detailA) {
  const client = new QueryClient();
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
  const { result } = renderHook(hook, { wrapper });
  async function save(submit: () => void) {
    act(submit);
    await waitFor(() => expect(client.isMutating()).toBe(0));
  }
  return { result, save, client };
}

function editInfo() {
  const { result, save, client } = editor(useClubInfoDraft);
  const saved = jest.fn();
  act(() => result.current.edit({ introduction: 'A 초안' }));
  return {
    result,
    client,
    saved,
    submit: () =>
      save(() => result.current.submit('저장 실패', undefined, saved)),
  };
}

function editRecruitment() {
  const notify = jest.fn();
  const saved = jest.fn();
  const { result, save, client } = editor(() =>
    useRecruitmentDraft(detailA, notify),
  );
  act(() => result.current.edit({ target: 'A 모집 대상' }));
  return {
    saved,
    client,
    notify,
    result,
    submit: () => save(() => result.current.submit(saved)),
  };
}

describe('#2715 관리자 저장 대상', () => {
  it('모바일 태그 단독 저장은 편집 대상과 태그만 전송한다', async () => {
    const api = serve();
    const { result, save } = editor(useClubInfoDraft);
    act(() => result.current.edit({ introduction: '미저장' }));
    await save(() => result.current.submit('실패', { tags: ['영상'] }));
    expect(api.patches.map((p) => p.body)).toEqual([
      {
        expectedClubId: A,
        version: 12,
        changes: { tags: ['영상'] },
      },
    ]);
  });

  it('소개 저장 시 조회한 동아리 ID를 changes 밖에 넣는다', async () => {
    const api = serve();
    const { result, save } = editor(useClubIntroEdit);
    act(() => result.current.setIntroDescription('수정한 소개'));
    await save(() => result.current.handleUpdateClub());
    expect(api.patches.map((p) => p.body)).toEqual([
      {
        expectedClubId: A,
        version: 12,
        changes: { description: { introDescription: '수정한 소개' } },
      },
    ]);
  });

  it('모집 대상 저장은 조회한 ID를 포함하고 외부 지원 URL을 생략한다', async () => {
    const api = serve();
    await editRecruitment().submit();
    expect(api.patches.map((p) => p.body)).toEqual([
      {
        expectedClubId: A,
        version: 12,
        changes: { recruitmentTarget: 'A 모집 대상' },
      },
    ]);
  });

  it('다른 탭에서 같은 버전의 B로 로그인해도 B에 A 초안을 기록하지 않는다', async () => {
    const api = serve();
    const form = editInfo();
    act(() => switchTab('token-b'));
    await form.submit();
    expect(api.clubs[B]).toMatchObject({ introduction: 'B 원문', version: 12 });
    expect(api.patches).toHaveLength(0);
    expect(form.saved).not.toHaveBeenCalled();
  });

  it('같은 탭에서 버전이 다른 B로 전환하면 일반 충돌로 오인해 A를 재조회하지 않는다', async () => {
    const api = serve({ versionB: 13 });
    const form = editRecruitment();
    act(() => {
      localStorage.setItem(tokenKey, 'token-b');
      useAdminClubStore.setState({ clubId: B });
    });
    await form.submit();
    expect(api.reads).toEqual([]);
    expect(api.patches).toHaveLength(0);
    expect(form.result.current.dialog).toBeNull();
  });

  it('다른 탭에서 로그아웃하면 이전 초안의 PATCH를 보내지 않는다', async () => {
    const api = serve();
    const form = editInfo();
    act(() => switchTab(null));
    await form.submit();
    expect(api.patches).toHaveLength(0);
  });

  it.each([
    ['기본정보', editInfo],
    ['모집정보', editRecruitment],
  ] as const)(
    '%s 저장 중 401 갱신 결과가 B이면 B 토큰으로 재전송하지 않는다',
    async (_, edit) => {
      const api = serve({ refreshTo: 'token-b' });
      const form = edit();
      await form.submit();
      expect(api.patches.map((p) => p.token)).toEqual(['Bearer token-a']);
      expect(api.clubs[B].version).toBe(12);
      expect(form.saved).not.toHaveBeenCalled();
    },
  );

  it('401 갱신 결과가 A이면 소유 동아리를 확인하고 원래 요청을 한 번만 재전송한다', async () => {
    const api = serve({ refreshTo: 'renewed-a' });
    const form = editInfo();
    await form.submit();
    expect(api.verified).toContain('Bearer renewed-a');
    expect(api.patches.map((p) => p.token)).toEqual([
      'Bearer token-a',
      'Bearer renewed-a',
    ]);
    expect(api.patches[1].body).toEqual(api.patches[0].body);
    expect(api.clubs[A]).toMatchObject({ introduction: 'A 초안', version: 13 });
    expect(form.saved).toHaveBeenCalledTimes(1);
  });

  it('600-23은 계정 변경을 안내하고 선택창이나 재조회 없이 재저장을 차단한다', async () => {
    const api = serve({ mismatch: true });
    const form = editRecruitment();
    await form.submit();
    expect(form.result.current.dialog).toBeNull();
    expect(api.reads).toEqual([]);
    expect(form.notify).toHaveBeenCalledWith(
      expect.stringMatching(/계정|로그인/),
    );
    expect(form.result.current.canSave).toBe(false);
    await form.submit();
    expect(api.patches).toHaveLength(1);
  });

  it('A의 저장 응답이 계정 전환 뒤 도착하면 성공 콜백과 캐시 반영을 차단한다', async () => {
    const api = serve({ beforeReply: () => switchTab('token-b') });
    const form = editInfo();
    await form.submit();
    expect(api.clubs[A].version).toBe(13);
    expect(form.saved).not.toHaveBeenCalled();
    expect(
      form.client.getQueryData<ClubDetail>(queryKeys.club.detail(A))?.version,
    ).not.toBe(13);
  });

  it('비정상 조회 ID는 현재 계정 ID로 대체하거나 생략하지 않고 저장을 막는다', async () => {
    const api = serve();
    const { result, save } = editor(useClubInfoDraft, {
      ...detailA,
      id: asClubId('invalid'),
    });
    act(() => result.current.edit({ introduction: '수정' }));
    await save(() => result.current.submit('실패'));
    expect(api.patches).toHaveLength(0);
  });

  it('기본정보의 600-23은 계정 확인 전까지 같은 초안의 재저장을 차단한다', async () => {
    const api = serve({ mismatch: true });
    const form = editInfo();
    await form.submit();
    expect(form.result.current.conflict).toBeNull();
    expect(api.reads).toEqual([]);
    await form.submit();
    expect(api.patches).toHaveLength(1);
    expect(window.alert).toHaveBeenCalledWith(
      expect.stringMatching(/계정|로그인/),
    );
  });

  it('100-1 재조회 중 계정이 바뀌면 이전 동아리의 충돌 선택창을 열지 않는다', async () => {
    const form = editInfo();
    const reads: string[] = [];
    fetchMock.mockResponse(async (request) => {
      if (request.url.endsWith('/auth/user/find/club'))
        return json({ data: { clubId: A } });
      if (request.method === 'PATCH') return json({ statusCode: '100-1' }, 409);
      reads.push(request.url);
      switchTab('token-b');
      return json({
        data: {
          club: { ...detailA, introduction: '다른 관리자 수정', version: 13 },
        },
      });
    });
    await form.submit();
    expect(reads).toEqual(['https://test.invalid/api/club/' + A]);
    expect(form.result.current.conflict).toBeNull();
    expect(
      form.client.getQueryData<ClubDetail>(queryKeys.club.detail(A))?.version,
    ).not.toBe(13);
  });
});

it('#2715 갱신된 토큰 소유자 조회가 503이면 초안을 보존하고 직접 재시도할 수 있다', async () => {
  const form = editInfo();
  const calls: string[] = [];
  fetchMock.mockResponse(async (request) => {
    const path = new URL(request.url).pathname;
    calls.push(path);
    if (path === '/auth/user/refresh')
      return json({ data: { accessToken: 'new-token' } });
    if (path === '/auth/user/find/club')
      return request.headers.get('Authorization') === 'Bearer new-token'
        ? json({}, 503)
        : json({ data: { clubId: A } });
    return json({}, 401);
  });
  await form.submit();
  expect(calls.filter((path) => path === '/api/club/info')).toHaveLength(1);
  expect(localStorage.getItem(tokenKey)).toBe('token-a');
  expect(form.result.current.draft.introduction).toBe('A 초안');
  const api = serve({ refreshTo: 'recovered' });
  await form.submit();
  expect(api.patches.map((p) => p.token)).toEqual([
    'Bearer token-a',
    'Bearer recovered',
  ]);
  expect(form.saved).toHaveBeenCalledTimes(1);
});

it('#2715 갱신 결과가 B이면 토큰을 교체하지 않고 모집 초안을 잠근다', async () => {
  const api = serve({ refreshTo: 'token-b' });
  const form = editRecruitment();
  await form.submit();
  expect(api.patches).toHaveLength(1);
  expect(localStorage.getItem(tokenKey)).toBe('token-a');
  expect(form.result.current.draft.target).toBe('A 모집 대상');
  expect(form.result.current.canSave).toBe(false);
});

it('#2715 계정을 다시 확인해도 모바일 태그만 재시도하고 다른 초안을 남긴다', async () => {
  serve({ mismatch: true });
  const { result, save } = editor(useClubInfoDraft);
  act(() => result.current.edit({ introduction: '보류' }));
  await save(() => result.current.submit('실패', { tags: ['새 태그'] }));
  expect(result.current.isLocked).toBe(true);
  const api = serve();
  await act(async () => {
    expect(await result.current.resume()).toBe(true);
  });
  expect(result.current.isLocked).toBe(false);
  await save(() => result.current.submit('실패'));
  expect(api.patches.map((p) => p.body)).toEqual([
    { expectedClubId: A, version: 12, changes: { tags: ['새 태그'] } },
  ]);
  expect(result.current.draft.introduction).toBe('보류');
});

it('#2715 일반 요청의 갱신이 편집 중인 계정과 다르면 늦은 소유자 확인으로 재전송할 수 없다', async () => {
  localStorage.setItem(tokenKey, 'unverified-a');
  const form = editInfo();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const writes: string[] = [];
  let checking = false;
  fetchMock.mockResponse(async (request) => {
    const token = request.headers.get('Authorization');
    const path = new URL(request.url).pathname;
    if (path === '/auth/user/find/club') {
      if (token === 'Bearer token-b') return json({ data: { clubId: B } });
      checking = true;
      await pending;
      return json({ data: { clubId: A } });
    }
    if (path === '/auth/user/refresh')
      return json({ data: { accessToken: 'token-b' } });
    if (request.method === 'PATCH') writes.push(String(token));
    return token === 'Bearer token-b' ? json({}) : json({}, 401);
  });
  const saving = form.submit();
  await waitFor(() => expect(checking).toBe(true));
  await secureFetch('https://test.invalid/api/other').catch(() => undefined);
  finish();
  await saving;
  expect(writes).not.toContain('Bearer token-b');
  expect(localStorage.getItem(tokenKey)).toBe('unverified-a');
});

it.each([editInfo, editRecruitment])(
  '#2715 오프라인 저장을 복구 후 자동 실행할 요청으로 남기지 않는다 (%#)',
  async (edit) => {
    const api = serve();
    onlineManager.setOnline(false);
    try {
      const form = edit();
      const saving = form.submit();
      await act(async () => {
        await Promise.resolve();
      });
      const paused = form.client
        .getMutationCache()
        .getAll()
        .some((m) => m.state.isPaused);
      act(() => switchTab('token-b'));
      onlineManager.setOnline(true);
      await saving;
      expect(paused).toBe(false);
      expect(api.patches.some((p) => p.token === 'Bearer token-b')).toBe(false);
    } finally {
      onlineManager.setOnline(true);
    }
  },
);

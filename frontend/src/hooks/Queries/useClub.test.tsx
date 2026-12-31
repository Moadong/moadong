import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import {
  getClubDetail,
  updateClubDescription,
  updateClubDetail,
} from '@/apis/club';
import { ApiError } from '@/errors';
import { asClubId } from '@/types/branded';
import type {
  ClubDescription,
  ClubDetail,
  SavedRecruitment,
} from '@/types/club';
import {
  clubQueries,
  useUpdateClubDescription,
  useUpdateClubDetail,
} from './useClub';

jest.mock('@/apis/club', () => ({
  updateClubDescription: jest.fn(),
  updateClubDetail: jest.fn(),
  getClubDetail: jest.fn(),
}));

const mockTrackEvent = jest.fn();

jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => mockTrackEvent,
}));

const mockedUpdateClubDescription = jest.mocked(updateClubDescription);

const period = {
  recruitmentStart: '2026-12-01T00:00:00.000Z',
  recruitmentEnd: '2026-12-31T00:00:00.000Z',
};

const makeDescription = (id: string): ClubDescription => ({
  expectedClubId: asClubId(id),
  version: 12,
  changes: period,
});

const saved: SavedRecruitment = {
  id: asClubId('club-1'),
  version: 13,
  ...period,
  recruitmentStatus: 'OPEN',
  externalApplicationUrl: null,
  recruitmentTarget: '',
};

const savedEventCalls = () =>
  mockTrackEvent.mock.calls.filter(
    ([eventName]) => eventName === 'Recruitment Period Saved',
  );

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
};

const renderUpdateHook = () => {
  const { queryClient, wrapper } = createWrapper();
  return {
    queryClient,
    ...renderHook(() => useUpdateClubDescription(), { wrapper }),
  };
};

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise: promise.then(() => saved), resolve };
};

describe('useUpdateClubDescription 저장 성공 이벤트', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('저장에 성공하면 club_id와 saved_by: admin으로 한 번 보낸다', async () => {
    mockedUpdateClubDescription.mockResolvedValue(saved);
    const { result } = renderUpdateHook();

    result.current.mutate(makeDescription('club-1'));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(savedEventCalls()).toEqual([
      ['Recruitment Period Saved', { club_id: 'club-1', saved_by: 'admin' }],
    ]);
  });

  it('저장에 실패하면 보내지 않는다', async () => {
    mockedUpdateClubDescription.mockRejectedValue(new Error('500'));
    const { result } = renderUpdateHook();

    result.current.mutate(makeDescription('club-1'));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(savedEventCalls()).toEqual([]);
  });

  it('응답 전에 다시 저장해도 성공한 요청마다 보낸다', async () => {
    const first = deferred();
    const second = deferred();
    mockedUpdateClubDescription
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { result } = renderUpdateHook();

    result.current.mutate(makeDescription('club-1'));
    result.current.mutate(makeDescription('club-1'));
    first.resolve();
    second.resolve();

    await waitFor(() => expect(savedEventCalls()).toHaveLength(2));
  });

  it('응답 전에 화면을 떠나도 저장이 성공하면 보낸다', async () => {
    const pending = deferred();
    mockedUpdateClubDescription.mockReturnValueOnce(pending.promise);
    const { result, unmount, queryClient } = renderUpdateHook();

    result.current.mutate(makeDescription('club-1'));
    unmount();
    pending.resolve();

    await waitFor(() =>
      expect(queryClient.getMutationCache().getAll()[0].state.status).toBe(
        'success',
      ),
    );
    expect(savedEventCalls()).toEqual([
      ['Recruitment Period Saved', { club_id: 'club-1', saved_by: 'admin' }],
    ]);
  });
});

describe('동아리 상세 캐시 버전', () => {
  const idKey = clubQueries.detail('club-1').queryKey;
  const nameKey = clubQueries.detail('@club').queryKey;
  const info = {
    id: saved.id,
    name: '테스트 동아리',
    category: '학술',
    division: '중앙',
    tags: ['태그'],
    introduction: '기존 소개',
    presidentName: '',
    presidentPhoneNumber: '',
    socialLinks: { instagram: '', youtube: '', x: '' },
    description: {
      introDescription: '가'.repeat(501),
      activityDescription: '',
      awards: [],
      idealCandidate: { tags: [], content: '' },
      benefits: '',
      faqs: [],
    },
  };
  const original: ClubDetail = {
    ...info,
    logo: '',
    state: 'AVAILABLE',
    feeds: [],
    recruitmentStatus: 'OPEN',
    recruitmentForm: '',
    recruitmentStart: '2026.12.01 09:00',
    recruitmentEnd: '2026.12.15 09:00',
    recruitmentTarget: '기존 대상',
  };

  it.each([11, undefined, 14])(
    '모집 PATCH는 버전이 일치하는 이름 캐시만 갱신하고 ID 캐시(%s)는 재조회한다',
    async (version) => {
      const { queryClient, result } = renderUpdateHook();
      const other = { ...original, version };
      queryClient.setQueryData(idKey, other);
      queryClient.setQueryData(nameKey, {
        ...original,
        version: 12,
        introduction: '최신 소개',
      });
      mockedUpdateClubDescription.mockResolvedValueOnce(saved);
      await result.current.mutateAsync(makeDescription('club-1'));
      expect(queryClient.getQueryData(idKey)).toEqual(other);
      expect(queryClient.getQueryState(idKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryData(nameKey)).toMatchObject({
        version: 13,
        introduction: '최신 소개',
        description: original.description,
        recruitmentTarget: '',
      });
    },
  );

  it.each([11, 12, 14])(
    '소개 PATCH는 같은 기준 버전에서만 모집 원문을 이어받는다 (캐시 %i)',
    async (version) => {
      const { queryClient, wrapper } = createWrapper();
      const { result } = renderHook(() => useUpdateClubDetail(), {
        wrapper,
      });
      const other = { ...original, version };
      queryClient.setQueryData(idKey, other);
      const updated = { ...info, version: 13, introduction: '수정' };
      jest.mocked(updateClubDetail).mockResolvedValueOnce(updated);
      await result.current.mutateAsync({
        expectedClubId: saved.id,
        version: 12,
        changes: { introduction: '수정' },
      });
      expect(queryClient.getQueryData(idKey)).toEqual(
        version === 12 ? { ...other, ...updated } : other,
      );
      expect(queryClient.getQueryState(idKey)?.isInvalidated).toBe(true);
    },
  );

  it('충돌 후 상세 재조회는 오래된 캐시를 교체하고 더 새 버전은 유지한다', async () => {
    const { queryClient, result } = renderUpdateHook();
    const latest: ClubDetail = {
      ...original,
      version: 13,
      recruitmentEnd: '2026.12.31 09:00',
      introduction: '최신 소개',
      recruitmentTarget: '새 대상',
    };
    const newer = { ...original, version: 14 };
    queryClient.setQueryData(idKey, { ...original, version: 11 });
    queryClient.setQueryData(nameKey, newer);
    mockedUpdateClubDescription.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', '100-1'),
    );
    jest.mocked(getClubDetail).mockResolvedValueOnce(latest);
    await result.current.mutateAsync(makeDescription('club-1'));
    expect(queryClient.getQueryData(idKey)).toEqual(latest);
    expect(queryClient.getQueryData(nameKey)).toEqual(newer);
  });
});

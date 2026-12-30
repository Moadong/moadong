import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { updateClubDescription } from '@/apis/club';
import { asClubId } from '@/types/branded';
import { ClubDescription } from '@/types/club';
import { useUpdateClubDescription } from './useClub';

jest.mock('@/apis/club', () => ({
  updateClubDescription: jest.fn(),
}));

const mockTrackEvent = jest.fn();

jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => mockTrackEvent,
}));

const mockedUpdateClubDescription = updateClubDescription as jest.Mock;

const makeDescription = (id: string): ClubDescription => ({
  id: asClubId(id),
  version: 12,
  changes: {
    recruitmentStart: '2026-12-01T00:00:00.000Z',
    recruitmentEnd: '2026-12-31T00:00:00.000Z',
  },
});

const saved = {
  id: asClubId('club-1'),
  version: 13,
  ...makeDescription('club-1').changes,
  recruitmentStatus: 'OPEN',
  externalApplicationUrl: null,
  recruitmentTarget: '',
};

const savedEventCalls = () =>
  mockTrackEvent.mock.calls.filter(
    ([eventName]) => eventName === 'Recruitment Period Saved',
  );

const renderUpdateHook = () => {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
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

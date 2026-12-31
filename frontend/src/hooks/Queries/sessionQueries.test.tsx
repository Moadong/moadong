import { captureException } from '@sentry/react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { getApplication } from '@/apis/application';
import { getClubIdByToken } from '@/apis/auth';
import {
  AuthCheckUnavailable,
  retryRotation,
  startSession,
} from '@/apis/auth/adminSession';
import { queryKeys } from '@/constants/queryKeys';
import { queryClient } from '@/queryClient';
import { useGetApplication } from './useApplication';
import { useVerifiedAdminClubId } from './useVerifiedAdminClubId';

jest.mock('@/apis/auth', () => ({ getClubIdByToken: jest.fn() }));
jest.mock('@/apis/application', () => ({ getApplication: jest.fn() }));
jest.mock('@sentry/react', () => ({ captureException: jest.fn() }));
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
afterEach(() => {
  queryClient.clear();
  jest.resetAllMocks();
});

it('공개 지원서 로딩 중 관리자 세션이 바뀌어도 응답과 캐시를 유지한다', async () => {
  startSession('A');
  let release!: () => void;
  jest.mocked(getApplication).mockImplementation(async () => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    return { title: '공개' } as Awaited<ReturnType<typeof getApplication>>;
  });
  const { result } = renderHook(
    () => useGetApplication('club', 'form', 'public'),
    { wrapper },
  );
  act(() => {
    startSession('B');
    release();
  });
  await waitFor(() => expect(result.current.data?.title).toBe('공개'));
  act(() => startSession(null));
  const second = renderHook(() => useGetApplication('club', 'form', 'public'), {
    wrapper,
  });
  expect(second.result.current.data?.title).toBe('공개');
  expect(getApplication).toHaveBeenCalledTimes(1);
});
it('공개 상세에서 계정 변경 즉시 이전 관리 권한을 숨기고 새 소유자를 확인한다', async () => {
  startSession('A');
  let finish!: (id: string) => void;
  jest
    .mocked(getClubIdByToken)
    .mockResolvedValueOnce('club-A')
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  const { result } = renderHook(() => useVerifiedAdminClubId('club-A'), {
    wrapper,
  });
  await waitFor(() => expect(result.current.data).toBe('club-A'));
  act(() => startSession('B'));
  expect(result.current.isSuccess).toBe(false);
  finish('club-B');
  await waitFor(() => expect(result.current.data).toBe('club-B'));
  act(() => startSession(null));
  expect(result.current.isSuccess).toBe(false);
  expect(getClubIdByToken).toHaveBeenCalledTimes(2);
});

it('관리자가 양식을 수정하면 공개 지원서도 다시 조회 대상으로 표시한다', async () => {
  const key = queryKeys.publicApplication.detail('club', 'form');
  queryClient.setQueryData(key, { title: 'before' });
  await queryClient.invalidateQueries({ queryKey: queryKeys.application.all });
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
});

it('다른 탭 검증 실패 안내 중 조회를 반복하거나 Sentry에 중복 보고하지 않는다', async () => {
  const original = global.fetch;
  const token = (n: number) =>
    'mock.' + btoa(JSON.stringify({ sub: 'A', n })) + '.mock';
  startSession(token(1), 'a'.repeat(24));
  try {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response(null, { status: 503 }));
    localStorage.setItem('adminTokenRotation', 'round2');
    localStorage.setItem('accessToken', token(2));
    await retryRotation();
    const queryFn = jest.fn().mockRejectedValue(new AuthCheckUnavailable());
    await expect(
      queryClient.fetchQuery({
        queryKey: ['auth', 'pending'],
        queryFn,
        retry: queryClient.getDefaultOptions().queries?.retry,
        retryDelay: 0,
      }),
    ).rejects.toBeInstanceOf(AuthCheckUnavailable);
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(captureException).not.toHaveBeenCalled();
    await expect(
      queryClient.fetchQuery({
        queryKey: ['public'],
        queryFn: async () => {
          throw new Error('network');
        },
      }),
    ).rejects.toThrow('network');
    expect(captureException).toHaveBeenCalledTimes(1);
  } finally {
    global.fetch = original;
    startSession(null);
  }
});

it('재확인 성공 후 인증 오류로 중단된 활성 관리자 조회만 복구한다', async () => {
  const original = global.fetch;
  const token = (n: number) =>
    'mock.' + btoa(JSON.stringify({ sub: 'A', n })) + '.mock';
  const clubId = 'a'.repeat(24);
  startSession(token(1), clubId);
  try {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { clubId } })),
      );
    localStorage.setItem('adminTokenRotation', 'next');
    localStorage.setItem('accessToken', token(2));
    await retryRotation();
    const calendar = jest
      .fn()
      .mockRejectedValueOnce(new AuthCheckUnavailable())
      .mockResolvedValue(['event']);
    const student = jest.fn().mockRejectedValue(new AuthCheckUnavailable());
    const { result } = renderHook(
      () => [
        useQuery({
          queryKey: queryKeys.customCalendarEvents.list(),
          queryFn: calendar,
        }),
        useQuery({
          queryKey: queryKeys.publicApplication.detail('club', 'form'),
          queryFn: student,
        }),
      ],
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.every((q) => q.isError)).toBe(true),
    );
    await act(async () => {
      await retryRotation();
    });
    await waitFor(() => expect(result.current[0].data).toEqual(['event']));
    expect(calendar).toHaveBeenCalledTimes(2);
    expect(student).toHaveBeenCalledTimes(1);
  } finally {
    global.fetch = original;
    startSession(null);
  }
});

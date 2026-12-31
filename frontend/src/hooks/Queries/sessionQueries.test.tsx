import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { getApplication } from '@/apis/application';
import { getClubIdByToken } from '@/apis/auth';
import { startSession } from '@/apis/auth/adminSession';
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

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { updateApplicantDetail } from '@/apis/application';
import {
  AdminSessionChanged,
  sessionRevision,
  startSession,
} from '@/apis/auth/adminSession';
import { deleteCustomCalendarEvent } from '@/apis/customCalendarEvents';
import { queryKeys } from '@/constants/queryKeys';
import { AdminSessionContext } from '@/hooks/useAdminSession';
import { useAdminMutation } from './useAdminMutation';
import { useUpdateApplicant } from './useApplicants';
import { useDeleteCustomCalendarEvent } from './useCustomCalendarEvents';

jest.mock('@/apis/application', () => ({ updateApplicantDetail: jest.fn() }));
jest.mock('@/apis/applicants', () => ({}));

jest.mock('@/apis/customCalendarEvents', () => ({
  deleteCustomCalendarEvent: jest.fn(),
}));
it('오프라인 대기 중 계정이 바뀌면 일정 삭제를 재개하지 않는다', async () => {
  const client = new QueryClient();
  startSession('A');
  onlineManager.setOnline(false);
  try {
    const { result } = renderHook(() => useDeleteCustomCalendarEvent(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    const pending = result.current.mutateAsync({ eventId: 'old' });
    await waitFor(() => expect(result.current.isPaused).toBe(true));
    startSession('B');
    onlineManager.setOnline(true);
    await expect(pending).rejects.toBeInstanceOf(AdminSessionChanged);
    expect(deleteCustomCalendarEvent).not.toHaveBeenCalled();
  } finally {
    onlineManager.setOnline(true);
    client.clear();
  }
});

it('이전 계정의 지원자 저장 실패로 제거된 캐시를 되살리지 않는다', async () => {
  const client = new QueryClient();
  startSession('A');
  const key = queryKeys.applicants.detail('form');
  client.setQueryData(key, { applicants: [] });
  jest.mocked(updateApplicantDetail).mockImplementationOnce(async () => {
    startSession('B');
    client.removeQueries({ queryKey: key });
    throw new Error('late');
  });
  const { result } = renderHook(() => useUpdateApplicant('form'), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await expect(result.current.mutateAsync([])).rejects.toThrow();
  expect(client.getQueryData(key)).toBeUndefined();
});

it('초안 복구가 대기 중인 작업에 새 인증 세션을 부여하지 않는다', async () => {
  const client = new QueryClient();
  const send = jest.fn().mockResolvedValue('ok');
  startSession('A');
  let revision = sessionRevision();
  onlineManager.setOnline(false);
  try {
    const { result, rerender } = renderHook(
      () => useAdminMutation({ mutationFn: async () => send() }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>
            <AdminSessionContext.Provider value={revision}>
              {children}
            </AdminSessionContext.Provider>
          </QueryClientProvider>
        ),
      },
    );
    const pending = result.current.mutateAsync();
    await waitFor(() => expect(result.current.isPaused).toBe(true));
    startSession('B');
    startSession('A2');
    revision = sessionRevision();
    rerender();
    onlineManager.setOnline(true);
    await expect(pending).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
    await expect(result.current.mutateAsync()).resolves.toBe('ok');
  } finally {
    onlineManager.setOnline(true);
    client.clear();
  }
});

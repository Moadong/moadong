import * as Sentry from '@sentry/react';
import { AdminSessionChanged, startSession } from '@/apis/auth/adminSession';
import { queryKeys } from '@/constants/queryKeys';
import { queryClient } from './queryClient';

jest.mock('@sentry/react', () => ({ captureException: jest.fn() }));
afterEach(() => queryClient.clear());

it('계정 변경을 일반 조회 실패로 재시도하거나 보고하지 않는다', async () => {
  const queryFn = jest
    .fn()
    .mockRejectedValueOnce(new AdminSessionChanged())
    .mockResolvedValue('B');
  await expect(
    queryClient.fetchQuery({
      queryKey: queryKeys.customCalendarEvents.list(),
      queryFn,
      retryDelay: 0,
    }),
  ).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(Sentry.captureException).not.toHaveBeenCalled();
});
it('계정 전환 시 관리자 조회와 캐시만 제거하고 지연 응답으로 복원하지 않는다', async () => {
  startSession('A');
  const privateKeys = [
    queryKeys.application.all,
    queryKeys.application.detail('club', 'form'),
    queryKeys.application.aiDraftQuota('club', 123),
    queryKeys.applicants.detail('form'),
    queryKeys.customCalendarEvents.list(),
    queryKeys.statistics.overview('1', '2'),
    queryKeys.auth.adminClubId('A'),
  ];
  for (const key of privateKeys) queryClient.setQueryData(key, 'A');
  queryClient.setQueryData(queryKeys.club.all, 'public');
  const key = queryKeys.googleCalendar.calendars();
  let release!: (s: string) => void;
  const pending = queryClient
    .fetchQuery({
      queryKey: key,
      queryFn: () =>
        new Promise<string>((resolve) => {
          release = resolve;
        }),
    })
    .catch(() => undefined);
  startSession('B');
  release('late');
  await pending;
  for (const k of [...privateKeys, key])
    expect(queryClient.getQueryData(k)).toBeUndefined();
  expect(queryClient.getQueryData(queryKeys.club.all)).toBe('public');
});

it('다른 탭의 학생 로그아웃은 프로필과 우체통 캐시만 지운다', () => {
  const student = [
    queryKeys.studentProfile.profile(),
    queryKeys.feedback.sent(),
  ];
  const kept = [queryKeys.club.all, queryKeys.auth.adminClubId('admin')];
  for (const key of [...student, ...kept])
    queryClient.setQueryData(key, 'data');
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: 'studentLoginAccessToken',
      oldValue: 'student',
    }),
  );
  for (const key of student)
    expect(queryClient.getQueryData(key)).toBeUndefined();
  for (const key of kept) expect(queryClient.getQueryData(key)).toBe('data');
});

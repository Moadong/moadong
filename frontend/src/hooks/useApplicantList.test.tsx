import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { getClubApplicants } from '@/apis/applicants';
import { createApplicantSSE } from '@/apis/clubSSE';
import { queryKeys } from '@/constants/queryKeys';
import { ApplicantsInfo, ApplicationStatus } from '@/types/applicants';
import { asApplicantId, asApplicationFormId, asClubId } from '@/types/branded';
import { useApplicantList } from './useApplicantList';

jest.mock('@/apis/applicants', () => ({ getClubApplicants: jest.fn() }));
jest.mock('@/apis/application', () => ({}));
jest.mock('@/apis/clubSSE', () => ({
  createApplicantSSE: jest.fn(() => null),
}));

const { ACCEPTED, DECLINED, INTERVIEW_SCHEDULED } = ApplicationStatus;
const info: ApplicantsInfo = {
  total: 1,
  accepted: 1,
  declined: 0,
  reviewRequired: 0,
  scheduledInterview: 0,
  applicants: [
    {
      id: asApplicantId('A3'),
      applicationFormId: asApplicationFormId('F1'),
      status: ACCEPTED,
      answers: [{ id: 1, value: '김가람' }],
      memo: '',
      createdAt: '2027-03-01',
    },
  ],
};
const empty = { ...info, total: 0, accepted: 0, applicants: [] };
const fetchList = jest.mocked(getClubApplicants);
const subscribe = jest.mocked(createApplicantSSE);
const key = queryKeys.applicants.detail;
let client: QueryClient;

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  fetchList.mockResolvedValue(info);
});

afterEach(() => client.clear());

const setup = (formId = 'F1') =>
  renderHook((id: string) => useApplicantList(id), {
    initialProps: formId,
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

it('폼이 없거나 조회가 끝나기 전에는 0명으로 확정하지 않는다', async () => {
  let release!: (data: ApplicantsInfo) => void;
  fetchList.mockReturnValueOnce(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  const { result, rerender } = setup('');
  expect(result.current).toMatchObject({ emptyReason: null });
  expect(subscribe).not.toHaveBeenCalled();
  expect(fetchList).not.toHaveBeenCalled();
  rerender('F1');
  expect(result.current).toMatchObject({ isLoading: true, emptyReason: null });
  release(info);
  await waitFor(() =>
    expect(result.current.filteredApplicants).toHaveLength(1),
  );
  expect(result.current).toMatchObject({
    emptyReason: null,
    applicantsData: info,
  });
});

it('최초 조회가 실패하면 빈 결과 안내를 만들지 않는다', async () => {
  fetchList.mockRejectedValueOnce(new Error('조회 실패'));
  const { result } = setup();
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current).toMatchObject({
    emptyReason: null,
    filteredApplicants: [],
  });
});

it('폼을 바꾼 첫 렌더에서 이전 폼의 요약이나 결과를 표시하지 않는다', () => {
  client.setQueryData(key('F1'), info);
  client.setQueryData(key('F2'), empty);
  const renders: Array<[string, number | undefined, number]> = [];
  const { rerender } = renderHook(
    (id: string) => {
      const list = useApplicantList(id);
      renders.push([
        id,
        list.applicantsData?.total,
        list.filteredApplicants.length,
      ]);
    },
    {
      initialProps: 'F1',
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  rerender('F2');
  rerender('F1');
  expect(renders).toEqual([
    ['F1', 1, 1],
    ['F2', 0, 0],
    ['F1', 1, 1],
  ]);
});

it('실제 0명은 검색어와 복수 필터보다 우선한다', () => {
  client.setQueryData(key('F2'), empty);
  const { result } = setup('F2');
  act(() => {
    result.current.setKeyword('김');
    result.current.setSelectedFilter([DECLINED, INTERVIEW_SCHEDULED]);
  });
  expect(result.current).toMatchObject({ emptyReason: 'noApplicants' });
});

it('검색어만 지우면 필터 결과로 전환하고 공백은 무시한다', () => {
  client.setQueryData(key('F1'), info);
  const { result } = setup();
  act(() => {
    result.current.setKeyword('없는이름');
    result.current.setSelectedFilter([DECLINED, INTERVIEW_SCHEDULED]);
  });
  expect(result.current).toMatchObject({ emptyReason: 'search' });
  act(() => result.current.setKeyword('  '));
  expect(result.current).toMatchObject({ emptyReason: 'filter' });
  act(() => result.current.setSelectedFilter(['ALL']));
  expect(result.current).toMatchObject({
    emptyReason: null,
    filteredApplicants: info.applicants,
  });
});

it('재조회 중에는 마지막 응답을 유지하고 새 응답에서만 빈 상태로 바뀐다', async () => {
  client.setQueryData(key('F1'), info);
  let release!: (data: ApplicantsInfo) => void;
  fetchList.mockReturnValueOnce(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  const { result } = setup();
  const pending = client.invalidateQueries({ queryKey: key('F1') });
  expect(result.current).toMatchObject({
    emptyReason: null,
    filteredApplicants: info.applicants,
  });
  await act(async () => {
    release(empty);
    await pending;
  });
  await waitFor(() =>
    expect(result.current).toMatchObject({
      emptyReason: 'noApplicants',
      filteredApplicants: [],
    }),
  );
});

it('현재 폼의 SSE 변경만 요약과 필터에 동시에 반영하고 추가 요청은 보내지 않는다', async () => {
  client.setQueryData(key('F1'), info);
  const { result } = setup();
  act(() => result.current.setSelectedFilter([DECLINED]));
  const { onStatusChange } = subscribe.mock.calls[0][1];
  const event = {
    applicantId: asApplicantId('A3'),
    status: DECLINED,
    memo: '',
    timestamp: '2027-03-08',
    clubId: asClubId('C1'),
  };
  act(() =>
    onStatusChange({ ...event, applicationFormId: asApplicationFormId('F2') }),
  );
  expect(result.current.filteredApplicants).toHaveLength(0);
  act(() =>
    onStatusChange({ ...event, applicationFormId: asApplicationFormId('F1') }),
  );
  await waitFor(() =>
    expect(result.current.filteredApplicants).toHaveLength(1),
  );
  expect(result.current).toMatchObject({
    emptyReason: null,
    applicantsData: { accepted: 0, declined: 1 },
  });
  expect(fetchList).not.toHaveBeenCalled();
  expect(subscribe).toHaveBeenCalledTimes(1);
});

it('폼 전환으로 닫힌 구독의 늦은 이벤트는 이전 캐시도 바꾸지 않는다', () => {
  client.setQueryData(key('F1'), info);
  client.setQueryData(key('F2'), empty);
  const { rerender } = setup();
  const { onStatusChange } = subscribe.mock.calls[0][1];
  rerender('F2');
  act(() =>
    onStatusChange({
      applicantId: asApplicantId('A3'),
      applicationFormId: asApplicationFormId('F1'),
      clubId: asClubId('C1'),
      timestamp: '2027-03-08',
      status: DECLINED,
      memo: '',
    }),
  );
  expect(client.getQueryData(key('F1'))).toEqual(info);
  expect(client.getQueryData(key('F2'))).toEqual(empty);
});

const emitDeclined = (memo: string) =>
  act(() =>
    subscribe.mock.calls[0][1].onStatusChange({
      applicantId: asApplicantId('A3'),
      applicationFormId: asApplicationFormId('F1'),
      clubId: asClubId('C1'),
      timestamp: '2027-03-08',
      status: DECLINED,
      memo,
    }),
  );

it('재조회 중 마지막 SSE를 늦은 응답에 반영하고 다음 조회에는 남기지 않는다', async () => {
  client.setQueryData(key('F1'), info);
  let release!: (data: ApplicantsInfo) => void;
  fetchList.mockReturnValueOnce(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  const { result } = setup();
  act(() => result.current.setSelectedFilter([DECLINED]));
  const pending = client.invalidateQueries({ queryKey: key('F1') });
  emitDeclined('첫 메모');
  emitDeclined('새 메모');
  await act(async () => {
    release(info);
    await pending;
  });
  expect(client.getQueryData(key('F1'))).toMatchObject({
    accepted: 0,
    declined: 1,
    applicants: [{ status: DECLINED, memo: '새 메모' }],
  });
  await waitFor(() =>
    expect(result.current.filteredApplicants).toHaveLength(1),
  );
  await act(async () => {
    await client.invalidateQueries({ queryKey: key('F1') });
  });
  expect(client.getQueryData(key('F1'))).toEqual(info);
  expect(fetchList).toHaveBeenCalledTimes(2);
});

it('첫 조회 중 받은 SSE는 응답에 존재하는 지원자에게만 적용한다', async () => {
  let release!: (data: ApplicantsInfo) => void;
  fetchList.mockReturnValueOnce(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  const { result } = setup();
  emitDeclined('새 메모');
  expect(client.getQueryData(key('F1'))).toBeUndefined();
  release(info);
  await waitFor(() =>
    expect(result.current.applicantsData).toMatchObject({
      accepted: 0,
      declined: 1,
      applicants: [{ memo: '새 메모' }],
    }),
  );
  fetchList.mockResolvedValueOnce(empty);
  const pending = client.invalidateQueries({ queryKey: key('F1') });
  emitDeclined('다른 메모');
  await act(async () => {
    await pending;
  });
  expect(client.getQueryData(key('F1'))).toEqual(empty);
});

it('SSE만으로 재조회 실패를 해제하거나 빈 상태를 확정하지 않는다', async () => {
  client.setQueryData(key('F1'), info);
  const error = new Error('조회 실패');
  fetchList.mockRejectedValueOnce(error);
  const { result } = setup();
  act(() => result.current.setSelectedFilter([ACCEPTED]));
  await act(async () => {
    await client.invalidateQueries({ queryKey: key('F1') });
  });
  const dataUpdatedAt = client.getQueryState(key('F1'))?.dataUpdatedAt;
  emitDeclined('새 메모');
  expect(client.getQueryState(key('F1'))).toMatchObject({
    error,
    status: 'error',
    isInvalidated: true,
    dataUpdatedAt,
    data: { declined: 1 },
  });
  await waitFor(() =>
    expect(result.current.filteredApplicants).toHaveLength(0),
  );
  expect(result.current.emptyReason).toBeNull();
  await act(async () => {
    await client.invalidateQueries({ queryKey: key('F1') });
  });
  expect(client.getQueryState(key('F1'))?.status).toBe('success');
});

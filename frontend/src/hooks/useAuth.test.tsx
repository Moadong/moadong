import { renderHook, waitFor } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { getClubIdByToken } from '@/apis/auth';
import { secureFetch } from '@/apis/auth/secureFetch';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { NetworkError } from '@/errors';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import useAuth from './useAuth';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));
jest.mock('@/apis/auth', () => ({
  getClubIdByToken: jest.fn(),
}));

const mockGetClubIdByToken = getClubIdByToken as jest.Mock;

beforeEach(() => {
  useAdminClubStore.setState({ clubId: 'stored-club' });
});

describe('useAuth', () => {
  it('확인에 성공하면 clubId를 확인값으로 바꾼다', async () => {
    mockGetClubIdByToken.mockResolvedValueOnce('verified-club');
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isAuthenticated).toBe(true);
    expect(useAdminClubStore.getState().clubId).toBe('verified-club');
  });

  it('인증이 무효면 저장된 clubId를 지운다', async () => {
    mockGetClubIdByToken.mockRejectedValueOnce(
      new Error('REFRESH_FAILED: REFRESH_FAILED'),
    );
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isAuthenticated).toBe(false);
    expect(useAdminClubStore.getState().clubId).toBeNull();
  });

  it('네트워크 오류면 저장된 clubId를 남긴다', async () => {
    mockGetClubIdByToken.mockRejectedValueOnce(new NetworkError());
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isAuthenticated).toBe(false);
    expect(useAdminClubStore.getState().clubId).toBe('stored-club');
  });
});

it('#2715 갱신 도중 일반 요청에 앞서 시작한 계정 조회 결과가 새 세션을 인증하지 않는다', async () => {
  useAdminClubStore.setState({ clubId: null });
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'unbound');
  let reply!: (value: string) => void;
  mockGetClubIdByToken
    .mockReturnValueOnce(
      new Promise<string>((resolve) => {
        reply = resolve;
      }),
    )
    .mockResolvedValueOnce('new-club');
  const { result } = renderHook(() => useAuth());
  fetchMock.resetMocks();
  fetchMock.mockResponses(
    ['{}', { status: 401 }],
    [JSON.stringify({ data: { accessToken: 'another' } }), { status: 200 }],
    ['{}', { status: 200 }],
  );
  await secureFetch('https://test.invalid/api/anything');
  reply('previous-club');
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(useAdminClubStore.getState().clubId).toBe('new-club');
});

it('#2715 인증 확인 중 세션이 계속 바뀌면 한 번만 다시 확인하고 새 계정 상태를 보존한다', async () => {
  const change = async () => {
    localStorage.setItem(
      STORAGE_KEYS.ACCESS_TOKEN,
      'next-' + mockGetClubIdByToken.mock.calls.length,
    );
    throw new Error('인증 갱신');
  };
  mockGetClubIdByToken
    .mockClear()
    .mockImplementationOnce(change)
    .mockImplementationOnce(change)
    .mockRejectedValueOnce(new Error('재조회 반복'));
  const { result } = renderHook(() => useAuth());
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(mockGetClubIdByToken).toHaveBeenCalledTimes(2);
  expect(result.current.isAuthenticated).toBe(false);
  expect(useAdminClubStore.getState().clubId).toBe('stored-club');
});

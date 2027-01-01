import { act, renderHook, waitFor } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { startSession } from '@/apis/auth/adminSession';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { adminClubId } from '@/mocks/adminSession';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import useAuth from './useAuth';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));

beforeEach(() => {
  fetchMock.resetMocks();
  startSession('expired', adminClubId);
  useAdminClubStore.setState({ clubId: adminClubId });
  fetchMock.mockResponseOnce('{}', { status: 401 });
});

afterEach(() => {
  startSession(null);
  useAdminClubStore.setState({ clubId: null });
});

describe.each(['갱신', '소유자 확인'])('#2715 %s 중 일시적인 오류', (step) => {
  it.each(['연결 끊김', '시간 초과', '503', '잘못된 JSON', '필드 누락'])(
    '%s이면 기존 관리자 정보를 보존하되 인증하지 않는다',
    async (failure) => {
      if (step === '소유자 확인')
        fetchMock.mockResponseOnce(
          JSON.stringify({ data: { accessToken: 'candidate' } }),
        );
      switch (failure) {
        case '연결 끊김':
          fetchMock.mockRejectOnce(new TypeError('offline'));
          break;
        case '시간 초과':
          fetchMock.mockRejectOnce(new DOMException('timeout', 'AbortError'));
          break;
        case '503':
          fetchMock.mockResponseOnce('{}', { status: 503 });
          break;
        case '잘못된 JSON':
          fetchMock.mockResponseOnce('{');
          break;
        default:
          fetchMock.mockResponseOnce('{"data":{}}');
      }

      const { result } = renderHook(() => useAuth());
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.isAuthenticated).toBe(false);
      expect(useAdminClubStore.getState().clubId).toBe(adminClubId);
      expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('expired');
    },
  );
});

it.each([401, 403])(
  '#2715 갱신이 %i로 거절되면 기존 인증을 해제한다',
  async (status) => {
    jest.useFakeTimers();
    try {
      fetchMock.mockResponseOnce('{}', { status });
      const { result } = renderHook(() => useAuth());
      // Web Locks와 IndexedDB가 없는 환경에서 임대와 저장소 전파 대기 후 요청한다.
      await act(async () => jest.advanceTimersByTimeAsync(350));
      expect(fetchMock).toHaveBeenCalledTimes(2);
      if (status === 401) {
        expect(result.current.isLoading).toBe(true);
        expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('expired');
        await act(async () => jest.advanceTimersByTimeAsync(800));
      }
      expect(result.current.isLoading).toBe(false);
      expect(result.current.isAuthenticated).toBe(false);
      expect(useAdminClubStore.getState().clubId).toBeNull();
      expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  },
);

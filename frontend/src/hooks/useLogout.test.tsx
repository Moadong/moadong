import { MemoryRouter } from 'react-router-dom';
import { act, renderHook } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { startSession } from '@/apis/auth/adminSession';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { signInAdmin } from '@/mocks/adminSession';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import useLogout from './useLogout';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());

beforeEach(() => {
  signInAdmin();
  fetchMock.resetMocks();
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  jest.spyOn(window, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  startSession(null);
  useAdminClubStore.setState({ clubId: null });
});

it.each([200, 503])(
  '#2715 이전 계정 로그아웃 응답(%i)이 새 세션을 지우거나 실패를 안내하지 않는다',
  async (status) => {
    fetchMock.mockResponseOnce('{}', { status });
    const { result } = renderHook(useLogout, { wrapper: MemoryRouter });
    await act(async () => {
      const pending = result.current.handleLogout();
      startSession('next', 'next-club');
      useAdminClubStore.getState().setClubId('next-club');
      await pending;
    });
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('next');
    expect(useAdminClubStore.getState().clubId).toBe('next-club');
    expect(window.alert).not.toHaveBeenCalled();
  },
);

it('#2715 현재 계정의 로그아웃 실패는 알리고 인증을 유지한다', async () => {
  fetchMock.mockResponseOnce('{}', { status: 503 });
  const { result } = renderHook(useLogout, { wrapper: MemoryRouter });
  await result.current.handleLogout();
  expect(window.alert).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('test-admin');
});

it('#2715 현재 계정 로그아웃이 성공하면 토큰과 관리자 정보를 지운다', async () => {
  fetchMock.mockResponseOnce('{}', { status: 200 });
  const { result } = renderHook(useLogout, { wrapper: MemoryRouter });
  await act(async () => {
    await result.current.handleLogout();
  });
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
  expect(useAdminClubStore.getState().clubId).toBeNull();
  expect(window.alert).not.toHaveBeenCalled();
});

it('이전 화면에서 로그아웃을 눌러도 전환된 계정의 쿠키를 보내지 않는다', async () => {
  const { result } = renderHook(useLogout, { wrapper: MemoryRouter });
  startSession('next', 'next-club');
  await act(async () => {
    await result.current.handleLogout();
  });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('next');
});

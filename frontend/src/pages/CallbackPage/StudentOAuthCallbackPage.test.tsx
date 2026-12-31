import { MemoryRouter } from 'react-router-dom';
import { render, waitFor } from '@testing-library/react';
import { completeAppLogin, exchangeStudentOAuthCode } from '@/apis/studentAuth';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { returnToStudentApp } from '@/routes/studentAppLink';
import StudentOAuthCallbackPage from './StudentOAuthCallbackPage';

jest.mock('@/routes/studentAppLink', () => ({ returnToStudentApp: jest.fn() }));

jest.mock('@/apis/studentAuth', () => ({
  completeAppLogin: jest.fn().mockResolvedValue('ticket'),
  exchangeStudentOAuthCode: jest.fn().mockResolvedValue({ isNewUser: false }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  sessionStorage.setItem(STORAGE_KEYS.STUDENT_OAUTH_PROVIDER, 'google');
  sessionStorage.setItem(STORAGE_KEYS.STUDENT_OAUTH_STATE, 'saved');
});

function openCallback(query: string) {
  history.replaceState(null, '', '/login/callback?' + query);
  render(
    <MemoryRouter>
      <StudentOAuthCallbackPage />
    </MemoryRouter>,
  );
}

it('앱 콜백은 제공사 코드를 서버에만 전달하고 웹 세션을 만들지 않는다', async () => {
  sessionStorage.setItem('studentAppState', 'app');
  openCallback('state=saved&code=sample');
  await waitFor(() =>
    expect(completeAppLogin).toHaveBeenCalledWith('app', 'sample'),
  );
  expect(returnToStudentApp).toHaveBeenCalledWith('app', { ticket: 'ticket' });
  expect(exchangeStudentOAuthCode).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('studentAppState')).toBeNull();
});

it.each(['state=other&code=sample', 'state=saved&error=cancel'])(
  '거절된 요청을 정리한다 %s',
  (query) => {
    sessionStorage.setItem('studentAppState', 'app');
    openCallback(query);
    expect(completeAppLogin).not.toHaveBeenCalled();
    expect(exchangeStudentOAuthCode).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('studentAppState')).toBeNull();
  },
);

it('일반 웹 콜백은 기존 세션을 사용한다', async () => {
  openCallback('state=saved&code=sample');
  await waitFor(() =>
    expect(exchangeStudentOAuthCode).toHaveBeenCalledWith('google', 'sample'),
  );
});

it('사용자가 취소한 경우와 서버 교환 실패를 구분한다', async () => {
  sessionStorage.setItem(STORAGE_KEYS.STUDENT_APP_STATE, 'app');
  jest.mocked(completeAppLogin).mockRejectedValueOnce(new Error('offline'));
  openCallback('state=saved&code=sample');
  await waitFor(() =>
    expect(returnToStudentApp).toHaveBeenCalledWith('app', { error: 'failed' }),
  );
});

it('제공사 동의 거절은 취소로 알린다', () => {
  sessionStorage.setItem(STORAGE_KEYS.STUDENT_APP_STATE, 'app');
  openCallback('state=saved&error=access_denied');
  expect(returnToStudentApp).toHaveBeenCalledWith('app', {
    error: 'cancelled',
  });
});

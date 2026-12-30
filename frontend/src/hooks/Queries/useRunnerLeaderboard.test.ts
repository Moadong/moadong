import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { postRunnerScore } from '@/apis/runner';
import { ApiError, NetworkError } from '@/errors';
import { runnerDayStart } from '@/utils/runnerTime';
import {
  getRunnerScoreRejectionCode,
  usePostRunnerScore,
} from './useRunnerLeaderboard';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost',
}));

jest.mock('@/apis/runner', () => ({
  ...jest.requireActual('@/apis/runner'),
  postRunnerScore: jest.fn(),
}));

describe('usePostRunnerScore', () => {
  afterEach(() => localStorage.removeItem('sessionId'));
  it('응답 전에 언마운트돼도 저장 성공이면 onSaved가 점수와 함께 불린다', async () => {
    localStorage.setItem('sessionId', 'sid');
    let resolveSave: () => void = () => {};
    jest.mocked(postRunnerScore).mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSave = resolve;
      }),
    );
    const onSaved = jest.fn();
    const onCallSuccess = jest.fn();
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const { result, unmount } = renderHook(
      () => usePostRunnerScore({ onSaved }),
      { wrapper },
    );

    act(() => {
      result.current.mutate(
        {
          day: runnerDayStart(),
          request: {
            nickname: '러너',
            score: 700,
            sessionId: 'sid',
            runToken: 'tok',
          },
        },
        { onSuccess: onCallSuccess },
      );
    });
    unmount();
    await act(async () => resolveSave());

    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(
        expect.objectContaining({ score: 700, sessionId: 'sid' }),
      ),
    );
    expect(onCallSuccess).not.toHaveBeenCalled();
  });
});

describe('getRunnerScoreRejectionCode', () => {
  it.each(['990-3', '990-4'])('%s 거절이면 코드를 돌려준다', (code) => {
    const error = new ApiError(400, 'Bad Request', code);
    expect(getRunnerScoreRejectionCode(error)).toBe(code);
  });

  it('런 토큰 검증이 아닌 400(@Max 초과 등)은 거절로 보지 않는다', () => {
    const error = new ApiError(400, 'Bad Request', 'BAD_REQUEST');
    expect(getRunnerScoreRejectionCode(error)).toBeNull();
  });

  it('닉네임 중복(990-1)은 거절로 보지 않는다', () => {
    const error = new ApiError(409, 'Conflict', '990-1');
    expect(getRunnerScoreRejectionCode(error)).toBeNull();
  });

  it('네트워크 오류는 거절로 보지 않는다', () => {
    expect(getRunnerScoreRejectionCode(new NetworkError())).toBeNull();
  });
});

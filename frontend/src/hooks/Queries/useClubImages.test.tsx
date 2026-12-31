import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { AdminSessionChanged, startSession } from '@/apis/auth/adminSession';
import { feedApi, logoApi, uploadToStorage } from '@/apis/image';
import { ADMIN_EVENT } from '@/constants/eventName';
import { useUploadFeed, useUploadLogo } from './useClubImages';

const mockTrackEvent = jest.fn();
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => mockTrackEvent,
}));

jest.mock('@/apis/image', () => ({
  feedApi: { getUploadUrls: jest.fn(), updateFeeds: jest.fn() },
  logoApi: {
    getUploadUrl: jest.fn(),
    completeUpload: jest.fn(),
    delete: jest.fn(),
  },
  uploadToStorage: jest.fn(),
}));

const mockedGetUploadUrls = feedApi.getUploadUrls as jest.Mock;
const mockedUploadToStorage = uploadToStorage as jest.Mock;

const makeFile = (name: string) => new File([''], name, { type: 'image/jpeg' });

const success = (name: string) => ({
  presignedUrl: `https://r2.example/put/${name}`,
  finalUrl: `https://cdn.example/${name}`,
  requiredHeaders: { 'Content-Type': 'image/jpeg' },
  success: true,
  failureReason: null,
});

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

const uploadFiles = async (files: File[]) => {
  const { result } = renderHook(() => useUploadFeed(), { wrapper });
  const promise = result.current.mutateAsync({ clubId: 'club-1', files });
  await waitFor(() => expect(result.current.isPending).toBe(false));
  return promise;
};

describe('useUploadFeed', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUploadToStorage.mockResolvedValue(undefined);
  });

  it('presigned 응답이 요청보다 짧아도 터지지 않고 남은 파일을 실패로 처리한다', async () => {
    // 서버는 개수 제한에 걸리면 남은 슬롯만큼 + 에러 1개만 돌려준다
    mockedGetUploadUrls.mockResolvedValue([
      success('a.jpg'),
      {
        presignedUrl: null,
        finalUrl: null,
        success: false,
        failureReason: '파일 개수 초과',
      },
    ]);

    const files = [makeFile('a.jpg'), makeFile('b.jpg'), makeFile('c.jpg')];
    const data = await uploadFiles(files);

    expect(data.failedFiles).toEqual(['b.jpg', 'c.jpg']);
    expect(data.urlByFile.get(files[0])).toBe('https://cdn.example/a.jpg');
    expect(data.urlByFile.size).toBe(1);
  });

  it('finalUrl이 없는 응답은 업로드하지 않고 실패로 처리한다', async () => {
    mockedGetUploadUrls.mockResolvedValue([
      success('a.jpg'),
      {
        presignedUrl: 'https://r2.example/put/b.jpg',
        finalUrl: '',
        success: true,
        failureReason: null,
      },
    ]);

    const files = [makeFile('a.jpg'), makeFile('b.jpg')];
    const data = await uploadFiles(files);

    expect(data.failedFiles).toEqual(['b.jpg']);
    expect(mockedUploadToStorage).toHaveBeenCalledTimes(1);
    expect(mockedUploadToStorage).toHaveBeenCalledWith(
      'https://r2.example/put/a.jpg',
      files[0],
      { 'Content-Type': 'image/jpeg' },
    );
  });

  it('업로드 결과를 파일 참조 기준으로 매핑한다', async () => {
    mockedGetUploadUrls.mockResolvedValue([success('a.jpg'), success('b.jpg')]);
    mockedUploadToStorage.mockImplementation((_url: string, file: File) =>
      file.name === 'a.jpg'
        ? Promise.reject(new Error('실패'))
        : Promise.resolve(),
    );

    const files = [makeFile('a.jpg'), makeFile('b.jpg')];
    const data = await uploadFiles(files);

    expect(data.failedFiles).toEqual(['a.jpg']);
    expect(data.urlByFile.get(files[1])).toBe('https://cdn.example/b.jpg');
  });

  it('저장(updateFeeds)은 호출하지 않는다', async () => {
    mockedGetUploadUrls.mockResolvedValue([success('a.jpg')]);
    await uploadFiles([makeFile('a.jpg')]);
    expect(feedApi.updateFeeds).not.toHaveBeenCalled();
  });

  describe('업로드 시간 측정', () => {
    const files = [
      new File(['12345'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['123'], 'b.jpg', { type: 'image/jpeg' }),
    ];
    const uploadInfo = {
      club_id: 'club-1',
      image_count: 2,
      total_bytes: 8,
      is_retry: false,
    };

    // React도 performance.now를 부르므로 호출 순서가 아니라 업로드 도중에 시각을 옮긴다
    let now: number;
    const finishAfter = (ms: number) => {
      now += ms;
    };

    beforeEach(() => {
      now = 1000;
      jest.spyOn(performance, 'now').mockImplementation(() => now);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('시작과 종료를 한 번씩 보내고 종료에 걸린 시간과 실패 수를 담는다', async () => {
      mockedGetUploadUrls.mockImplementation(async () => {
        finishAfter(3260);
        return [success('a.jpg'), success('b.jpg')];
      });
      mockedUploadToStorage.mockImplementation((_url: string, file: File) =>
        file.name === 'a.jpg'
          ? Promise.reject(new Error('실패'))
          : Promise.resolve(),
      );

      await uploadFiles(files);

      expect(mockTrackEvent.mock.calls).toEqual([
        [ADMIN_EVENT.CLUB_PHOTO_UPLOAD_STARTED, uploadInfo],
        [
          ADMIN_EVENT.CLUB_PHOTO_UPLOAD_FINISHED,
          { ...uploadInfo, failed_count: 1, duration_seconds: 3.3 },
        ],
      ]);
    });

    it('URL 발급부터 실패해도 전부 실패한 것으로 종료를 보낸다', async () => {
      mockedGetUploadUrls.mockImplementation(async () => {
        finishAfter(3260);
        throw new Error('발급 실패');
      });

      const { result } = renderHook(() => useUploadFeed(), { wrapper });
      result.current.mutate({ clubId: 'club-1', files });
      await waitFor(() => expect(result.current.isError).toBe(true));

      expect(mockTrackEvent).toHaveBeenLastCalledWith(
        ADMIN_EVENT.CLUB_PHOTO_UPLOAD_FINISHED,
        { ...uploadInfo, failed_count: 2, duration_seconds: 3.3 },
      );
    });

    it('업로드 중 화면을 떠나도 종료를 보낸다', async () => {
      mockedGetUploadUrls.mockResolvedValue([
        success('a.jpg'),
        success('b.jpg'),
      ]);
      let finishUpload = () => {};
      mockedUploadToStorage.mockReturnValue(
        new Promise<void>((resolve) => {
          finishUpload = resolve;
        }),
      );

      const { result, unmount } = renderHook(() => useUploadFeed(), {
        wrapper,
      });
      result.current.mutate({ clubId: 'club-1', files, isRetry: true });
      await waitFor(() => expect(mockedUploadToStorage).toHaveBeenCalled());
      unmount();
      finishAfter(5000);
      finishUpload();

      await waitFor(() =>
        expect(mockTrackEvent).toHaveBeenLastCalledWith(
          ADMIN_EVENT.CLUB_PHOTO_UPLOAD_FINISHED,
          {
            ...uploadInfo,
            is_retry: true,
            failed_count: 0,
            duration_seconds: 5,
          },
        ),
      );
    });
  });
});

it('로고 파일 전송 중 계정이 바뀌면 완료 요청을 보내지 않는다', async () => {
  startSession('A');
  jest.mocked(logoApi.getUploadUrl).mockResolvedValueOnce(success('logo.jpg'));
  mockedUploadToStorage.mockImplementationOnce(async () => startSession('B'));
  const { result } = renderHook(() => useUploadLogo(), { wrapper });
  await expect(
    result.current.mutateAsync({
      clubId: 'club-1',
      file: makeFile('logo.jpg'),
    }),
  ).rejects.toBeInstanceOf(AdminSessionChanged);
  expect(logoApi.completeUpload).not.toHaveBeenCalled();
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { updateApplicantDetail } from '@/apis/application';
import { retryRotation, startSession } from '@/apis/auth/adminSession';
import { updateClubDetail } from '@/apis/club';
import { coverApi, feedApi, logoApi, uploadToStorage } from '@/apis/image';
import { getPromotionImageUploadUrls } from '@/apis/promotion';
import { asClubId } from '@/types/branded';
import { useAdminMutation } from './useAdminMutation';
import { useUpdateApplicant } from './useApplicants';
import { useUpdateClubDetail } from './useClub';
import { useUploadCover } from './useClubCover';
import { useUploadFeed, useUploadLogo } from './useClubImages';
import { useUploadPromotionImages } from './usePromotion';

jest.mock('@/constants/api', () => ({ default: 'https://qa.invalid' }));
jest.mock('@/apis/club', () => ({ updateClubDetail: jest.fn() }));
jest.mock('@/apis/application', () => ({ updateApplicantDetail: jest.fn() }));
jest.mock('@/apis/applicants', () => ({}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/apis/promotion', () => ({
  getPromotionImageUploadUrls: jest.fn(),
}));
jest.mock('@/apis/image', () => ({
  feedApi: { getUploadUrls: jest.fn() },
  coverApi: { getUploadUrl: jest.fn(), completeUpload: jest.fn() },
  logoApi: { getUploadUrl: jest.fn(), completeUpload: jest.fn() },
  uploadToStorage: jest.fn(),
}));
const clubId = asClubId('a'.repeat(24));
const token = (n: number) =>
  'mock.' + btoa(JSON.stringify({ sub: 'A', n })) + '.mock';
const original = global.fetch;
let client: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
beforeEach(() => {
  client = new QueryClient();
  startSession(token(1), clubId);
  global.fetch = jest.fn(async () => {
    await new Promise((r) => setTimeout(r, 10));
    return new Response(JSON.stringify({ data: { clubId } }));
  });
});
afterEach(() => {
  client.clear();
  global.fetch = original;
  startSession(null);
  jest.resetAllMocks();
});
function rotate() {
  localStorage.setItem('adminTokenRotation', 'next');
  localStorage.setItem('accessToken', token(2));
  void retryRotation();
}

it.each(['cover', 'logo'])(
  '%s 파일 전송 뒤 같은 계정을 확인하면 완료 요청만 한 번 보낸다',
  async (kind) => {
    const api = kind === 'cover' ? coverApi : logoApi;
    (api.getUploadUrl as jest.Mock).mockResolvedValue({
      presignedUrl: 'mock',
      finalUrl: 'image',
    });
    (uploadToStorage as jest.Mock).mockImplementation(async () => rotate());
    const { result } = renderHook(
      kind === 'cover' ? useUploadCover : useUploadLogo,
      { wrapper },
    );
    await act(async () => {
      await result.current.mutateAsync({
        clubId,
        file: new File(['test'], 'a.png'),
      });
    });
    expect(api.completeUpload).toHaveBeenCalledTimes(1);
    expect(uploadToStorage).toHaveBeenCalledTimes(1);
  },
);

it('저장 직후 갱신이 시작돼도 성공 콜백을 누락하지 않는다', async () => {
  const onSuccess = jest.fn();
  const { result } = renderHook(
    () =>
      useAdminMutation<string>({
        mutationFn: async () => {
          rotate();
          return 'ok';
        },
        onSuccess,
      }),
    { wrapper },
  );
  await expect(result.current.mutateAsync()).resolves.toBe('ok');
  expect(onSuccess).toHaveBeenCalledTimes(1);
});

it('지원자 조회 취소 중 갱신이 시작되면 검증 뒤에만 상태를 저장한다', async () => {
  jest
    .spyOn(client, 'cancelQueries')
    .mockImplementationOnce(async () => rotate());
  const { result } = renderHook(() => useUpdateApplicant('form'), { wrapper });
  await act(async () => {
    await result.current.mutateAsync([]);
  });
  expect(updateApplicantDetail).toHaveBeenCalledTimes(1);
});

it('동아리 저장 뒤 갱신이 겹쳐도 저장 결과와 캐시 반영을 유지한다', async () => {
  (updateClubDetail as jest.Mock).mockImplementation(async () => {
    rotate();
    return { id: clubId, version: 2 };
  });
  const cache = jest.spyOn(client, 'setQueryData');
  const { result } = renderHook(() => useUpdateClubDetail(), { wrapper });
  await expect(
    result.current.mutateAsync({
      expectedClubId: clubId,
      version: 1,
      changes: { introduction: 'test' },
    }),
  ).resolves.toMatchObject({ kind: 'saved' });
  expect(cache).toHaveBeenCalledTimes(1);
  expect(updateClubDetail).toHaveBeenCalledTimes(1);
});

it.each(['feed', 'promotion'])(
  '%s 업로드 URL 발급 중 갱신되면 확인 후 각 파일을 한 번만 전송한다',
  async (kind) => {
    let finishVerification!: (response: Response) => void;
    const verification = new Promise<Response>((resolve) => {
      finishVerification = resolve;
    });
    global.fetch = jest.fn(() => verification);
    const getUrls =
      kind === 'feed' ? feedApi.getUploadUrls : getPromotionImageUploadUrls;
    (getUrls as jest.Mock).mockImplementation(async () => {
      rotate();
      return [{ success: true, presignedUrl: 'mock', finalUrl: 'image' }];
    });
    const files = [new File(['test'], 'a.png', { type: 'image/png' })];
    const { result } = renderHook(
      () => ({ feed: useUploadFeed(), promotion: useUploadPromotionImages() }),
      { wrapper },
    );
    await act(async () => {
      const upload =
        kind === 'feed'
          ? result.current.feed.mutateAsync({ clubId, files })
          : result.current.promotion.mutateAsync(files);
      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
      expect(uploadToStorage).not.toHaveBeenCalled();
      finishVerification(new Response(JSON.stringify({ data: { clubId } })));
      await upload;
    });
    expect(uploadToStorage).toHaveBeenCalledTimes(1);
  },
);

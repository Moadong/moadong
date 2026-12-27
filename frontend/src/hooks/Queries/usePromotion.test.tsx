import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { uploadToStorage } from '@/apis/image';
import { getPromotionImageUploadUrls } from '@/apis/promotion';
import { useUploadPromotionImages } from './usePromotion';

jest.mock('@/apis/image', () => ({
  uploadToStorage: jest.fn(),
}));

jest.mock('@/apis/promotion', () => ({
  getPromotionImageUploadUrls: jest.fn(),
}));

const mockedGetUploadUrls = getPromotionImageUploadUrls as jest.Mock;
const mockedUploadToStorage = uploadToStorage as jest.Mock;

const makeFile = (name: string) => new File([''], name, { type: 'image/png' });

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('useUploadPromotionImages', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUploadToStorage.mockResolvedValue(undefined);
  });

  it('발급이 실패한 항목은 업로드하지 않고 실패로 세며, 성공 항목은 requiredHeaders로 올린다', async () => {
    mockedGetUploadUrls.mockResolvedValue([
      {
        presignedUrl: 'https://r2.example/put/a.png',
        finalUrl: 'https://cdn.example/a.png',
        requiredHeaders: { 'Content-Type': 'image/png' },
        success: true,
        failureReason: null,
      },
      {
        presignedUrl: null,
        finalUrl: null,
        requiredHeaders: null,
        success: false,
        failureReason: '허용되지 않는 형식',
      },
    ]);
    const files = [makeFile('a.png'), makeFile('b.png')];

    const { result } = renderHook(() => useUploadPromotionImages(), {
      wrapper,
    });
    const promise = result.current.mutateAsync(files);
    await waitFor(() => expect(result.current.isPending).toBe(false));
    const data = await promise;

    expect(mockedUploadToStorage).toHaveBeenCalledTimes(1);
    expect(mockedUploadToStorage).toHaveBeenCalledWith(
      'https://r2.example/put/a.png',
      files[0],
      { 'Content-Type': 'image/png' },
    );
    expect(data.uploaded).toEqual([
      { file: files[0], url: 'https://cdn.example/a.png' },
    ]);
    expect(data.failedFiles).toEqual([files[1]]);
  });

  it('발급 응답이 요청보다 짧아도 뮤테이션 전체가 아니라 남은 파일만 실패로 센다', async () => {
    mockedGetUploadUrls.mockResolvedValue([
      {
        presignedUrl: 'https://r2.example/put/a.png',
        finalUrl: 'https://cdn.example/a.png',
        requiredHeaders: { 'Content-Type': 'image/png' },
        success: true,
        failureReason: null,
      },
    ]);
    const files = [makeFile('a.png'), makeFile('b.png')];

    const { result } = renderHook(() => useUploadPromotionImages(), {
      wrapper,
    });
    const promise = result.current.mutateAsync(files);
    await waitFor(() => expect(result.current.isPending).toBe(false));
    const data = await promise;

    expect(mockedUploadToStorage).toHaveBeenCalledTimes(1);
    expect(data.uploaded).toEqual([
      { file: files[0], url: 'https://cdn.example/a.png' },
    ]);
    expect(data.failedFiles).toEqual([files[1]]);
  });
});

import fetchMock from 'jest-fetch-mock';
import { uploadToStorage } from './image';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost:3000',
}));

describe('uploadToStorage', () => {
  const PRESIGNED_URL = 'https://r2.test/put?sig=1';

  beforeEach(() => {
    fetchMock.resetMocks();
  });

  it('서버가 준 requiredHeaders만 실어 PUT하고 Authorization은 붙이지 않는다', async () => {
    fetchMock.mockResponseOnce('', { status: 200 });
    const file = new File(['x'], 'a.png', { type: 'image/png' });

    await expect(
      uploadToStorage(PRESIGNED_URL, file, { 'Content-Type': 'image/png' }),
    ).resolves.toBeUndefined();

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(PRESIGNED_URL);
    expect(options?.method).toBe('PUT');
    expect(options?.body).toBe(file);
    expect(options?.headers).toEqual({ 'Content-Type': 'image/png' });
  });

  it('Content-Type을 파일에서 다시 만들지 않고 서명된 값을 그대로 보낸다', async () => {
    fetchMock.mockResponseOnce('', { status: 200 });
    // 파일 type과 서명값이 다른 경우. file.type으로 다시 만들면 서명이 어긋나 R2가 403을 낸다(#2097)
    const file = new File(['x'], 'a.png', { type: 'image/png' });

    await uploadToStorage(PRESIGNED_URL, file, {
      'Content-Type': 'image/jpeg',
    });

    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
      'Content-Type': 'image/jpeg',
    });
  });

  it('서명에 헤더가 더 들어가도 빠짐없이 보낸다', async () => {
    fetchMock.mockResponseOnce('', { status: 200 });
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    const requiredHeaders = {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000',
    };

    await uploadToStorage(PRESIGNED_URL, file, requiredHeaders);

    expect(fetchMock.mock.calls[0][1]?.headers).toEqual(requiredHeaders);
  });

  it('스토리지가 거부하면 에러를 던진다', async () => {
    fetchMock.mockResponseOnce(
      '<Error><Code>SignatureDoesNotMatch</Code></Error>',
      {
        status: 403,
      },
    );
    const file = new File(['x'], 'a.png', { type: 'image/png' });

    await expect(
      uploadToStorage(PRESIGNED_URL, file, { 'Content-Type': 'image/png' }),
    ).rejects.toThrow('S3 업로드 실패 : 403');
  });
});

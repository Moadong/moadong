import fetchMock from 'jest-fetch-mock';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { uploadProfileImage } from './studentProfile';

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'http://localhost:3000',
}));

const PROFILE_IMAGE_URL = 'http://localhost:3000/api/student/profile/image';
const PRESIGNED_URL = 'https://r2.test/presigned-put';
const FINAL_URL = 'https://cdn.moadong.com/student-profiles/u1/abc.jpg';

/** handleResponse가 content-type을 보고 파싱하므로 헤더를 반드시 붙인다 */
const mockJson = (body: unknown) =>
  fetchMock.mockResponseOnce(JSON.stringify(body), {
    headers: { 'content-type': 'application/json' },
  });

const makeFile = (name = 'photo.jpg', type = 'image/jpeg') =>
  new File(['x'], name, { type });

describe('uploadProfileImage', () => {
  beforeEach(() => {
    fetchMock.resetMocks();
    localStorage.clear();
    localStorage.setItem(STORAGE_KEYS.STUDENT_ACCESS_TOKEN, 'student-token');
  });

  it('upload-url → S3 PUT → complete 순서로 요청하고 finalUrl을 반환한다', async () => {
    mockJson({
      data: {
        presignedUrl: PRESIGNED_URL,
        finalUrl: FINAL_URL,
        // 파일 type(image/jpeg)과 다르게 둬서 서버 값을 그대로 쓰는지 확인한다
        requiredHeaders: { 'Content-Type': 'image/pjpeg' },
      },
    });
    fetchMock.mockResponseOnce('', { status: 200 }); // S3 PUT
    fetchMock.mockResponseOnce('', { status: 200 }); // /complete

    const result = await uploadProfileImage(makeFile());

    expect(result).toBe(FINAL_URL);
    expect(fetchMock.mock.calls[0][0]).toBe(`${PROFILE_IMAGE_URL}/upload-url`);
    expect(fetchMock.mock.calls[1][0]).toBe(PRESIGNED_URL);
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT');
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({
      'Content-Type': 'image/pjpeg',
    });
    expect(fetchMock.mock.calls[2][0]).toBe(`${PROFILE_IMAGE_URL}/complete`);
    expect(JSON.parse(fetchMock.mock.calls[2][1]?.body as string)).toEqual({
      fileUrl: FINAL_URL,
    });
  });

  it('S3 PUT이 실패하면 reject되고 /complete가 호출되지 않는다', async () => {
    mockJson({
      data: {
        presignedUrl: PRESIGNED_URL,
        finalUrl: FINAL_URL,
        requiredHeaders: { 'Content-Type': 'image/jpeg' },
      },
    });
    // S3는 실패 응답 본문이 XML이므로 JSON 파싱이 실패하는 케이스
    fetchMock.mockResponseOnce('<Error><Code>AccessDenied</Code></Error>', {
      status: 403,
    });

    await expect(uploadProfileImage(makeFile())).rejects.toThrow(
      'S3 업로드 실패 : 403',
    );
    expect(fetchMock.mock.calls).toHaveLength(2); // upload-url + S3 PUT
  });
});

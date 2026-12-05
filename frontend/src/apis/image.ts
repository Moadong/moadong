import API_BASE_URL from '@/constants/api';
import { secureFetch } from './auth/secureFetch';
import { handleResponse } from './utils/apiHelpers';

interface PresignedData {
  presignedUrl: string;
  finalUrl: string;
  /** 서명에 포함된 헤더. 스토리지 PUT에 그대로 실어야 한다 */
  requiredHeaders: Record<string, string>;
  success: boolean;
  failureReason: string | null;
}

interface FeedUploadRequest {
  fileName: string;
  contentType: string;
}

/**
 * presigned URL로 R2에 직접 PUT 한다. 모든 이미지 업로드가 이 함수 하나를 쓴다.
 * R2로 바로 나가는 요청이라 secureFetch를 쓰지 않는다. Authorization이 붙으면 서명 검증에 걸린다.
 * requiredHeaders는 서버가 서명에 넣은 값이라 프론트에서 다시 만들지 않고 그대로 보낸다.
 * 다시 만들면 presign 때 보낸 값과 어긋날 때 R2가 403 SignatureDoesNotMatch로 거절한다.
 */
export async function uploadToStorage(
  presignedUrl: string,
  file: File,
  requiredHeaders: Record<string, string>,
): Promise<void> {
  const response = await fetch(presignedUrl, {
    method: 'PUT',
    body: file,
    headers: requiredHeaders,
  });
  await handleResponse(response, `S3 업로드 실패 : ${response.status}`);
}

// Cover API
export const coverApi = {
  getUploadUrl: async (
    clubId: string,
    fileName: string,
    contentType: string,
  ): Promise<PresignedData | undefined> => {
    const response = await secureFetch(
      `${API_BASE_URL}/api/club/${clubId}/cover/upload-url`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName, contentType }),
      },
    );
    return handleResponse<PresignedData>(
      response,
      `커버 업로드 URL 생성 실패 : ${response.status}`,
    );
  },

  completeUpload: async (clubId: string, fileUrl: string): Promise<void> => {
    const response = await secureFetch(
      `${API_BASE_URL}/api/club/${clubId}/cover/complete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileUrl }),
      },
    );
    await handleResponse(
      response,
      `커버 업로드 완료 처리 실패 : ${response.status}`,
    );
  },

  delete: async (clubId: string): Promise<void> => {
    const response = await secureFetch(
      `${API_BASE_URL}/api/club/${clubId}/cover`,
      {
        method: 'DELETE',
      },
    );
    await handleResponse(response, `커버 삭제 실패: ${response.status}`);
  },
};

// Feed API
export const feedApi = {
  getUploadUrls: async (
    clubId: string,
    uploadRequests: FeedUploadRequest[],
  ): Promise<PresignedData[] | undefined> => {
    const response = await secureFetch(
      `${API_BASE_URL}/api/club/${clubId}/feed/upload-url`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(uploadRequests),
      },
    );
    return handleResponse<PresignedData[]>(
      response,
      `피드 업로드 URL 생성 실패 : ${response.status}`,
    );
  },

  updateFeeds: async (clubId: string, feedUrls: string[]): Promise<void> => {
    const response = await secureFetch(
      `${API_BASE_URL}/api/club/${clubId}/feeds`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feeds: feedUrls }),
      },
    );
    await handleResponse(response, `피드 업데이트 실패 : ${response.status}`);
  },
};

// Logo API
export const logoApi = {
  getUploadUrl: async (
    clubId: string,
    fileName: string,
    contentType: string,
  ): Promise<PresignedData | undefined> => {
    const response = await secureFetch(
      `${API_BASE_URL}/api/club/${clubId}/logo/upload-url`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName, contentType }),
      },
    );
    return handleResponse<PresignedData>(
      response,
      `업로드 URL 생성 실패 : ${response.status}`,
    );
  },

  completeUpload: async (clubId: string, fileUrl: string): Promise<void> => {
    const response = await secureFetch(
      `${API_BASE_URL}/api/club/${clubId}/logo/complete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileUrl }),
      },
    );
    await handleResponse(
      response,
      `업로드 완료 처리 실패 : ${response.status}`,
    );
  },

  delete: async (clubId: string): Promise<void> => {
    const response = await secureFetch(
      `${API_BASE_URL}/api/club/${clubId}/logo`,
      {
        method: 'DELETE',
      },
    );
    await handleResponse(response, `로고 삭제 실패 : ${response.status}`);
  },
};

import { useQueryClient } from '@tanstack/react-query';
import {
  assertSession,
  currentSessionToken,
  sessionRevision,
} from '@/apis/auth/adminSession';
import { coverApi, uploadToStorage } from '@/apis/image';
import { queryKeys } from '@/constants/queryKeys';
import { useAdminMutation } from '@/hooks/Queries/useAdminMutation';

interface CoverUploadParams {
  clubId: string;
  file: File;
}

export const useUploadCover = () => {
  const queryClient = useQueryClient();

  return useAdminMutation({
    mutationFn: async ({ clubId, file }: CoverUploadParams) => {
      const revision = sessionRevision();
      const uploadUrlData = await coverApi.getUploadUrl(
        clubId,
        file.name,
        file.type,
      );

      if (!uploadUrlData) {
        throw new Error('커버 업로드 URL 생성 실패');
      }

      await currentSessionToken(revision);
      assertSession(revision);
      const { presignedUrl, finalUrl, requiredHeaders } = uploadUrlData;

      await uploadToStorage(presignedUrl, file, requiredHeaders);

      await currentSessionToken(revision);
      assertSession(revision);
      await coverApi.completeUpload(clubId, finalUrl);

      return { clubId };
    },

    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.detail(data.clubId),
      });
    },

    onError: () => {
      console.error('Error uploading cover');
    },
  });
};

export const useDeleteCover = () => {
  const queryClient = useQueryClient();

  return useAdminMutation({
    mutationFn: async (clubId: string) => {
      await coverApi.delete(clubId);
      return { clubId };
    },

    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.detail(data.clubId),
      });
    },

    onError: () => {
      console.error('Error deleting cover');
    },
  });
};

import { useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  assertSession,
  currentSessionToken,
  sessionRevision,
} from '@/apis/auth/adminSession';
import { uploadToStorage } from '@/apis/image';
import {
  createPromotionArticle,
  deletePromotionArticle,
  getPromotionArticles,
  getPromotionImageUploadUrls,
  updatePromotionArticle,
} from '@/apis/promotion';
import { queryKeys } from '@/constants/queryKeys';
import { ALLOWED_IMAGE_TYPES } from '@/constants/uploadLimit';
import { useAdminMutation } from '@/hooks/Queries/useAdminMutation';
import {
  CreatePromotionArticleRequest,
  PromotionArticle,
  UpdatePromotionArticleRequest,
} from '@/types/promotion';

/** poll=false면 주기적으로 다시 받지 않는다 (소개 페이지처럼 목록을 장식으로만 쓰는 곳) */
export const useGetPromotionArticles = ({ poll = true } = {}) => {
  const location = useLocation();
  const isPromotionPage = location.pathname.startsWith('/promotions');

  return useQuery<PromotionArticle[]>({
    queryKey: queryKeys.promotion.list(),
    queryFn: getPromotionArticles,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
    refetchInterval: poll ? (isPromotionPage ? 180000 : 300000) : false,
    refetchIntervalInBackground: false,
  });
};

export const useCreatePromotionArticle = () => {
  const queryClient = useQueryClient();

  return useAdminMutation({
    mutationFn: (payload: CreatePromotionArticleRequest) =>
      createPromotionArticle(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.promotion.list(),
      });
    },
    onError: (error) => {
      console.error('Error creating promotion article:', error);
    },
  });
};

export const useUpdatePromotionArticle = () => {
  const queryClient = useQueryClient();

  return useAdminMutation({
    mutationFn: ({
      articleId,
      payload,
    }: {
      articleId: string;
      payload: UpdatePromotionArticleRequest;
    }) => updatePromotionArticle(articleId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.promotion.list(),
      });
    },
    onError: (error) => {
      console.error('Error updating promotion article:', error);
    },
  });
};

export const useDeletePromotionArticle = () => {
  const queryClient = useQueryClient();

  return useAdminMutation({
    mutationFn: (articleId: string) => deletePromotionArticle(articleId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.promotion.list(),
      });
    },
    onError: (error) => {
      console.error('Error deleting promotion article:', error);
    },
  });
};

export interface PromotionImageUploadResult {
  /** 올라간 파일과 최종 URL. 요청 순서를 유지한다 */
  uploaded: { file: File; url: string }[];
  failedFiles: File[];
}

/**
 * presigned URL 발급 → R2 병렬 PUT → 성공한 finalUrl 수집 (useUploadFeed와 같은 흐름).
 * 발급 API는 게시글을 건드리지 않으므로 목록 무효화는 글을 저장하는 쪽
 * (useCreatePromotionArticle·useUpdatePromotionArticle)에서 한다.
 */
export const useUploadPromotionImages = () =>
  useAdminMutation({
    mutationFn: async (files: File[]): Promise<PromotionImageUploadResult> => {
      if (files.length === 0) return { uploaded: [], failedFiles: [] };

      const requests = files.map((file) => ({
        fileName: file.name,
        contentType: (ALLOWED_IMAGE_TYPES as readonly string[]).includes(
          file.type,
        )
          ? file.type
          : 'image/jpeg',
      }));
      const revision = sessionRevision();
      const presignedList = await getPromotionImageUploadUrls(requests);
      if (!presignedList) {
        throw new Error('홍보 이미지 업로드 URL 생성 실패');
      }

      // 발급이 실패했거나 응답이 짧아 presignedUrl이 없는 항목은 PUT을 건너뛰고 실패로 센다.
      // 콜백이 async여야 throw가 map 밖으로 새지 않고 그 파일의 rejection으로만 잡힌다.
      await currentSessionToken(revision);
      assertSession(revision);
      const results = await Promise.allSettled(
        files.map(async (file, i) => {
          const presigned = presignedList[i];
          if (!presigned?.presignedUrl) {
            throw new Error(
              presigned?.failureReason ?? 'presigned URL 생성 실패',
            );
          }
          await uploadToStorage(
            presigned.presignedUrl,
            file,
            presigned.requiredHeaders,
          );
        }),
      );

      const uploaded: PromotionImageUploadResult['uploaded'] = [];
      const failedFiles: File[] = [];
      results.forEach((result, i) => {
        if (result.status === 'fulfilled' && presignedList[i].finalUrl) {
          uploaded.push({ file: files[i], url: presignedList[i].finalUrl });
        } else {
          failedFiles.push(files[i]);
        }
      });
      return { uploaded, failedFiles };
    },
    onError: (error) => {
      console.error('Error uploading promotion images:', error);
    },
  });

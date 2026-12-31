import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteApplication,
  duplicateApplication,
  getAiDraftQuota,
  getAllApplicationForms,
  getApplication,
  updateApplicationStatus,
} from '@/apis/application';
import { queryKeys } from '@/constants/queryKeys';
import { useAdminMutation } from '@/hooks/Queries/useAdminMutation';
import { ApplicationFormStatus } from '@/types/application';

export const useGetApplication = (
  clubId: string | undefined,
  applicationFormId: string | undefined,
  scope: 'public' | 'admin' = 'admin',
) => {
  const keys =
    scope === 'public' ? queryKeys.publicApplication : queryKeys.application;
  return useQuery({
    queryKey: keys.detail(clubId || 'unknown', applicationFormId || 'unknown'),
    queryFn: () => getApplication(clubId!, applicationFormId!),
    enabled: !!clubId && !!applicationFormId,
  });
};

export const useGetApplicationList = (enabled = true) => {
  return useQuery({
    queryKey: queryKeys.application.all,
    queryFn: () => getAllApplicationForms(),
    enabled,
  });
};

// 서버는 한국 시간 매월 1일 0시에 동아리별 생성 횟수를 초기화한다.
const nextQuotaReset = () => {
  const kstOffset = 9 * 60 * 60 * 1000;
  const now = new Date(Date.now() + kstOffset);
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - kstOffset;
};

export const useAiDraftQuota = (
  clubId: string | undefined,
  enabled: boolean = true,
) => {
  const active = !!clubId && enabled;
  const [resetAt, setResetAt] = useState(nextQuotaReset);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const next = nextQuotaReset();
      setResetAt(next);
      // 한 달은 브라우저 타이머의 최대 지연 시간(약 24.8일)을 넘을 수 있다.
      timer = setTimeout(schedule, Math.min(next - Date.now(), 2_147_483_647));
    };
    schedule();
    return () => clearTimeout(timer);
  }, [active]);

  const { data } = useQuery({
    queryKey: queryKeys.application.aiDraftQuota(clubId || 'unknown', resetAt),
    queryFn: () => getAiDraftQuota(),
    enabled: active,
    // 같은 횟수를 다시 받아도 생성 직후의 임시 표시를 해제할 수 있도록 응답을 구별한다.
    structuralSharing: false,
    staleTime: 60 * 1000,
  });
  return { data, resetAt };
};

export const useDeleteApplication = () => {
  const queryClient = useQueryClient();

  return useAdminMutation({
    mutationFn: (applicationFormId: string) =>
      deleteApplication(applicationFormId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.application.all,
      });
    },
    onError: (error) => {
      console.error(`Error delete application detail: ${error}`);
    },
  });
};

export const useDuplicateApplication = () => {
  const queryClient = useQueryClient();

  return useAdminMutation({
    mutationFn: (applicationFormId: string) =>
      duplicateApplication(applicationFormId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.application.all,
      });
    },
    onError: (error) => {
      console.error(`Error duplicating application: ${error}`);
    },
  });
};

export const useUpdateApplicationStatus = () => {
  const queryClient = useQueryClient();

  return useAdminMutation({
    mutationFn: ({
      applicationFormId,
      currentStatus,
    }: {
      applicationFormId: string;
      currentStatus: ApplicationFormStatus;
    }) => updateApplicationStatus(applicationFormId, currentStatus),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.application.all,
      });
    },
    onError: (error) => {
      console.error('Error updating application status:', error);
    },
  });
};

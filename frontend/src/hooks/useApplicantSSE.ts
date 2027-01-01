import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createApplicantSSE } from '@/apis/clubSSE';
import { queryKeys } from '@/constants/queryKeys';
import {
  ApplicantsInfo,
  ApplicantStatusEvent,
  ApplicationStatus,
} from '@/types/applicants';

export const useApplicantSSE = (applicationFormId: string | undefined) => {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!applicationFormId) return;

    const queryKey = queryKeys.applicants.detail(applicationFormId);
    let active = true;
    let eventSource: ReturnType<typeof createApplicantSSE> = null;
    let reconnectTimeout: number | undefined;

    const handleApplicantStatusChange = (event: ApplicantStatusEvent) => {
      if (!active || event.applicationFormId !== applicationFormId) return;

      // 일부 상태만 바뀌므로 전체 명단의 마지막 조회 시각은 유지한다.
      queryClient.setQueryData<ApplicantsInfo>(
        queryKey,
        (prevData) => {
          if (
            !Array.isArray(prevData?.applicants) ||
            !prevData.applicants.some((a) => a.id === event.applicantId)
          )
            return undefined;

          const updatedApplicants = prevData.applicants.map((applicant) =>
            applicant.id === event.applicantId
              ? { ...applicant, status: event.status, memo: event.memo }
              : applicant,
          );

          return {
            ...prevData,
            applicants: updatedApplicants,
            reviewRequired: updatedApplicants.filter(
              (a) => a.status === ApplicationStatus.SUBMITTED,
            ).length,
            scheduledInterview: updatedApplicants.filter(
              (a) => a.status === ApplicationStatus.INTERVIEW_SCHEDULED,
            ).length,
            accepted: updatedApplicants.filter(
              (a) => a.status === ApplicationStatus.ACCEPTED,
            ).length,
            declined: updatedApplicants.filter(
              (a) => a.status === ApplicationStatus.DECLINED,
            ).length,
          };
        },
        { updatedAt: queryClient.getQueryState(queryKey)?.dataUpdatedAt },
      );
    };

    const sseConnect = () => {
      eventSource?.close();
      eventSource = createApplicantSSE(applicationFormId, {
        onStatusChange: handleApplicantStatusChange,
        onError: (error) => {
          if (!active || reconnectTimeout !== undefined) return;
          console.error('SSE connection error:', error);
          reconnectTimeout = window.setTimeout(() => {
            reconnectTimeout = undefined;
            sseConnect();
          }, 2000);
        },
      });
    };

    sseConnect();

    return () => {
      active = false;
      window.clearTimeout(reconnectTimeout);
      eventSource?.close();
    };
  }, [applicationFormId, queryClient]);
};

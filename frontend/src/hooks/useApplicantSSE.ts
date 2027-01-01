import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createApplicantSSE } from '@/apis/clubSSE';
import { applyApplicantStatus } from '@/hooks/Queries/applicantStatus';
import { ApplicantStatusEvent } from '@/types/applicants';

export const useApplicantSSE = (applicationFormId: string | undefined) => {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!applicationFormId) return;

    let active = true;
    let eventSource: ReturnType<typeof createApplicantSSE> = null;
    let reconnectTimeout: number | undefined;

    const handleApplicantStatusChange = (event: ApplicantStatusEvent) => {
      if (!active || event.applicationFormId !== applicationFormId) return;

      applyApplicantStatus(queryClient, event);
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

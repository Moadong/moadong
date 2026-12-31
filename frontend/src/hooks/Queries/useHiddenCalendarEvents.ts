import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchHiddenCalendarEvents,
  hideCalendarEvent,
  unhideCalendarEvent,
} from '@/apis/hiddenCalendarEvents';
import { queryKeys } from '@/constants/queryKeys';
import { useAdminMutation } from '@/hooks/Queries/useAdminMutation';
import type { HiddenCalendarEvent } from '@/types/club';

export const useGetHiddenCalendarEvents = () => {
  return useQuery({
    queryKey: queryKeys.hiddenCalendarEvents.list(),
    queryFn: fetchHiddenCalendarEvents,
    staleTime: 5 * 60 * 1000,
  });
};

export const useHideCalendarEvent = () => {
  const queryClient = useQueryClient();
  return useAdminMutation({
    mutationFn: (input: HiddenCalendarEvent) => hideCalendarEvent(input),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.hiddenCalendarEvents.all,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.allCalendarEvents,
      });
    },
  });
};

export const useUnhideCalendarEvent = () => {
  const queryClient = useQueryClient();
  return useAdminMutation({
    mutationFn: (input: HiddenCalendarEvent) => unhideCalendarEvent(input),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.hiddenCalendarEvents.all,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.allCalendarEvents,
      });
    },
  });
};

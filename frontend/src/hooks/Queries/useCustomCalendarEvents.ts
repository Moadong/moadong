import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCustomCalendarEvent,
  deleteCustomCalendarEvent,
  fetchCustomCalendarEvents,
  updateCustomCalendarEvent,
} from '@/apis/customCalendarEvents';
import { queryKeys } from '@/constants/queryKeys';
import { useAdminMutation } from '@/hooks/Queries/useAdminMutation';
import type {
  CustomCalendarEventInput,
  DeleteCustomCalendarEventOptions,
} from '@/types/club';

export const useGetCustomCalendarEvents = () => {
  return useQuery({
    queryKey: queryKeys.customCalendarEvents.list(),
    queryFn: fetchCustomCalendarEvents,
    staleTime: 5 * 60 * 1000,
  });
};

export const useCreateCustomCalendarEvent = () => {
  const queryClient = useQueryClient();
  return useAdminMutation({
    mutationFn: (input: CustomCalendarEventInput) =>
      createCustomCalendarEvent(input),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.customCalendarEvents.all,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.allCalendarEvents,
      });
    },
  });
};

export const useUpdateCustomCalendarEvent = () => {
  const queryClient = useQueryClient();
  return useAdminMutation({
    mutationFn: ({
      eventId,
      input,
    }: {
      eventId: string;
      input: CustomCalendarEventInput;
    }) => updateCustomCalendarEvent(eventId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.customCalendarEvents.all,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.allCalendarEvents,
      });
    },
  });
};

export const useDeleteCustomCalendarEvent = () => {
  const queryClient = useQueryClient();
  return useAdminMutation({
    mutationFn: ({
      eventId,
      options,
    }: {
      eventId: string;
      options?: DeleteCustomCalendarEventOptions;
    }) => deleteCustomCalendarEvent(eventId, options),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.customCalendarEvents.all,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.allCalendarEvents,
      });
    },
  });
};

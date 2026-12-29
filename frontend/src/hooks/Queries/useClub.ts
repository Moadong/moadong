import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getClubCalendarEvents,
  getClubDetail,
  getClubList,
  updateClubDescription,
  updateClubDetail,
} from '@/apis/club';
import { ADMIN_EVENT, RECRUITMENT_SAVED_BY } from '@/constants/eventName';
import { queryKeys } from '@/constants/queryKeys';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import {
  ClubCalendarEvent,
  ClubDescription,
  ClubDetail,
  ClubSearchResponse,
} from '@/types/club';
import convertGoogleDriveUrl from '@/utils/convertGoogleDriveUrl';

interface UseGetCardListProps {
  keyword: string;
  recruitmentStatus: string;
  category: string;
  division: string;
}

export const clubQueries = {
  detail: (clubParam: string) =>
    queryOptions({
      queryKey: queryKeys.club.detail(clubParam),
      queryFn: () => getClubDetail(clubParam),
      staleTime: 60 * 1000,
    }),
};

export const useGetClubDetail = (
  clubParam: string,
  options?: { enabled?: boolean; staleTime?: number; gcTime?: number },
) => {
  return useQuery({
    ...clubQueries.detail(clubParam),
    staleTime: options?.staleTime ?? 60 * 1000,
    gcTime: options?.gcTime,
    enabled: !!clubParam && (options?.enabled ?? true),
    select: (data) => ({
      ...data,
      logo: data.logo ? convertGoogleDriveUrl(data.logo) : '',
      feeds: Array.isArray(data.feeds)
        ? data.feeds.map(convertGoogleDriveUrl)
        : [],
    }),
  });
};

export const useGetClubCalendarEvents = (
  clubParam: string,
  options?: { enabled?: boolean },
) => {
  return useQuery<ClubCalendarEvent[]>({
    queryKey: queryKeys.club.calendarEvents(clubParam),
    queryFn: () => getClubCalendarEvents(clubParam),
    staleTime: 5 * 60 * 1000,
    enabled: (options?.enabled ?? true) && !!clubParam,
    select: (data) =>
      data.filter(
        (event): event is ClubCalendarEvent =>
          !!event &&
          typeof event.id === 'string' &&
          typeof event.title === 'string' &&
          typeof event.start === 'string',
      ),
  });
};

export const useGetCardList = ({
  keyword,
  recruitmentStatus,
  category,
  division,
}: UseGetCardListProps) => {
  return useQuery<ClubSearchResponse, unknown, ClubSearchResponse>({
    queryKey: queryKeys.club.list(
      keyword,
      recruitmentStatus,
      category,
      division,
    ),
    queryFn: () => getClubList(keyword, recruitmentStatus, category, division),
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
    select: (data) => ({
      totalCount: data.totalCount,
      clubs: data.clubs.map((club) => ({
        ...club,
        // 로고를 지운 동아리는 목록 응답에 logo가 null로 온다 (타입은 string이지만)
        logo: club.logo ? convertGoogleDriveUrl(club.logo) : '',
      })),
    }),
  });
};

export const useUpdateClubDescription = () => {
  const queryClient = useQueryClient();
  const trackEvent = useMixpanelTrack();

  return useMutation({
    mutationFn: (updatedData: ClubDescription) =>
      updateClubDescription(updatedData),
    // 저장 성공 이벤트는 mutate(…, { onSuccess })가 아니라 여기서 보낸다.
    // mutate에 넘긴 콜백은 응답 전에 다시 저장하거나 화면을 떠나면 불리지 않아 성공 수가 빠진다.
    onSuccess: (_data, variables) => {
      trackEvent(ADMIN_EVENT.RECRUITMENT_PERIOD_SAVED, {
        club_id: variables.id,
        saved_by: RECRUITMENT_SAVED_BY.ADMIN,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.allDetails,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.all,
      });
    },
    onError: (error) => {
      console.error('Error updating club description:', error);
    },
  });
};

export const useUpdateClubDetail = (clubId: string | undefined) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (updatedData: Partial<ClubDetail>) =>
      updateClubDetail(updatedData),
    onSuccess: (_, submitted) => {
      // 재조회 전에 다른 탭에서 저장해도 방금 저장한 소개나 기본 정보를 덮어쓰지 않는다.
      if (clubId) {
        queryClient.setQueryData<ClubDetail>(
          queryKeys.club.detail(clubId),
          (club) => club && { ...club, ...submitted },
        );
      }
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.allDetails,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.club.all,
      });
    },

    onError: (error) => {
      console.error('Error updating club detail:', error);
    },
  });
};

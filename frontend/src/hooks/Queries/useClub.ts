import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  assertSession,
  assertSessionRevision,
  currentSessionToken,
  sessionRevision,
} from '@/apis/auth/adminSession';
import {
  getClubCalendarEvents,
  getClubDetail,
  getClubList,
  updateClubDescription,
  updateClubDetail,
} from '@/apis/club';
import { ADMIN_EVENT, RECRUITMENT_SAVED_BY } from '@/constants/eventName';
import { queryKeys } from '@/constants/queryKeys';
import { ApiError } from '@/errors';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import {
  ClubCalendarEvent,
  ClubDescription,
  ClubDetail,
  ClubInfoPatch,
  ClubSearchResponse,
} from '@/types/club';
import convertGoogleDriveUrl from '@/utils/convertGoogleDriveUrl';
import {
  koreanMinute,
  readPeriod,
  validVersion,
} from '@/utils/recruitmentEdit';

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

function assertLatestRecruitment(
  latest: ClubDetail,
  { expectedClubId: id, version }: ClubDescription,
): asserts latest is ClubDetail & { version: number } {
  if (
    latest.id !== id ||
    !validVersion(latest.version) ||
    latest.version <= version ||
    typeof latest.recruitmentTarget !== 'string' ||
    !latest.recruitmentStart ||
    !latest.recruitmentEnd
  )
    throw new Error('최신 모집 정보를 조회하지 못했습니다.');

  // 날짜를 파싱할 수 없는 응답은 캐시와 편집 기준에 반영하지 않는다.
  readPeriod(latest);
}

// 부분 응답은 같은 버전에서 출발한 원문에만 합친다. 다른 버전은 재조회 전까지 그대로 둔다.
function mergeClubUpdate(
  current: ClubDetail | undefined,
  kind: 'saved' | 'conflict',
  club: Partial<ClubDetail> & { id: ClubDetail['id']; version: number },
  baseVersion: number,
) {
  if (!current || current.id !== club.id) return;
  if (kind === 'saved' && current.version !== baseVersion) return;
  if (current.version != null && current.version > club.version) return;
  return { ...current, ...club };
}

export const useUpdateClubDescription = () => {
  const queryClient = useQueryClient();
  const trackEvent = useMixpanelTrack();

  return useMutation({
    // 오프라인 초안이 저장 큐에 남아 재접속 시 다른 세션에서 자동 실행되지 않게 한다.
    networkMode: 'always',
    retry: false,
    mutationFn: async (request: ClubDescription) => {
      const revision = sessionRevision();
      const { expectedClubId: id, version } = request;
      if (!id || !validVersion(version))
        throw new Error('모집 정보를 다시 조회해주세요.');
      try {
        const saved = await updateClubDescription(request);
        if (
          saved.id !== id ||
          !validVersion(saved.version) ||
          saved.version <= version
        )
          throw new Error('모집 정보 저장 결과를 확인할 수 없습니다.');
        return {
          revision,
          kind: 'saved' as const,
          club: {
            ...saved,
            recruitmentStart: koreanMinute(saved.recruitmentStart),
            recruitmentEnd: koreanMinute(saved.recruitmentEnd),
            recruitmentTarget: saved.recruitmentTarget ?? '',
            externalApplicationUrl: saved.externalApplicationUrl ?? '',
          },
        };
      } catch (error) {
        assertSessionRevision(revision);
        if (
          !(
            error instanceof ApiError &&
            error.status === 409 &&
            error.errorCode === '100-1'
          )
        )
          throw error;
        await currentSessionToken(revision);
        assertSession(revision);
        const latest = await getClubDetail(id);
        assertSessionRevision(revision);
        assertLatestRecruitment(latest, request);
        return { revision, kind: 'conflict' as const, club: latest };
      }
    },
    onSuccess: async ({ kind, club, revision }, { version }) => {
      assertSessionRevision(revision);
      // ID와 이름으로 각각 조회한 같은 동아리의 상세 캐시만 갱신한다.
      const filter = {
        queryKey: queryKeys.club.allDetails,
        predicate: (query: { state: { data: unknown } }) =>
          (query.state.data as ClubDetail | undefined)?.id === club.id,
      };
      await queryClient.cancelQueries(filter);
      assertSessionRevision(revision);
      queryClient.setQueriesData<ClubDetail>(filter, (current) =>
        mergeClubUpdate(current, kind, club, version),
      );
      if (kind === 'conflict') return;
      // 화면을 떠나도 성공한 요청마다 한 번만 기록한다.
      trackEvent(ADMIN_EVENT.RECRUITMENT_PERIOD_SAVED, {
        club_id: club.id,
        saved_by: RECRUITMENT_SAVED_BY.ADMIN,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.club.allDetails,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.club.all });
    },
  });
};

export const useUpdateClubDetail = () => {
  const queryClient = useQueryClient();
  return useMutation({
    // 오프라인 초안이 저장 큐에 남아 재접속 시 다른 세션에서 자동 실행되지 않게 한다.
    networkMode: 'always',
    retry: false,
    mutationFn: async (patch: ClubInfoPatch) => {
      const revision = sessionRevision();
      const clubId = patch.expectedClubId;
      try {
        const club = await updateClubDetail(patch);
        if (club.id !== clubId)
          throw new Error('저장 결과의 동아리가 다릅니다.');
        return { revision, kind: 'saved' as const, club };
      } catch (error) {
        assertSessionRevision(revision);
        if (
          !(
            error instanceof ApiError &&
            error.status === 409 &&
            error.errorCode === '100-1'
          )
        )
          throw error;
        // 재조회에 실패하거나 다른 동아리가 반환되더라도 기존 편집 캐시는 건드리지 않는다.
        await currentSessionToken(revision);
        assertSession(revision);
        const latest = await getClubDetail(clubId);
        assertSessionRevision(revision);
        if (
          latest.id !== clubId ||
          latest.version == null ||
          !Number.isSafeInteger(latest.version) ||
          latest.version <= patch.version
        )
          throw new Error(
            '최신 정보를 조회하지 못했습니다. 다시 시도해주세요.',
          );
        return {
          revision,
          kind: 'conflict' as const,
          club: { ...latest, version: latest.version },
        };
      }
    },
    onSuccess: async ({ kind, club, revision }, { version }) => {
      assertSessionRevision(revision);
      const queryKey = queryKeys.club.detail(club.id);
      await queryClient.cancelQueries({ queryKey, exact: true });
      assertSessionRevision(revision);
      // PATCH 응답에는 편집 항목만 있다. 이미지, 모집 정보 등 상세 조회 전용 필드는 유지한다.
      queryClient.setQueryData<ClubDetail>(queryKey, (current) =>
        mergeClubUpdate(current, kind, club, version),
      );
      if (kind === 'conflict') return;
      void queryClient.invalidateQueries({
        queryKey: queryKeys.club.allDetails,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.club.all });
    },
  });
};

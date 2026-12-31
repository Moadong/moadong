import API_BASE_URL from '@/constants/api';
import {
  ClubCalendarEvent,
  ClubDescription,
  ClubDetail,
  ClubInfoPatch,
  SavedClubInfo,
  SavedRecruitment,
} from '@/types/club';
import { secureFetch } from './auth/secureFetch';
import { handleResponse } from './utils/apiHelpers';
import { fetchWithTimeout } from './utils/fetchWithTimeout';

export const getClubDetail = async (clubId: string): Promise<ClubDetail> => {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/club/${clubId}`);
  const data = await handleResponse<{ club: ClubDetail }>(
    response,
    '클럽 정보를 불러오는데 실패했습니다.',
  );
  if (!data?.club) {
    throw new Error('클럽 정보를 가져올 수 없습니다.');
  }
  return data.club;
};

export const getClubList = async (
  keyword: string = '',
  recruitmentStatus: string = 'all',
  category: string = 'all',
  division: string = 'all',
) => {
  const url = new URL(`${API_BASE_URL}/api/club/search/`);
  const params = new URLSearchParams({
    keyword,
    recruitmentStatus,
    category,
    division,
  });

  url.search = params.toString();
  const response = await fetchWithTimeout(url);
  const data = await handleResponse<{
    clubs: ClubDetail[];
    totalCount: number;
  }>(response, '클럽 데이터를 불러오는데 실패했습니다.');

  if (!data) {
    throw new Error('클럽 데이터를 가져올 수 없습니다.');
  }

  return {
    clubs: data.clubs || [],
    totalCount: data.totalCount || 0,
  };
};

export const getClubCalendarEvents = async (
  clubId: string,
): Promise<ClubCalendarEvent[]> => {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/club/${clubId}/calendar-events`,
  );
  const data = await handleResponse<{
    calendarEvents?: ClubCalendarEvent[];
  }>(response, '동아리 일정 정보를 불러오는데 실패했습니다.');

  if (!Array.isArray(data?.calendarEvents)) {
    return [];
  }

  return data.calendarEvents;
};

export const updateClubDescription = async ({
  expectedClubId,
  version,
  changes: { recruitmentStart, recruitmentEnd, recruitmentTarget },
}: ClubDescription): Promise<SavedRecruitment> => {
  // 저장 대상은 인증으로 결정한다. 조회 ID는 대조용이며 외부 지원 URL은 보내지 않는다.
  const response = await secureFetch(`${API_BASE_URL}/api/club/description`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    expectedClubId,
    body: JSON.stringify({
      expectedClubId,
      version,
      changes: { recruitmentStart, recruitmentEnd, recruitmentTarget },
    }),
  });
  const data = await handleResponse<{ club: SavedRecruitment }>(
    response,
    '모집 정보 수정에 실패했습니다.',
  );
  if (!data?.club) throw new Error('모집 정보 저장 결과가 없습니다.');
  return data.club;
};

export const updateClubDetail = async (
  patch: ClubInfoPatch,
): Promise<SavedClubInfo> => {
  const response = await secureFetch(`${API_BASE_URL}/api/club/info`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    expectedClubId: patch.expectedClubId,
    body: JSON.stringify(patch),
  });
  const data = await handleResponse<{ club: SavedClubInfo }>(
    response,
    '클럽 정보 수정에 실패했습니다.',
  );
  if (
    !data?.club ||
    !Number.isSafeInteger(data.club.version) ||
    data.club.version <= patch.version
  ) {
    throw new Error(
      '저장 결과를 확인할 수 없습니다. 최신 정보를 다시 조회해주세요.',
    );
  }
  return data.club;
};

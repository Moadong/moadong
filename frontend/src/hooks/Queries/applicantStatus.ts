import type { QueryClient } from '@tanstack/react-query';
import { getClubApplicants } from '@/apis/applicants';
import { queryKeys } from '@/constants/queryKeys';
import {
  ApplicantsInfo,
  ApplicantStatusEvent,
  ApplicationStatus,
} from '@/types/applicants';

const findList = (client: QueryClient, formId: string) =>
  client.getQueryCache().find<ApplicantsInfo>({
    queryKey: queryKeys.applicants.detail(formId),
    exact: true,
  });

type Updates = Map<string, ApplicantStatusEvent>;
// 같은 폼이라도 캐시가 교체되면 이전 요청의 이벤트를 공유하지 않는다.
const inFlight = new WeakMap<
  NonNullable<ReturnType<typeof findList>>,
  Updates
>();

const mergeStatus = (data: ApplicantsInfo, updates: Updates) => {
  if (!updates.size || !Array.isArray(data.applicants)) return data;
  let changed = false;
  const applicants = data.applicants.map((applicant) => {
    const event = updates.get(applicant.id);
    if (!event) return applicant;
    changed = true;
    return { ...applicant, status: event.status, memo: event.memo };
  });
  if (!changed) return data;

  const count = (status: ApplicationStatus) =>
    applicants.filter((a) => a.status === status).length;
  return {
    ...data,
    applicants,
    reviewRequired: count(ApplicationStatus.SUBMITTED),
    scheduledInterview: count(ApplicationStatus.INTERVIEW_SCHEDULED),
    accepted: count(ApplicationStatus.ACCEPTED),
    declined: count(ApplicationStatus.DECLINED),
  };
};

export const fetchApplicantsWithUpdates = async (
  client: QueryClient,
  formId: string,
) => {
  const query = findList(client, formId);
  if (!query) return getClubApplicants(formId);

  // 이 요청 도중 받은 변경만 응답에 병합한다. 명단 자체는 서버 응답을 따른다.
  const updates: Updates = new Map();
  inFlight.set(query, updates);
  try {
    const data = await getClubApplicants(formId);
    return data && mergeStatus(data, updates);
  } finally {
    if (inFlight.get(query) === updates) inFlight.delete(query);
  }
};

export const applyApplicantStatus = (
  client: QueryClient,
  event: ApplicantStatusEvent,
) => {
  const query = findList(client, event.applicationFormId);
  if (!query) return;
  inFlight.get(query)?.set(event.applicantId, event);
  const { data } = query.state;
  if (!data) return;

  const next = mergeStatus(data, new Map([[event.applicantId, event]]));
  // 부분 갱신으로 전체 조회의 오류, 무효화 여부, 마지막 성공 시각을 바꾸지 않는다.
  if (next !== data) query.setState({ data: next });
};

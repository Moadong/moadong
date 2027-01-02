import { useMemo, useState } from 'react';
import { ApplicationStatus } from '@/types/applicants';
import {
  ApplicantFilter,
  ApplicantSort,
  filterAndSortApplicants,
} from '@/utils/filterAndSortApplicants';
import { useGetApplicants } from './Queries/useApplicants';
import { useApplicantSSE } from './useApplicantSSE';

export type { ApplicantFilter, ApplicantSort };

export type ApplicantEmptyReason = 'noApplicants' | 'search' | 'filter';

export const useApplicantList = (
  applicationFormId: string | undefined,
  options?: {
    initialSort?: ApplicantSort;
    initialKeyword?: string;
    initialFilter?: ApplicantFilter[];
  },
) => {
  const { data, isLoading, isError, isPlaceholderData } =
    useGetApplicants(applicationFormId);
  useApplicantSSE(applicationFormId);

  const applicantsData =
    applicationFormId && !isPlaceholderData && Array.isArray(data?.applicants)
      ? data
      : undefined;
  const [keyword, setKeyword] = useState(options?.initialKeyword ?? '');
  const [selectedFilter, setSelectedFilter] = useState<ApplicantFilter[]>(
    () => {
      const filters = options?.initialFilter?.filter(
        (value) =>
          value === 'ALL' || Object.values(ApplicationStatus).includes(value),
      );
      return filters?.length ? filters : ['ALL'];
    },
  );
  const [selectedSort, setSelectedSort] = useState<ApplicantSort>(
    options?.initialSort ?? 'date',
  );

  const filteredApplicants = useMemo(() => {
    if (!applicantsData) return [];
    return filterAndSortApplicants(applicantsData.applicants, {
      selectedFilter,
      keyword,
      selectedSort,
    });
  }, [applicantsData, selectedFilter, keyword, selectedSort]);

  // 응답이 없는 동안의 빈 배열은 실제 지원자 0명과 구분한다.
  let emptyReason: ApplicantEmptyReason | null = null;
  if (applicantsData && !isError && filteredApplicants.length === 0) {
    if (applicantsData.applicants.length === 0) emptyReason = 'noApplicants';
    else if (keyword.trim()) emptyReason = 'search';
    else if (!selectedFilter.includes('ALL')) emptyReason = 'filter';
  }

  return {
    applicantsData,
    filteredApplicants,
    emptyReason,
    isLoading,
    keyword,
    setKeyword,
    selectedFilter,
    setSelectedFilter,
    selectedSort,
    setSelectedSort,
  };
};

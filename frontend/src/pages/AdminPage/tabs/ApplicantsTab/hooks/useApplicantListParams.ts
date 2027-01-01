import { useSearchParams } from 'react-router-dom';

export const useApplicantListParams = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const updateSearchParam = (
    key: 'q' | 'filter' | 'sort',
    value: string | null,
  ) => {
    // 필터 선택 직후 검색하면 라우터 렌더보다 주소 변경이 앞설 수 있다.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  return { searchParams, updateSearchParam };
};

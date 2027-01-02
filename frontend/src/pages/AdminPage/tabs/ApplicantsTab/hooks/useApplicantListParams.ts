import { useSearchParams } from 'react-router-dom';

export const useApplicantListParams = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const updateSearchParam = (
    key: 'q' | 'filter' | 'sort',
    value: string | null,
  ) => {
    // 다음 렌더 전에 필터와 검색어를 연달아 바꾸면 이전 searchParams가
    // 앞선 변경을 덮어쓸 수 있어 현재 주소를 기준으로 합친다.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  return { searchParams, updateSearchParam };
};

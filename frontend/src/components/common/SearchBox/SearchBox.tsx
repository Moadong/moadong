import { useLocation, useNavigate } from 'react-router-dom';
import SearchField from '@/components/common/SearchField/SearchField';
import { USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useSelectedCategory } from '@/store/useCategoryStore';
import { useSearchInput, useSearchStore } from '@/store/useSearchStore';
import * as Styled from './SearchBox.styles';

const SearchBox = () => {
  const { setKeyword, inputValue, setInputValue, setIsSearching } =
    useSearchInput();
  const resetSearch = useSearchStore((state) => state.resetSearch);
  const { setSelectedCategory } = useSelectedCategory();
  const trackEvent = useMixpanelTrack();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const handleSearch = () => {
    if (pathname !== '/') navigate('/');
    setKeyword(inputValue);
    setSelectedCategory('all');
    setIsSearching(true);

    trackEvent(USER_EVENT.SEARCH_EXECUTED, {
      input_value: inputValue,
      page: pathname,
    });
  };

  return (
    <Styled.SearchBoxWrapper>
      <SearchField
        value={inputValue}
        onChange={setInputValue}
        onClear={resetSearch}
        onSubmit={handleSearch}
        placeholder='어떤 동아리를 찾으세요?'
        ariaLabel='동아리 검색창'
      />
    </Styled.SearchBoxWrapper>
  );
};

export default SearchBox;

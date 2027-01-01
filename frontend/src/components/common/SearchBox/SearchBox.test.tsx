import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useSearchStore } from '@/store/useSearchStore';
import SearchBox from './SearchBox';

const mockTrack = jest.fn();
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => mockTrack);
jest.mock('@/assets/images/icons/search_button_icon.svg', () => 'search.svg');
jest.mock(
  '@/assets/images/icons/dark_clear_button_icon.svg',
  () => 'clear.svg',
);

beforeEach(() => {
  mockTrack.mockClear();
  useSearchStore.getState().resetSearch();
  useCategoryStore.getState().setSelectedCategory('공연');
});

it.each([false, true])(
  '검색어를 지울 때 제출 여부에 맞는 카테고리를 유지한다 (제출 %s)',
  async (submitted) => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SearchBox />
      </MemoryRouter>,
    );
    const input = screen.getByRole('textbox', { name: '동아리 검색창' });
    await user.type(input, '별빛');
    if (submitted) {
      await user.keyboard('{Enter}');
      expect(useSearchStore.getState().keyword).toBe('별빛');
      await user.type(input, '밴드');
    }
    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');
    expect(useSearchStore.getState()).toMatchObject({
      keyword: '',
      inputValue: '',
      isSearching: false,
    });
    expect(useCategoryStore.getState().selectedCategory).toBe(
      submitted ? 'all' : '공연',
    );
    expect(mockTrack).toHaveBeenCalledTimes(submitted ? 1 : 0);
  },
);

import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SearchField from './SearchField';

jest.mock('@/assets/images/icons/search_button_icon.svg', () => 'search.svg');
jest.mock(
  '@/assets/images/icons/dark_clear_button_icon.svg',
  () => 'clear.svg',
);

const clear = () => screen.queryByRole('button', { name: '검색어 지우기' });

describe('SearchField', () => {
  it('기본값은 값이 있어도 지우기를 표시하지 않고 Enter 제출 후 초점을 해제한다', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    render(
      <SearchField value='밴드' onChange={jest.fn()} onSubmit={onSubmit} />,
    );
    const input = screen.getByRole('textbox', { name: '검색 입력창' });
    expect(clear()).not.toBeInTheDocument();
    await user.click(input);
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(input).not.toHaveFocus();
  });

  it('자동 초점 해제를 끌 수 있고 제출 콜백이 없어도 돋보기는 기본 제출 버튼이다', async () => {
    const user = userEvent.setup();
    render(
      <SearchField
        value=''
        ariaLabel='자료 검색'
        onChange={jest.fn()}
        autoBlur={false}
      />,
    );
    const input = screen.getByRole('textbox', { name: '자료 검색' });
    expect(screen.getByRole('button', { name: '검색' })).toHaveAttribute(
      'type',
      'submit',
    );
    await user.click(input);
    await user.keyboard('{Enter}');
    expect(input).toHaveFocus();
  });

  it.each(['클릭', '{Enter}', '[Space]'])(
    '%s 지우기는 변경이나 제출 없이 한 번 호출하고 입력에 초점을 돌린다',
    async (key) => {
      const user = userEvent.setup();
      const props = {
        onChange: jest.fn(),
        onSubmit: jest.fn(),
        onClear: jest.fn(),
      };
      const { rerender } = render(<SearchField {...props} value='' />);
      expect(clear()).not.toBeInTheDocument();
      rerender(<SearchField {...props} value='밴드' />);
      const input = screen.getByRole('textbox');
      const button = screen.getByRole('button', { name: '검색어 지우기' });
      await user.click(input);
      await user.tab();
      expect(button).toHaveFocus();
      if (key === '클릭') await user.click(button);
      else await user.keyboard(key);
      expect(props.onClear).toHaveBeenCalledTimes(1);
      expect(props.onChange).not.toHaveBeenCalled();
      expect(props.onSubmit).not.toHaveBeenCalled();
      expect(input).toHaveFocus();
      expect(input).toHaveValue('밴드');
      rerender(<SearchField {...props} value='' />);
      expect(clear()).not.toBeInTheDocument();
      expect(input).toHaveFocus();
    },
  );

  it('장식형은 입력 변경만 전달하며 Enter나 돋보기로 제출하지 않는다', async () => {
    const user = userEvent.setup();
    const props = {
      onChange: jest.fn(),
      onSubmit: jest.fn(),
      iconMode: 'decorative' as const,
    };
    render(<SearchField {...props} value='' />);
    const input = screen.getByRole('textbox');
    await user.type(input, 'a{Enter}');
    expect(props.onChange).toHaveBeenCalledWith('a');
    expect(
      screen.queryByRole('button', { name: '검색' }),
    ).not.toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
  });
});

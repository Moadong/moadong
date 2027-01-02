import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { theme } from '@/styles/theme';
import { CLUB_TYPE_QUESTIONS } from '../data/clubTypeData';
import ClubTypeQuiz from './ClubTypeQuiz';

const renderQuiz = (onSelect: jest.Mock) =>
  render(
    <ThemeProvider theme={theme}>
      <ClubTypeQuiz
        question={CLUB_TYPE_QUESTIONS[0]}
        index={0}
        total={CLUB_TYPE_QUESTIONS.length}
        onSelect={onSelect}
      />
    </ThemeProvider>,
  );

describe('ClubTypeQuiz', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('칸을 칠한 뒤 잠깐 있다가 고른 답을 넘긴다', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const onSelect = jest.fn();
    renderQuiz(onSelect);

    await user.click(screen.getAllByRole('button')[1]);
    expect(onSelect).not.toHaveBeenCalled();

    jest.advanceTimersByTime(300);
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('칠하는 사이 화면을 떠나면 답을 넘기지 않는다', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const onSelect = jest.fn();
    const { unmount } = renderQuiz(onSelect);

    await user.click(screen.getAllByRole('button')[1]);
    unmount();
    jest.advanceTimersByTime(300);

    expect(onSelect).not.toHaveBeenCalled();
  });

  it('새 문항이 뜨면 문항 제목으로 포커스를 옮긴다', () => {
    renderQuiz(jest.fn());

    expect(
      screen.getByRole('heading', { name: CLUB_TYPE_QUESTIONS[0].text }),
    ).toHaveFocus();
  });
});

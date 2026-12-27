import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { theme } from '@/styles/theme';
import type { RunnerLeaderboardEntry } from '@/types/game';
import RunnerChampions from './RunnerChampions';

jest.mock('@/assets/images/runner/char_run_0.webp', () => 'char_run_0.webp');
jest.mock(
  '@/assets/images/runner/obstacle_card_F.webp',
  () => 'obstacle_card_F.webp',
);
jest.mock(
  '@/assets/images/runner/obstacle_cat.webp',
  () => 'obstacle_cat.webp',
);

const makeEntry = (rank: number): RunnerLeaderboardEntry => ({
  rank,
  nickname: `player${rank}`,
  score: 1000 - rank * 100,
});

const renderChampions = (entries: RunnerLeaderboardEntry[]) =>
  render(
    <ThemeProvider theme={theme}>
      <RunnerChampions entries={entries} />
    </ThemeProvider>,
  );

describe('RunnerChampions', () => {
  it('entries가 없으면 아무것도 렌더링하지 않는다', () => {
    const { container } = renderChampions([]);
    expect(container).toBeEmptyDOMElement();
  });

  it('1명이면 1등만 보여준다', () => {
    renderChampions([makeEntry(1)]);
    expect(screen.getByText('player1')).toBeInTheDocument();
    expect(screen.queryByText('player2')).not.toBeInTheDocument();
  });

  it('2명이면 1등과 2등만 보여준다', () => {
    renderChampions([makeEntry(1), makeEntry(2)]);
    expect(screen.getByText('player1')).toBeInTheDocument();
    expect(screen.getByText('player2')).toBeInTheDocument();
    expect(screen.queryByText('player3')).not.toBeInTheDocument();
  });

  it('3명이면 모두 보여준다', () => {
    renderChampions([makeEntry(1), makeEntry(2), makeEntry(3)]);
    expect(screen.getByText('player1')).toBeInTheDocument();
    expect(screen.getByText('player2')).toBeInTheDocument();
    expect(screen.getByText('player3')).toBeInTheDocument();
  });

  it('섹션 제목을 보여준다', () => {
    renderChampions([makeEntry(1)]);
    expect(screen.getByText("Yesterday's Champions")).toBeInTheDocument();
  });
});

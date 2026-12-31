import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { theme } from '@/styles/theme';
import { Award } from '@/types/club';
import ClubIntroContent from './ClubIntroContent';

const invalidAwards = [
  { year: 2022, achievements: ['학기 누락'] },
  { year: 2023, semesterTerm: null, achievements: ['학기 없음'] },
  { year: 2024, semesterTerm: 'UNKNOWN', achievements: ['알 수 없는 학기'] },
] as unknown as Award[];

function renderAwards(awards: Award[]) {
  render(
    <ThemeProvider theme={theme}>
      <ClubIntroContent awards={awards} />
    </ThemeProvider>,
  );
}

it('동아리 성과에서 학기가 유효한 수상 내역만 표시한다', () => {
  renderAwards([
    { year: 2025, semesterTerm: 'FIRST', achievements: ['우수상'] },
    ...invalidAwards,
    { year: 2025, semesterTerm: 'SECOND', achievements: ['대상'] },
  ]);
  expect(screen.getByText('동아리 성과')).toBeVisible();
  expect(screen.getByText('2025 1학기')).toBeVisible();
  expect(screen.getByText('우수상')).toBeVisible();
  expect(screen.getByText('2025 2학기')).toBeVisible();
  expect(screen.getByText('대상')).toBeVisible();
  expect(screen.queryByText('2024 2학기')).not.toBeInTheDocument();
  for (const award of invalidAwards) {
    expect(screen.queryByText(award.achievements[0])).not.toBeInTheDocument();
  }
});

it('유효하지 않은 수상 내역만 있으면 성과 섹션 없이 빈 소개를 표시한다', () => {
  renderAwards(invalidAwards);
  expect(screen.queryByText('동아리 성과')).not.toBeInTheDocument();
  expect(
    screen.getByText('곧 새로운 소개가 업데이트될 예정이에요'),
  ).toBeVisible();
});

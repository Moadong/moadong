import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { getStudentOAuthUrl } from '@/apis/studentAuth';
import PrivacyPolicyPage from '@/pages/PrivacyPolicyPage/PrivacyPolicyPage';
import { theme } from '@/styles/theme';
import LoginPage from './LoginPage';

jest.mock('@/apis/studentAuth', () => ({ getStudentOAuthUrl: jest.fn() }));
jest.mock('@/assets/images/logos/moadong_name_logo.svg', () => 'logo.svg');
jest.mock('@/assets/images/icons/sns/apple_icon.svg', () => 'apple.svg');
jest.mock('@/assets/images/icons/sns/google_icon.svg', () => 'google.svg');
jest.mock('@/assets/images/icons/sns/kakao_icon.svg', () => 'kakao.svg');
jest.mock('@/components/common/Header/Header', () => () => null);
jest.mock('@/components/common/Footer/Footer', () => () => null);
jest.mock('@/components/common/WebviewTopBar/WebviewTopBar', () => () => null);

it('관리자 로그인 링크가 /admin/login을 가리킨다', () => {
  render(
    <ThemeProvider theme={theme}>
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    </ThemeProvider>,
  );

  expect(screen.getByRole('link', { name: '관리자 로그인' })).toHaveAttribute(
    'href',
    '/admin/login',
  );
});

it('로그인 전에도 개인정보 처리방침에서 학생 계정과 탈퇴 범위를 확인할 수 있다', () => {
  render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path='/login' element={<LoginPage />} />
          <Route path='/privacy-policy' element={<PrivacyPolicyPage />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );

  fireEvent.click(screen.getByRole('link', { name: '개인정보 처리방침' }));
  expect(getStudentOAuthUrl).not.toHaveBeenCalled();
  const policy = within(screen.getByRole('main'));
  expect(policy.getByText(/공고 예정일.*2027년 01월 03일/)).toBeVisible();
  expect(policy.getByText(/시행 예정일.*2027년 01월 10일/)).toBeVisible();
  expect(policy.getByText(/카카오.*Google.*Apple/)).toBeVisible();
  expect(policy.getByText('현행 개인정보 처리방침')).toBeVisible();
  expect(policy.getByText(/시행일자.*2026년 08월 21일/)).toBeVisible();
  expect(policy.getByText(/‘메뉴’.*‘회원 탈퇴’/)).toBeVisible();
  expect(policy.getByText(/Apple 계정을 삭제.*구독 목록은 유지/)).toBeVisible();
  expect(policy.getByText(/Mixpanel/)).toBeVisible();
  expect(policy.getByText(/지원서.*관리자 계정.*삭제되지/)).toBeVisible();
  expect(policy.getByRole('link', { name: '회원 탈퇴' })).toHaveAttribute(
    'href',
    '/account/delete',
  );
});

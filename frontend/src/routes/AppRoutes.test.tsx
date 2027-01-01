import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import StudentWebGate from './StudentWebGate';

jest.mock('@/pages/OpenAppPage/OpenAppPage', () => () => <div>앱 안내</div>);

function renderPath(path: string, enabled = true, webview = false) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <StudentWebGate enabled={enabled} webview={webview}>
        <div>기존 라우트</div>
      </StudentWebGate>
    </MemoryRouter>,
  );
}

it.each([
  '/',
  '/clubs',
  '/admin/login',
  '/admin/edit',
  '/callback/google',
  '/login/app',
  '/login/callback',
  '/privacy-policy',
  '/account/delete',
])('%s 경로를 유지한다', (path) => {
  renderPath(path);
  expect(screen.queryByText('기존 라우트')).not.toBeNull();
});

it.each([
  '/clubDetail/@name',
  '/club/1',
  '/application/1/2',
  '/feedback',
  '/subscriptions',
  '/login',
  '/webview/internal?path=/menu',
  '/administrator',
])('%s 직접 접근에서 본문을 마운트하지 않는다', async (path) => {
  renderPath(path);
  expect(screen.queryByText('기존 라우트')).toBeNull();
  await screen.findByText('앱 안내');
});

it.each([
  [false, false],
  [true, true],
])('전환 전 또는 앱 안에서는 기존 라우트를 사용한다', (enabled, webview) => {
  renderPath('/clubDetail/@name', enabled, webview);
  expect(screen.queryByText('기존 라우트')).not.toBeNull();
});

it('상세 공유 링크는 구독을 처리하는 앱 화면으로 연다', async () => {
  const { studentAppLink } = await import('./studentAppLink');
  expect(studentAppLink('/clubDetail/abc')).toBe(
    'moadongapp:///clubDetail/abc',
  );
  expect(studentAppLink('/application/abc/123')).toContain(
    'path=%2Fapplication%2Fabc%2F123',
  );
  expect(studentAppLink('//example.com')).toBe('moadongapp:///');
});

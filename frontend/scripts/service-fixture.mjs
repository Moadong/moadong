import assert from 'node:assert/strict';
import { build } from 'vite';
import { useLocalPretendard } from './local-pretendard.mjs';

const origin = 'http://127.0.0.1:31986';
const clubId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const form = {
  id: 'F1',
  title: '모집 지원서',
  status: 'ACTIVE',
  createdAt: '2027-03-01T00:00:00',
  editedAt: '2027-03-01T00:00:00',
};
const applicants = ['박서준', '이지우', '김다온', '김가람'].map((value, i) => ({
  id: 'A' + i,
  applicationFormId: 'F1',
  status: 'SUBMITTED',
  answers: [{ id: 1, title: '이름', value }],
  memo: '',
  createdAt: '2027-03-0' + (4 - i) + 'T00:00:00',
}));
const responses = {
  '/auth/user/find/club': { clubId },
  ['/api/club/' + clubId]: {
    club: {
      id: clubId,
      name: '테스트 동아리',
      tags: [],
      activities: [],
      images: [],
      logo: '',
      recruitmentStatus: 'RECRUITING',
    },
  },
  '/api/integration/custom-events': [],
  '/api/integration/calendar-events/hidden': [],
  '/api/integration/google/calendars': { items: [] },
  '/api/integration/notion/databases': [],
  '/api/integration/notion/pages': { items: [] },
  '/api/club/application': {
    forms: [{ semesterYear: 2027, active: true, forms: [form] }],
  },
  ['/api/club/' + clubId + '/apply/F1']: {
    ...form,
    questions: [
      {
        id: 1,
        title: '이름',
        type: 'SHORT_ANSWER',
        options: { required: true },
        items: [],
      },
    ],
  },
  '/api/club/apply/info/F1': {
    total: applicants.length,
    reviewRequired: applicants.length,
    accepted: 0,
    declined: 0,
    scheduledInterview: 0,
    applicants,
  },
  '/api/club/search/': { clubs: [], totalCount: 0 },
  '/api/promotion': { articles: [] },
  '/api/banner': { images: [] },
};

// 서비스 번들을 한 번만 메모리에 빌드한다. 외부 업로드와 실제 분석 SDK를 사용하지 않는다.
export async function buildService() {
  const { output } = await build({
    configFile: 'config/vite.config.ts',
    mode: 'regression',
    envFile: false,
    logLevel: 'error',
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(origin) },
    build: { write: false },
    plugins: [
      {
        name: 'local-events',
        enforce: 'pre',
        load(id) {
          if (id.includes('/mixpanel-browser/'))
            return 'export default new Proxy({}, {get:(_,key)=>name=>{if(key==="track")window.events.push(name)}})';
        },
      },
    ],
  });
  return new Map(
    output.map((file) => [
      '/' + file.fileName,
      file.type === 'chunk' ? file.code : file.source,
    ]),
  );
}

export async function openService(t, browser, assets, path, width, allowSave) {
  const context = await browser.newContext({
    viewport: { width, height: 850 },
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    serviceWorkers: 'block',
  });
  const errors = [],
    writes = [];
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
    assert.equal(writes.length, allowSave ? 1 : 0);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date('2027-03-08T03:00:00Z'));
  await page.addInitScript((clubId) => {
    window.events = [];
    if (location.pathname.startsWith('/admin/')) {
      localStorage.setItem('accessToken', 'test-admin');
      localStorage.setItem(
        'adminClubId',
        JSON.stringify({ state: { clubId }, version: 0 }),
      );
      localStorage.setItem('hasConsentedPersonalInfo', 'true');
    } else localStorage.setItem('studentAccessToken', 'test-student');
  }, clubId);
  await context.routeWebSocket(/.*/, (ws) => ws.close());
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url()),
      p = url.pathname;
    const method = request.method();
    if (url.origin !== origin) return route.abort();
    const reply = (data) =>
      route.fulfill({ json: { statusCode: 200, message: 'OK', data } });
    if (p.endsWith('/sse')) {
      await new Promise((resolve) => page.once('close', resolve));
      return;
    }
    if (method === 'POST' && p === '/api/integration/custom-events') {
      const body = request.postDataJSON();
      writes.push(body);
      return reply({ id: 'M1', ...body });
    }
    if (
      (method === 'GET' ||
        (method === 'POST' && p === '/auth/user/find/club')) &&
      Object.hasOwn(responses, p)
    )
      return reply(responses[p]);
    if (method === 'GET' && p.startsWith('/api/runner/leaderboard/'))
      return reply([]);
    if (method !== 'GET' || p.startsWith('/api/') || p.startsWith('/auth/')) {
      errors.push(method + ' ' + p);
      return route.abort();
    }
    if (request.resourceType() === 'document')
      return route.fulfill({
        contentType: 'text/html',
        body: assets.get('/index.html'),
      });
    if (!assets.has(p)) return route.abort();
    const contentType = p.endsWith('.js')
      ? 'text/javascript'
      : p.endsWith('.css')
        ? 'text/css'
        : p.endsWith('.svg')
          ? 'image/svg+xml'
          : undefined;
    return route.fulfill({ contentType, body: Buffer.from(assets.get(p)) });
  });
  const checkFonts = await useLocalPretendard(page);
  await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
  return { page, writes, checkFonts };
}

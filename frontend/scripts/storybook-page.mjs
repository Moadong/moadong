import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = (process.env.STORYBOOK_URL ?? 'http://localhost:6006').replace(
  /\/$/,
  '',
);
const cdn =
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/';
const stylesheet = new URL(
  import.meta.resolve('pretendard/dist/web/static/pretendard.css'),
);
// 설치된 시스템 폰트에 따라 측정이 달라지지 않도록 패키지의 웹폰트만 사용한다.
const css = readFileSync(stylesheet, 'utf8').replace(/local\([^)]+\),\s*/g, '');

export async function loadStory(page, id, ready) {
  page.setDefaultTimeout(10000);
  // 테스트 탭에서만 preview-head.html의 요청을 대체한다.
  let servedStylesheet = false;
  await page.route(cdn + '**', (route) => {
    const file = route.request().url().slice(cdn.length);
    if (file === 'pretendard.css') {
      servedStylesheet = true;
      return route.fulfill({ contentType: 'text/css', body: css });
    }
    if (!/^woff2\/Pretendard-[A-Za-z]+\.woff2$/.test(file))
      return route.abort();
    return route.fulfill({
      path: fileURLToPath(new URL(file, stylesheet)),
      contentType: 'font/woff2',
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  await page.goto(`${base}/iframe.html?id=${id}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
  await ready.waitFor({ state: 'visible' });
  if (!servedStylesheet)
    throw new Error('Storybook의 Pretendard 주소를 확인하세요. ' + id);
  // 폰트 요청이 실패해도 fonts.ready는 완료될 수 있다.
  await page.waitForFunction(async () => {
    await document.fonts.ready;
    const faces = [...document.fonts].filter(
      (face) => face.family === 'Pretendard',
    );
    if (
      faces.some((face) => face.status === 'error') ||
      !faces.some((face) => face.status === 'loaded')
    ) {
      throw new Error('Pretendard 로딩 실패. 대체 글꼴로 측정하지 않습니다.');
    }
    return true;
  });
}

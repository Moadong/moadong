import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'vite';
import svgr from 'vite-plugin-svgr';
import { inspect } from './inspect.mjs';

const origin = 'https://intro.test';
let context;
let profile;
before(async () => {
  profile = await mkdtemp(join(tmpdir(), 'intro-zoom-'));
  await mkdir(join(profile, 'Default'));
  // Chrome의 전체 페이지 확대 단계. CSS zoom과 기기 배율은 사용하지 않는다.
  const partition = { default_zoom_level: { x: Math.log(2) / Math.log(1.2) } };
  await writeFile(
    join(profile, 'Default', 'Preferences'),
    JSON.stringify({ partition }),
  );
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    viewport: { width: 375, height: 812 },
    serviceWorkers: 'block',
  });
  await context.route('**/*', (route) => route.abort());
});
after(async () => {
  await context?.close();
  if (profile) await rm(profile, { recursive: true, force: true });
});

test('검사 자체 검증 · 문서 가로 이동과 내부 잘림을 구별한다', async () => {
  const page = context.pages()[0];
  await page.setContent('<main>소개</main>');
  await assert.rejects(page.evaluate(inspect), /표준 모드/);
  await page.setContent(
    '<!doctype html><body style="margin:0"><main style="width:calc(100vw + 1px)">소개</main>',
  );
  const overflow = await page.evaluate(inspect);
  assert.equal(overflow.distance, 1);
  assert.equal(await page.evaluate(() => scrollX), 0);
  await page.setContent(
    '<!doctype html><main style="width:50px;overflow:hidden"><span style="white-space:nowrap">동아리를 소개할게요</span></main>',
  );
  const hidden = await page.evaluate(inspect);
  assert.equal(hidden.distance, 0);
  assert.deepEqual(hidden.clipped, ['SPAN']);
  await page.setContent(
    '<!doctype html><main style="width:100px;overflow:clip"><button style="width:101px">저장</button></main>',
  );
  const clippedButton = await page.evaluate(inspect);
  assert.equal(clippedButton.distance, 0);
  assert.deepEqual(clippedButton.clipped, ['BUTTON']);
});

async function serveFixture(page) {
  const result = await build({
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: 'error',
    resolve: {
      alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) },
    },
    plugins: [svgr()],
    esbuild: { jsx: 'automatic' },
    build: {
      write: false,
      rollupOptions: {
        input: fileURLToPath(new URL('./fixture.jsx', import.meta.url)),
        output: { inlineDynamicImports: true },
      },
    },
  });
  // 실제 doctype, viewport, root 구조를 유지하고 외부 사전 연결만 제거한다.
  const html = (
    await readFile(new URL('../../index.html', import.meta.url), 'utf8')
  ).replace(/<link rel="preconnect"[^>]+>/g, '');
  await page.route(origin + '/admin/club-intro*', (r) =>
    r.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.route(origin + '/**/src/index.tsx', (r) =>
    r.fulfill({ contentType: 'text/javascript', body: result.output[0].code }),
  );
  const sheet = new URL(
    import.meta.resolve('pretendard/dist/web/static/pretendard.css'),
  );
  const css = (await readFile(sheet, 'utf8')).replace(
    /local\([^)]+\),\s*/g,
    '',
  );
  const cdn =
    'https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/';
  await page.route(cdn + 'pretendard.css', (r) =>
    r.fulfill({ contentType: 'text/css', body: css }),
  );
  await page.route(cdn + 'woff2/*.woff2', (r) =>
    r.fulfill({
      path: fileURLToPath(new URL(r.request().url().slice(cdn.length), sheet)),
      contentType: 'font/woff2',
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  );
}

async function focusAndSettle(field) {
  await field.focus();
  await field.evaluate(async (el) => {
    await document.fonts.ready;
    // 앱은 좌표가 연속 두 번 안정되면 포커스를 보정한다.
    // 검사는 보정 후 움직임까지 확인하려고 직전 프레임과 좌표가 세 번 연속 같을 때까지 기다린다.
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    let last,
      stable = 0;
    for (let i = 0; i < 15 && stable < 3; i++) {
      await frame();
      const r = el.getBoundingClientRect();
      const now = [r.top, r.left, r.width, r.height, scrollY].join();
      stable = now === last ? stable + 1 : 0;
      last = now;
    }
    if (stable < 3) throw Error('입력란 위치가 안정되지 않음');
    if (el !== document.activeElement) throw Error('포커스 이탈');
    if (
      devicePixelRatio !== 2 ||
      visualViewport.scale !== 1 ||
      innerHeight !== 406 ||
      Math.abs(innerWidth - 187.5) > 0.5
    )
      throw Error('Chrome 전체 200% 확대 실패');
  });
}

test('소개 정보 수정 · 375×812 · Chrome 전체 200%', async (t) => {
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveFixture(page);
  for (const state of ['blank', 'filled']) {
    await page.goto(origin + '/admin/club-intro?' + state);
    assert.deepEqual(errors, []);
    await page.getByRole('button', { name: '저장하기' }).waitFor();
    await page.getByRole('heading', { name: '상세 정보 수정' }).waitFor();
    assert.equal(
      await page.getByRole('button', { name: /수상 내역 편집/ }).count(),
      state === 'filled' ? 3 : 1,
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      const fonts = [...document.fonts].filter(
        (f) => f.family === 'Pretendard',
      );
      if (
        !fonts.some((f) => f.status === 'loaded') ||
        fonts.some((f) => f.status === 'error')
      )
        throw Error('Pretendard 로딩 실패');
    });
    for (const name of [
      'introDescription',
      'activityDescription',
      'idealCandidate.content',
      'benefits',
    ]) {
      await t.test(state + ' ' + name, async (t) => {
        const field = page.locator('textarea[name="' + name + '"]');
        assert.equal((await field.inputValue()).length > 0, state === 'filled');
        await focusAndSettle(field);
        const metrics = await page.evaluate(inspect);
        assert.equal(metrics.viewport, 187.5);

        t.diagnostic(JSON.stringify(metrics));
        assert.equal(metrics.distance, 0);
        assert.deepEqual(metrics.clipped, []);
        assert.deepEqual(errors, []);
      });
    }
  }
  await t.test(
    'FAQ 한 줄 질문은 문서를 밀지 않고 양 끝으로 이동할 수 있다',
    async () => {
      const input = page.getByRole('textbox', { name: 'FAQ 1번 질문' });
      await focusAndSettle(input);
      const keys =
        process.platform === 'darwin'
          ? ['Meta+ArrowLeft', 'Meta+ArrowRight']
          : ['Home', 'End'];
      for (const [index, key] of keys.entries()) {
        await input.press(key);
        await input.evaluate(
          () =>
            new Promise((done) =>
              requestAnimationFrame(() => requestAnimationFrame(done)),
            ),
        );
        const state = await input.evaluate((el) => ({
          cursor: el.selectionStart,
          length: el.value.length,
          offset: el.scrollLeft,
          max: el.scrollWidth - el.clientWidth,
          documentX: scrollX,
        }));
        assert.ok(state.max > 0, '긴 질문으로 내부 이동을 검사해야 합니다.');
        assert.equal(state.documentX, 0);
        assert.equal(state.cursor, index ? state.length : 0);
        // DOM의 정수 너비 차이와 실제 입력란 내부 스크롤 간 반올림 오차.
        assert.ok(Math.abs(state.offset - (index ? state.max : 0)) <= 1);
      }
    },
  );
});

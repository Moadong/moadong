import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { inspectErrors } from './inspect.mjs';

const base = (process.env.STORYBOOK_URL ?? 'http://localhost:6006').replace(
  /\/$/,
  '',
);
const form = 'design-system-event-notice-form--long-error';
const widths = [375, 1280];
const stories = [
  ['components-common-inputfield--semantic-long-error', 1],
  ['components-common-customtextarea--semantic-long-error', 1],
  [form, 2],
];
let browser;

before(async () => {
  browser = await chromium.launch();
});
after(async () => browser?.close());

async function openStory(id, width) {
  const page = await browser.newPage({ viewport: { width, height: 812 } });
  page.setDefaultTimeout(10000);
  await page.goto(`${base}/iframe.html?id=${id}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
  await page.locator('#storybook-root [aria-invalid="true"]').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

for (const [id, count] of stories) {
  for (const width of widths) {
    test(`${id} · ${width}px`, async (t) => {
      const page = await openStory(id, width);
      try {
        const rootSize = () =>
          page.evaluate(() =>
            parseFloat(getComputedStyle(document.documentElement).fontSize),
          );
        const initialRoot = await rootSize();
        async function check(scale) {
          const rows = await page.evaluate(inspectErrors);
          assert.equal(rows.length, count, '오류 입력란 수');
          t.diagnostic(
            `${scale}: ${rows.map((x) => x.size + 'px/' + x.lines + '줄').join(', ')}`,
          );
          for (const row of rows) {
            assert.deepEqual(
              row.errors,
              [],
              `${scale} ${row.label}: ${row.errors.join(', ')}`,
            );
          }
          return rows;
        }

        const baseline = await check('기본');
        const style = await page.addStyleTag({
          content: `html { font-size: ${initialRoot * 2}px !important; }`,
        });
        assert.equal(await rootSize(), initialRoot * 2);
        await check('루트 200%');
        await style.evaluate((el) => el.remove());
        assert.equal(await rootSize(), initialRoot);

        // px 토큰은 루트 확대에 반응하지 않으므로 오류 문구 자체도 독립적으로 확대한다.
        await page.evaluate(() => {
          for (const el of document.querySelectorAll(
            '#storybook-root [id$="-helper"]',
          )) {
            el.style.fontSize =
              parseFloat(getComputedStyle(el).fontSize) * 2 + 'px';
          }
        });
        const enlarged = await check('오류 문구 200%');
        enlarged.forEach((row, i) => {
          assert.equal(row.size, 2 * baseline[i].size);
          if (width === 375) assert.ok(row.lines > 1, '정상 줄바꿈 필요');
        });
      } finally {
        await page.close();
      }
    });
  }
}

// 제품 CSS를 바꾸지 않고 현재 스토리의 한 탭에서만 과거 결함을 재현한다.
for (const width of widths) {
  test(`결함 재현 · ${width}px`, async (t) => {
    const page = await openStory(form, width);
    try {
      for (const [name, css, expected] of [
        [
          '절대 위치와 한 줄 고정',
          `
          html { font-size: 200% !important; }
          fieldset > :first-child { position: relative; }
          fieldset > :first-child [id$="-helper"] {
            position: absolute;
            left: 0;
            top: 100%;
            margin-top: 4px;
            font-size: 0.75rem;
            white-space: nowrap;
          }`,
          /겹침.*공지 내용/,
        ],
        [
          '한 줄 말줄임',
          '#storybook-root [id$="-helper"] {width:160px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
          /^가로 잘림$/,
        ],
        [
          '여러 줄 고정 높이',
          '#storybook-root [id$="-helper"] {width:200px;height:1.6em;overflow:hidden}',
          /^세로 잘림$/,
        ],
        [
          '부모에서 잘림',
          'fieldset > :first-child {max-height:100px;overflow:clip}',
          /^세로 잘림$/,
        ],
      ]) {
        await t.test(name, async () => {
          const style = await page.addStyleTag({ content: css });
          try {
            const [title] = await page.evaluate(inspectErrors);
            assert.match(title.errors.join(', '), expected);
            t.diagnostic(name + ': ' + title.errors.join(', '));
          } finally {
            await style.evaluate((el) => el.remove());
          }
        });
      }

      await t.test('겹친 버튼은 보일 때만 검출', async () => {
        const button = await page.evaluateHandle(() => {
          const helper = document.querySelector(
            '#storybook-root [id$="-helper"]',
          );
          const { left, top } = helper.getBoundingClientRect();
          const el = document.createElement('button');
          el.textContent = '겹침 확인';
          Object.assign(el.style, {
            position: 'fixed',
            left: left + 'px',
            top: top + 'px',
            pointerEvents: 'none',
          });
          document.querySelector('#storybook-root').append(el);
          return el;
        });
        try {
          const [visible] = await page.evaluate(inspectErrors);
          assert.match(visible.errors.join(', '), /겹침: 겹침 확인/);
          await button.evaluate((el) => {
            el.style.opacity = '0';
          });
          const [hidden] = await page.evaluate(inspectErrors);
          assert.deepEqual(hidden.errors, []);
        } finally {
          await button.evaluate((el) => el.remove());
        }
      });

      await t.test('내용이 제목의 오류 설명을 참조하면 실패', async () => {
        await page.locator('fieldset textarea').evaluate((content) => {
          const title = content.form.querySelector('input');
          content.setAttribute('aria-describedby', title.id + '-helper');
        });
        await assert.rejects(
          page.evaluate(inspectErrors),
          /공지 내용 오류 설명 연결 누락/,
        );
      });
    } finally {
      await page.close();
    }
  });
}

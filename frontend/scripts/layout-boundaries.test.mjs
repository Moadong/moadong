// npm run storybook 실행 후 npm run test:layout. 별도 서버는 STORYBOOK_URL로 지정한다.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const base = process.env.STORYBOOK_URL ?? 'http://localhost:6006';
const info = 'admin-clubinfoedittab--default';
const calendar = 'admin-calendar-addeventsheet--default';
const apply = 'components-common-fixedbottombuttonarea--apply';
let browser;

before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

async function openStory(t, story, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  t.after(() => page.close());
  page.setDefaultTimeout(10000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`${base}/iframe.html?id=${story}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
  return page;
}

async function checkButton(page, story, width, radius, height) {
  const name = story === apply ? '지원하기' : '저장하기';
  const button = page.getByRole('button', { name, exact: true });
  await button.waitFor({ state: 'visible' });
  const actual = await button.evaluate((el) => ({
    radius: getComputedStyle(el).borderRadius,
    height: el.offsetHeight,
    width: el.offsetWidth,
    position: getComputedStyle(el.parentElement).position,
    areaHeight: el.parentElement.offsetHeight,
  }));
  assert.equal(actual.radius, `${radius}px`, `${width}px 반경`);
  assert.equal(actual.height, height, `${width}px 높이`);
  if (story === info && width === 701) {
    assert.equal(actual.width, 135, 'PC 기본 정보 저장 버튼 너비');
  } else if (story !== calendar) {
    assert.equal(actual.position, width <= 700 ? 'fixed' : 'sticky');
    if (width <= 700) {
      assert.equal(actual.areaHeight, 80, `${width}px 고정 영역 높이`);
    }
  }
}

// 구현의 BREAKPOINT나 토큰을 참조하면 경계값 자체가 바뀌는 회귀를 놓친다.
const infoCases = [
  [500, 10, 50],
  [501, 14, 50],
  [700, 14, 50],
  [701, 10, 42],
];

for (const [story, cases] of [
  [info, infoCases],
  [
    calendar,
    [
      [500, 10, 52],
      [501, 14, 52],
    ],
  ],
  [
    apply,
    [
      [500, 14, 50],
      [501, 14, 50],
      [700, 14, 50],
      [701, 14, 60],
    ],
  ],
]) {
  for (const [width, radius, height] of cases) {
    test(`${story} · ${width}px 버튼 규격`, async (t) => {
      const page = await openStory(t, story, width);
      await checkButton(page, story, width, radius, height);
    });
  }
}

test('기본 정보 수정에서 창을 넓혔다 줄이면 저장 버튼도 원래 규격으로 돌아온다', async (t) => {
  const page = await openStory(t, info, 500);
  for (const [width, radius, height] of [
    ...infoCases,
    ...infoCases.slice(0, -1).reverse(),
  ]) {
    await page.setViewportSize({ width, height: 900 });
    // useDevice의 resize 처리로 모바일·PC 폼이 교체된 뒤 측정한다.
    await page
      .getByRole('heading', {
        name: '기본 정보 수정',
        level: width <= 700 ? 1 : 2,
      })
      .waitFor();
    await checkButton(page, info, width, radius, height);
  }
});

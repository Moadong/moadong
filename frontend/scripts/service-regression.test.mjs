import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { buildService, openService } from './service-fixture.mjs';

let browser, assets;
before(async () => {
  assets = await buildService();
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => browser?.close());

const open = (t, path, width, allowSave = false) =>
  openService(t, browser, assets, path, width, allowSave);
const button = (page, name) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const applicants = '/admin/applicants-list/F1';
const title = '운영진 회의';

async function calendar(t, width, allowSave = false) {
  const ctx = await open(t, '/admin/calendar-sync', width, allowSave);
  const { page } = ctx;
  await button(page, '3월 8일 (월) 일정').click();
  await page.getByText('일정을 추가하세요', { exact: true }).click();
  const input = page.getByPlaceholder('제목', { exact: true });
  await input.fill(title);
  return { ...ctx, input };
}

async function closeRecurrence(t, width, allowSave = false) {
  const ctx = await calendar(t, width, allowSave);
  const { page, input } = ctx;
  await page.getByRole('tab', { name: '반복' }).click();
  const monday = button(page, '월');
  if ((await monday.getAttribute('aria-pressed')) !== 'true')
    await monday.click();
  const weekly = button(page, /^매주/);
  await weekly.click();
  const list = page.getByRole('listbox');
  await list.waitFor();
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'hidden' });
  assert(await input.isVisible(), '반복 목록과 함께 일정 입력창이 닫힘');
  assert.equal(await input.inputValue(), title);
  assert.equal(await monday.getAttribute('aria-pressed'), 'true');
  assert(await button(page, /2027년 3월 8일/).isVisible());
  assert(await weekly.evaluate((n) => n === document.activeElement));
  return ctx;
}

test('C01 Escape는 반복 목록만 닫고 입력과 초점을 보존한다', async (t) => {
  await closeRecurrence(t, 375);
});
test('C05 목록을 닫은 뒤 주간 일정을 한 번 저장한다', async (t) => {
  const { page, input, writes } = await closeRecurrence(t, 1280, true);
  await button(page, '저장하기').click();
  await input.waitFor({ state: 'hidden' });
  assert.deepEqual(writes, [
    {
      title,
      color: 'PINK',
      eventType: 'RECURRING',
      start: '2027-03-08',
      recurrence: { frequency: 'WEEKLY', weekdays: [1] },
    },
  ]);
});

for (const width of [375, 701]) {
  test(
    'E01 검색 결과가 없을 때 지원서 생성을 유도하지 않는다 ' + width,
    async (t) => {
      const { page } = await open(t, applicants, width);
      await page.getByText('김가람', { exact: true }).waitFor();
      await page
        .getByRole('textbox', { name: '지원자 검색창' })
        .fill('없는이름');
      await page
        .getByText('김가람', { exact: true })
        .waitFor({ state: 'hidden' });
      assert.doesNotMatch(
        await page.locator('body').innerText(),
        /지원서 만들기|지원서를 등록해주세요/,
      );
      assert.deepEqual(await page.getByRole('status').allTextContents(), [
        '검색 결과가 없어요',
      ]);
      assert.equal(await button(page, '검색어 지우기').count(), 1);
      assert.equal(await page.locator('tbody tr').count(), 0);
    },
  );
}
for (const width of [375, 1280]) {
  test(
    'E03 ' + width + 'px 필터 해제 후 초점을 복원하고 폼과 이름순을 유지한다',
    async (t) => {
      const { page } = await open(
        t,
        applicants + '?sort=name&filter=INTERVIEW_SCHEDULED',
        width,
      );
      await page
        .getByText('조건에 맞는 지원자가 없어요', { exact: true })
        .waitFor();
      await button(page, '필터 해제').press('Enter');
      await page.waitForURL('**/F1?sort=name');
      await page.getByText('김가람', { exact: true }).waitFor();
      const target =
        width === 375
          ? button(page, '전체')
          : page.getByRole('textbox', { name: '지원자 검색창' });
      assert(await target.evaluate((el) => el === document.activeElement));
      if (width === 375) return;
      const rows = await page.locator('tbody tr').allInnerTexts();
      assert.equal(rows.length, 4);
      ['김가람', '김다온', '박서준', '이지우'].forEach((name, index) =>
        assert(rows[index].includes(name), rows.join(' / ')),
      );
    },
  );
}

test('S05·S06·S09 PC 지원자 검색은 제출 없이 필터링하고 키보드로 검색어만 지운다', async (t) => {
  const path = applicants + '?sort=name&filter=SUBMITTED';
  const { page, checkFonts } = await open(t, path, 1280);
  const field = page.getByRole('textbox', { name: '지원자 검색창' });
  const rows = page.locator('tbody tr');
  await page.getByText('김가람', { exact: true }).waitFor();
  await checkFonts();
  const sort = await page.getByText('이름순', { exact: true }).boundingBox();
  const input = await field.boundingBox();
  assert(
    input.y < sort.y + sort.height && sort.y < input.y + input.height,
    '넓은 화면에서 정렬과 검색창이 같은 줄에 있어야 합니다.',
  );
  await page.evaluate(() => {
    window.submits = 0;
    document.addEventListener('submit', () => window.submits++, true);
  });
  await field.fill('김가람');
  await page.getByText('박서준', { exact: true }).waitFor({ state: 'hidden' });
  assert.equal(await rows.count(), 1);
  assert.match(await rows.innerText(), /김가람/);
  assert.equal(new URL(page.url()).searchParams.get('q'), '김가람');
  await field.press('Enter');
  assert.equal(await page.evaluate(() => window.submits), 0);
  assert(await field.evaluate((n) => n === document.activeElement));
  await page.keyboard.press('Tab');
  const clear = button(page, '검색어 지우기');
  assert(await clear.evaluate((n) => n === document.activeElement));
  await page.keyboard.press('Enter');
  await page.getByText('박서준', { exact: true }).waitFor();
  assert.equal(await rows.count(), 4);
  assert.equal(await field.inputValue(), '');
  assert(await field.evaluate((n) => n === document.activeElement));
  assert.equal(await page.evaluate(() => window.submits), 0);
  assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, path);
});

for (const [route, label] of [
  ['/', '동아리 검색창'],
  [applicants, '지원자 검색창'],
]) {
  test(
    'S08 701px ' + label + '에서 입력, 지우기, 돋보기가 겹치지 않는다',
    async (t) => {
      const { page, checkFonts } = await open(t, route, 701);
      const field = page.getByRole('textbox', { name: label });
      await field.waitFor({ state: 'attached' });
      await checkFonts();
      assert(
        await field.evaluate((n) => n.getBoundingClientRect().width > 0),
        '검색어 입력 전 입력 폭이 0입니다.',
      );
      await field.fill('별빛'.repeat(20));
      const clear = button(page, '검색어 지우기');
      assert.equal(await clear.count(), 1);
      await clear.click({ trial: true });
      const input = await field.boundingBox(),
        reset = await clear.boundingBox();
      const container = field.locator('..');
      const submit = button(container, '검색');
      const isHome = route === '/';
      assert.equal(await submit.count(), isHome ? 1 : 0);
      if (isHome) assert.equal(await submit.getAttribute('type'), 'submit');
      const icon = await (
        isHome ? submit : container.locator('svg[aria-hidden="true"]')
      ).boundingBox();
      const box = await container.boundingBox();
      assert(input.width > 0 && reset.width >= 32 && reset.height >= 32);
      assert(
        input.x + input.width <= reset.x + 1 &&
          reset.x + reset.width <= icon.x + 1,
      );
      assert.equal(box.height, 40);
      assert(
        box.x >= 0 &&
          box.x + box.width <= 702 &&
          icon.x + icon.width <= box.x + box.width + 1,
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    },
  );
}

test('M05 첫 Enter는 연동 해제를 취소하고 일정 초안으로 돌아간다', async (t) => {
  const { page, input } = await calendar(t, 375);
  const trigger = button(page, '일정 연동 해제');
  await trigger.click();
  await button(page, '취소').waitFor();
  await page.keyboard.press('Enter');
  await button(page, '취소').waitFor({ state: 'hidden' });
  assert.equal(await input.inputValue(), title);
  assert(await trigger.evaluate((n) => n === document.activeElement));
  assert(
    await page.evaluate(
      () =>
        window.events.filter((n) => n === 'Calendar Unlink Canceled').length ===
        1,
    ),
  );
  assert.match(await page.locator('body').innerText(), /2027년 03월/);
  const selected = await button(page, '8')
    .locator('span')
    .evaluate((n) => getComputedStyle(n).backgroundColor);
  assert.equal(selected, 'rgb(255, 125, 164)');
});

for (const [danger, width] of [
  ['삭제', 375],
  ['연동 해제', 1280],
]) {
  test(
    'M08 ' + danger + ' 확인창의 위험 색상과 두 초점선이 보인다',
    async (t) => {
      const cal = danger === '연동 해제';
      const { page } = cal
        ? await calendar(t, width)
        : await open(t, '/feedback/write', width);
      if (!cal) {
        await page.getByText('신규 기능 요청하기').first().click();
        await page
          .locator('textarea')
          .fill('검색 결과를 지우고 다시 찾고 싶어요.');
      }
      await button(page, cal ? '일정 연동 해제' : '뒤로가기').click();
      await button(page, '취소').waitFor();
      for (const [key, name] of [
        ['Tab', danger],
        ['Shift+Tab', '취소'],
      ]) {
        await page.keyboard.press(key);
        const action = button(page, name);
        await action.waitFor();
        const ui = await action.evaluate((n) => {
          const dialog = n.closest('[role=dialog]'),
            r = n.getBoundingClientRect(),
            box = dialog.getBoundingClientRect();
          const css = getComputedStyle(n),
            parent = getComputedStyle(dialog);
          let clipped = false;
          for (let p = n.parentElement; p; p = p.parentElement) {
            const b = p.getBoundingClientRect(),
              s = getComputedStyle(p);
            if (
              (s.overflowX !== 'visible' &&
                (r.left - 4 < b.left || r.right + 4 > b.right)) ||
              (s.overflowY !== 'visible' &&
                (r.top - 4 < b.top || r.bottom + 4 > b.bottom))
            )
              clipped = true;
          }
          return {
            focus: n.matches(':focus-visible'),
            clipped,
            line: [css.outlineStyle, css.outlineWidth, css.outlineOffset],
            color: css.color,
            background: css.backgroundColor,
            height: r.height,
            width: box.width,
            radius: parent.borderRadius,
            inside: box.left >= 0 && box.right <= innerWidth,
          };
        });
        assert(ui.focus && !ui.clipped && ui.inside, JSON.stringify(ui));
        assert.deepEqual(ui.line, ['solid', '2px', '2px']);
        assert(ui.height >= 44 && ui.width === 280 && ui.radius === '14px');
        if (name === danger) {
          assert.equal(ui.color, 'rgb(180, 35, 24)');
          assert.equal(ui.background, 'rgb(255, 255, 255)');
        }
      }
    },
  );
}

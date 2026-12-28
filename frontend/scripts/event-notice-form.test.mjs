import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { loadStory } from './storybook-page.mjs';

let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => browser?.close());

for (const width of [375, 1280]) {
  for (const state of ['default', 'long-error', 'saving']) {
    test(`행사 공지 폼 · ${width}px · ${state}`, async (t) => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      t.after(() => page.close());
      const title = page.getByRole('textbox', { name: '공지 제목' });
      const body = page.getByRole('textbox', { name: '공지 내용' });
      const save = page.getByRole('button', {
        name: state === 'saving' ? '저장 중…' : '저장하기',
        exact: true,
      });
      await loadStory(page, `design-system-event-notice-form--${state}`, save);

      const [first, second] = await page.locator('form fieldset > *').all();
      const a = await first.boundingBox();
      const b = await second.boundingBox();
      const footer = await page.locator('form footer').boundingBox();
      assert.equal(b.y - a.y - a.height, 16);
      assert.ok(footer.y >= b.y + b.height);
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      );
      const button = await save.boundingBox();
      assert.equal(button.height, 42);
      assert.equal(button.width, width === 375 ? footer.width : 135);
      for (const control of [title, body, save]) {
        assert.equal(await control.isDisabled(), state === 'saving');
      }
      for (const input of [title, body]) {
        assert.equal(
          (await input.getAttribute('aria-invalid')) === 'true',
          state === 'long-error',
        );
      }
      if (state !== 'default') return;

      await save.click();
      assert.ok(await title.evaluate((el) => el === document.activeElement));
      assert.equal(await title.getAttribute('aria-invalid'), 'true');
      await title.fill('가'.repeat(51));
      assert.equal((await title.inputValue()).length, 50);
      assert.notEqual(await title.getAttribute('aria-invalid'), 'true');
      assert.equal(await body.getAttribute('aria-invalid'), 'true');
      await title.press('Enter');
      assert.ok(await body.evaluate((el) => el === document.activeElement));
      await body.fill('나'.repeat(201));
      assert.notEqual(await body.getAttribute('aria-invalid'), 'true');
      assert.equal((await body.inputValue()).length, 200);
      await page.getByText(/200\s*\/\s*200/).waitFor();
      await title.press('Enter');
      await page.getByText('저장 중… · 실행 1회').waitFor();
      for (const control of [title, body, page.locator('footer button')]) {
        assert.ok(await control.isDisabled());
      }
      await page.locator('form').evaluate((form) => form.requestSubmit());
      await page.getByText('모의 저장 완료 · 실행 1회').waitFor();
      assert.ok(await save.isEnabled());
    });
  }
}

// npm run storybook 실행 후 node --test scripts/button-motion.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const base = process.env.STORYBOOK_URL ?? 'http://localhost:6006';
let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

async function openButton(t) {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  t.after(() => page.close());
  await page.goto(
    `${base}/iframe.html?id=components-common-button--motion-comparison&viewMode=story`,
  );
  const button = page.getByRole('button', { name: '저장하기' }).last();
  await button.waitFor({ timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  await button.evaluate((el) => {
    el.addEventListener('click', () => {
      el.dataset.clicks = String(Number(el.dataset.clicks ?? 0) + 1);
    });
  });
  return { page, button };
}

test('상하좌우 가장자리에서 눌러도 클릭 영역은 줄지 않고 밖에서 놓으면 취소된다', async (t) => {
  const { page, button } = await openButton(t);
  const box = await button.boundingBox();
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  for (const [x, y] of [
    [box.x + 0.5, centerY],
    [box.x + box.width - 0.5, centerY],
    [centerX, box.y + 0.5],
    [centerX, box.y + box.height - 0.5],
  ]) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(150);
    const held = await button.boundingBox();
    assert.equal(held.width, box.width);
    assert.equal(held.height, box.height);
    const faceWidth = await button.evaluate(
      (el) => el.firstElementChild.getBoundingClientRect().width,
    );
    assert.ok(Math.abs(faceWidth / box.width - 0.98) < 0.001);
    await page.mouse.up();
  }
  assert.equal(await button.getAttribute('data-clicks'), '4');
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 10, centerY);
  await page.mouse.up();
  assert.equal(await button.getAttribute('data-clicks'), '4');
});

test('키보드와 모션 감소 환경에서는 크기 변화 없이 누름 색상만 즉시 표시한다', async (t) => {
  const { page, button } = await openButton(t);
  const appearance = () =>
    button.evaluate((el) => {
      const style = getComputedStyle(el.firstElementChild);
      return {
        color: style.backgroundColor,
        scale: new DOMMatrix(
          style.transform === 'none' ? undefined : style.transform,
        ).a,
        duration: style.transitionDuration,
      };
    });
  await page.keyboard.press('Tab');
  await button.focus();
  const initial = await appearance();
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.down(key);
    const pressed = await appearance();
    assert.notEqual(pressed.color, initial.color, key);
    assert.equal(pressed.scale, 1);
    assert.equal(pressed.duration, '0s');
    await page.keyboard.up(key);
    assert.deepEqual(await appearance(), initial);
  }
  assert.equal(await button.getAttribute('data-clicks'), '2');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button.hover();
  const hover = await appearance();
  await page.mouse.down();
  const reduced = await appearance();
  assert.notEqual(reduced.color, hover.color);
  assert.equal(reduced.scale, 1);
  assert.equal(reduced.duration, '0s');
  await page.mouse.up();
  assert.deepEqual(await appearance(), hover);
});

test(':active 없이 터치해도 축소와 색상 변경이 나타나고 종료·취소 후 복귀한다', async (t) => {
  const { page, button } = await openButton(t);
  const face = button.locator('span').first();
  const initial = await face.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  for (const end of ['touchend', 'touchcancel']) {
    await button.dispatchEvent('touchstart');
    assert.equal(await button.evaluate((el) => el.matches(':active')), false);
    await page.waitForFunction(
      ({ el, initial }) => {
        const style = getComputedStyle(el);
        return (
          style.backgroundColor !== initial &&
          style.transform !== 'none' &&
          Math.abs(new DOMMatrix(style.transform).a - 0.98) < 0.001
        );
      },
      { el: await face.elementHandle(), initial },
      { timeout: 2000 },
    );
    await button.dispatchEvent(end);
    await page.waitForFunction(
      ({ el, initial }) => {
        const style = getComputedStyle(el);
        return style.backgroundColor === initial && style.transform === 'none';
      },
      { el: await face.elementHandle(), initial },
      { timeout: 2000 },
    );
  }
  assert.equal(await button.getAttribute('data-clicks'), null);
});

test('기본 버튼과 모션 버튼은 같은 여백과 배경 변수로 꾸밀 수 있다', async (t) => {
  const { page } = await openButton(t);
  const buttons = page.getByRole('button', { name: '저장하기' });
  assert.equal(await buttons.count(), 2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const button of await buttons.all()) {
    const actual = await button.evaluate((el) => {
      el.style.setProperty('--button-padding', '4px 20px');
      el.style.setProperty('--button-background', 'rgb(30, 60, 90)');
      const surface = el.firstElementChild ?? el;
      const style = getComputedStyle(surface);
      return [style.padding, style.backgroundColor];
    });
    assert.deepEqual(actual, ['4px 20px', 'rgb(30, 60, 90)']);
  }
});

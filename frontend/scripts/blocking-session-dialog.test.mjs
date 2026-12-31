import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

let browser;
let fixture;
before(async () => {
  const src = fileURLToPath(new URL('../src', import.meta.url));
  const result = await build({
    alias: { '@': src },
    stdin: {
      resolveDir: src,
      loader: 'tsx',
      contents: `
        import {createRoot} from 'react-dom/client';
        import {flushSync} from 'react-dom';
        import Modal from '@/components/common/Modal/Modal';
        import BlockingSessionDialog from '@/components/common/BlockingSessionDialog/BlockingSessionDialog';
        const root = createRoot(document.getElementById('root'));
        const layer = id => <BlockingSessionDialog titleId={id}>
          <h2 id={id}>{id}</h2><button>{id} 확인</button><button>{id} 취소</button>
        </BlockingSessionDialog>;
        window.renderLayers = (first, second, modal) => flushSync(() => root.render(<>
          <input />
          {modal && <Modal isOpen onClose={() => window.renderLayers(false,false,false)}><button>일반</button></Modal>}
          {first && layer('first')}
          {second && layer('second')}
        </>));
        window.renderLayers(false,false,false);
      `,
    },
    jsx: 'automatic',
    bundle: true,
    write: false,
  });
  fixture = result.outputFiles[0].text;
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => browser?.close());

async function setup(t, fallback = false) {
  const p = await browser.newPage();
  t.after(() => p.close());
  await p.route('**/*', (r) => r.abort());
  await p.setContent(
    '<!doctype html><div id="root"></div><div id="modal-root"></div>',
  );
  if (fallback)
    await p.evaluate(() => {
      HTMLDialogElement.prototype.showModal = undefined;
    });
  await p.addScriptTag({ content: fixture });
  await p.locator('input').focus();
  const render = (...args) =>
    p.evaluate((values) => window.renderLayers(...values), args);
  const active = () => p.evaluate(() => document.activeElement.textContent);
  return { p, render, active };
}

for (const fallback of [false, true]) {
  const mode = fallback ? '대체' : '네이티브';
  test(
    mode + ' 안내는 연속 Esc와 Tab을 아래 일반 모달에 전달하지 않는다',
    async (t) => {
      const { p, render, active } = await setup(t, fallback);
      await render(false, false, true);
      const normal = p.getByText('일반', { exact: true });
      await normal.focus();
      await render(true, false, true);
      for (let i = 0; i < 10; i++) await p.keyboard.press('Escape');
      assert.equal(await p.locator('dialog[open]').count(), 1);
      assert.equal(await normal.count(), 1);
      await p.keyboard.press('Tab');
      assert.equal(await active(), 'first 취소');
      await p.keyboard.press('Shift+Tab');
      assert.equal(await active(), 'first 확인');
      await render(false, false, true);
      assert.equal(await active(), '일반');
      await p.keyboard.press('Escape');
      await normal.waitFor({ state: 'detached', timeout: 1500 });
    },
  );
  for (const lowerFirst of [true, false]) {
    test(
      mode +
        ' 중첩 시 ' +
        (lowerFirst ? '아래' : '위') +
        ' 안내부터 닫아도 최초 편집기로 돌아간다',
      async (t) => {
        const { p, render, active } = await setup(t, fallback);
        await render(true, false);
        await p.getByText('first 취소').focus();
        await render(true, true);
        await render(!lowerFirst, lowerFirst);
        assert.equal(await active(), lowerFirst ? 'second 확인' : 'first 취소');
        await render(false, false);
        assert.equal(
          await p.evaluate(() => document.activeElement.tagName),
          'INPUT',
        );
      },
    );
  }
}

test('closedby 없이도 Esc 길게 누르기와 재시도 버튼 비활성화 중 키 입력을 차단한다', async (t) => {
  const { p, render } = await setup(t);
  await render(true, false);
  const d = p.locator('dialog');
  assert.equal(await d.getAttribute('closedby'), 'none');
  await d.evaluate((el) => el.removeAttribute('closedby'));
  for (let i = 0; i < 10; i++) await p.keyboard.down('Escape');
  await p.keyboard.up('Escape');
  assert.equal(await d.evaluate((el) => el.matches(':modal')), true);
  await d.evaluate((el) =>
    el.querySelectorAll('button').forEach((button) => {
      button.disabled = true;
    }),
  );
  await p.keyboard.press('Escape');
  await p.keyboard.press('Tab');
  assert.equal(
    await d.evaluate(
      (el) => el === document.activeElement && el.matches(':modal'),
    ),
    true,
  );
});

test('복귀할 입력란이 사라지면 분리된 노드에 포커스를 요청하지 않는다', async (t) => {
  const { p, render } = await setup(t);
  await render(true, false);
  await p.locator('input').evaluate((el) => {
    window.restoreCalls = 0;
    el.focus = () => window.restoreCalls++;
    el.remove();
  });
  await render(false, false);
  assert.equal(await p.evaluate(() => window.restoreCalls), 0);
  assert.equal(await p.locator('dialog').count(), 0);
});

for (const fallback of [false, true]) {
  test(
    (fallback ? '대체' : '네이티브') +
      ' 안내가 사라져도 누르고 있던 Esc는 일반 모달을 닫지 않는다',
    async (t) => {
      const { p, render } = await setup(t, fallback);
      await render(false, false, true);
      const normal = p.getByText('일반', { exact: true });
      await normal.focus();
      await render(true, false, true);
      await p.keyboard.down('Escape');
      await render(false, false, true);
      for (let i = 0; i < 3; i++) await p.keyboard.down('Escape');
      await p.keyboard.up('Escape');
      assert.equal(await normal.isVisible(), true);
      await p.keyboard.press('Escape');
      await normal.waitFor({ state: 'detached', timeout: 1500 });
    },
  );
}

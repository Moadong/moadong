import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// Chrome 대신 마지막 테스트만 바꾼 파일을 실행해 실제 Node 종료 코드와 TAP 출력을 검사한다.
const runner = fileURLToPath(
  new URL('./admin-refresh-run.mjs', import.meta.url),
);
const cases = `
  import { test } from 'node:test';
  for (let i = 1; i <= 50; i++) test('case ' + i, () => {});
`;

for (const [name, last, pass = false] of [
  ['51건 통과', "test('last', () => {});", true],
  ['52건 통과', "test('extra', () => {}); test('last', () => {});", true],
  ['검사 미등록', null],
  ['50건만 실행', ''],
  ['실패', "test('last', () => { throw Error('failed'); });"],
  ['건너뜀', "test.skip('last', () => {});"],
  ['미구현', "test.todo('last');"],
  [
    '취소',
    `
      const controller = new AbortController();
      test('last', { signal: controller.signal }, () => {
        // Node 24의 --test는 기본 취소 사유인 DOMException을 일반 실패로 집계한다.
        setImmediate(() => controller.abort(new Error('cancelled')));
        return new Promise(() => {});
      });
    `,
  ],
  [
    '시간 초과',
    "test('last', { timeout: 10 }, () => new Promise(r => setTimeout(r, 100)));",
  ],
]) {
  test('관리자 갱신 검사 실행 결과 - ' + name, (t) => {
    const cwd = mkdtempSync(join(tmpdir(), 'admin-refresh-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    mkdirSync(join(cwd, 'scripts'));
    writeFileSync(
      join(cwd, 'scripts/admin-refresh-handoff.test.mjs'),
      last === null ? '' : cases + last,
    );
    const result = spawnSync(process.execPath, [runner], {
      cwd,
      encoding: 'utf8',
      timeout: 10000,
      env: { ...process.env, NODE_TEST_CONTEXT: undefined },
    });
    assert.ifError(result.error);
    assert.match(result.stdout, /^TAP version 13/m);
    assert.equal(result.status, pass ? 0 : 1, result.stderr);
    if (name === '취소') {
      assert.match(result.stdout, /^# cancelled 1$/m);
      assert.match(result.stdout, /^# fail 0$/m);
    }
  });
}

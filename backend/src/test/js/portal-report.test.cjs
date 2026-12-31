const { test } = require('node:test');
const assert = require('node:assert/strict');
const { evaluateReport } = require('./portal-report.cjs');

const suite = 'src/test/js/portal-info.test.cjs';
const report = [
  'TAP version 13', 'ok 1 - first', 'ok 2 - second', '1..2',
  '# tests 2', '# suites 0', '# pass 2', '# fail 0', '# cancelled 0',
  '# skipped 0', '# todo 0', '# duration_ms 42.5', ''
].join('\n');

test('집계 전 일반 로그를 무시하고 성공 건수를 요약한다', () => {
  const result = evaluateReport('# skipped 3\n' + report, 0, suite);
  assert.equal(result.error, null);
  assert.match(result.summary, /\| 2 \| 2 \| 0 \| 0 \| 0 \| 0 \|/);
});

for (const key of ['skipped', 'todo', 'cancelled', 'fail']) {
  test(key + ' 0 로그가 실제 실패를 가리지 않는다', () => {
    const tap = '# ' + key + ' 0\n' + report.replace('# pass 2', '# pass 1').replace('# ' + key + ' 0', '# ' + key + ' 1');
    assert.ok(evaluateReport(tap, 0, suite).error);
  });
}

for (const [reason, tap] of [
  ['빈 출력', ''],
  ['테스트 없음', report.replace('# tests 2', '# tests 0').replace('# pass 2', '# pass 0')],
  ['성공 수 불일치', report.replace('# pass 2', '# pass 1')],
  ['누락된 최종 집계', '# skipped 0\n' + report.replace('# skipped 0\n', '')],
  ['중복 집계', report.replace('# todo 0', '# todo 0\n# todo 0')],
  ['잘린 결과', report.split('# duration_ms')[0]],
  ['숫자 오류', report.replace('# tests 2', '# tests 2x')]
]) {
  test(reason + ' 처리', () => assert.ok(evaluateReport(tap, 0, suite).error));
}

test('성공 집계가 있어도 프로세스 실패를 무시하지 않는다', () => {
  assert.ok(evaluateReport(report, 1, suite).error);
});

const single = report.replace('ok 1 - first\nok 2 - second', 'ok 1 - first')
  .replace('1..2', '1..1').replace('# tests 2', '# tests 1').replace('# pass 2', '# pass 1');

for (const [argument, reported] of [
  [suite, suite],
  ['other/renamed.test.cjs', 'other/renamed.test.cjs'],
  ['./other/new test.cjs', 'other/new test.cjs']
]) {
  test('빈 파일의 성공 기록을 실제 테스트로 집계하지 않는다 — ' + argument, () => {
    const empty = single.replace('ok 1 - first', 'ok 1 - ' + reported);
    const result = evaluateReport(empty, 0, argument);
    assert.ok(result.error);
    assert.match(result.summary, /\| 0 \| 0 \| 0 \| 0 \| 0 \| 0 \|/);
  });
}

for (const argument of [undefined, '', '   ']) {
  test('검사 파일 경로가 유효하지 않으면 실패한다 — ' + JSON.stringify(argument), () => {
    assert.match(evaluateReport(report, 0, argument).error, /경로/);
  });
}

test('경로 변경 후 실제 테스트 한 건이 통과하면 성공이다', () => {
  assert.equal(evaluateReport(single, 0, 'other/renamed.test.cjs').error, null);
});

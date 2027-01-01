import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkChromeReport } from './chrome-report.mjs';

const checkDialogReport = (tap, status) => checkChromeReport(tap, status, 10);

function report(n = 10) {
  const cases = Array.from(
    { length: n },
    (_, i) => `ok ${i + 1} - case ${i + 1}`,
  );
  return [
    'TAP version 13',
    ...cases,
    `1..${n}`,
    `# tests ${n}`,
    '# suites 0',
    `# pass ${n}`,
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 123.45',
  ].join('\n');
}

test('기존 10건과 추가된 검사까지 모두 통과해야 한다', () => {
  assert.equal(checkDialogReport(report(), 0), 10);
  assert.equal(checkDialogReport(report(11).replaceAll('\n', '\r\n'), 0), 11);
});

test('최소 건수를 누락하거나 잘못 지정하면 실패한다', () => {
  for (const minimum of [undefined, 0, -1, 1.5, '38']) {
    assert.throws(() => checkChromeReport(report(), 0, minimum));
  }
});

const tap = report();
for (const [name, output, status = 0] of [
  ['Chrome 실행 실패', tap, 1],
  ['프로세스 강제 종료', tap, null],
  ['출력 없음', ''],
  ['등록된 검사 없음', report(0)],
  ['파일만 통과', report(1)],
  ['기존 검사 일부 누락', report(9)],
  ['계획 불일치', tap.replace('1..10', '1..11')],
  ['개별 결과 누락', tap.replace('ok 5 - case 5', '')],
  ['결과 번호 중복', tap.replace('ok 5 -', 'ok 4 -')],
  ['실패 결과', tap.replace('ok 1 -', 'not ok 1 -')],
  ['통과 수 불일치', tap.replace('# pass 10', '# pass 9')],
  ['집계 중복', tap.replace('# fail 0', '# fail 0\n# fail 0')],
  ['집계 누락', tap.replace('# todo 0', '')],
  ['출력 중단', tap.split('# duration_ms')[0]],
  ...['fail', 'cancelled', 'skipped', 'todo'].map((key) => [
    key,
    tap.replace(`# ${key} 0`, `# ${key} 1`),
  ]),
]) {
  test(name + ' 시 실패한다', () => {
    assert.throws(() => checkDialogReport(output, status));
  });
}

test('테스트의 진단 로그와 YAML 메타데이터는 결과와 구별한다', () => {
  const logged = tap.replace(
    'ok 1 - case 1',
    [
      '# Subtest: case 1',
      '# skipped 2',
      '# Bail out! example',
      '# not ok 1 - example',
      'ok 1 - case 1',
      '  ---',
      '  duration_ms: 2.1',
      '  type: test',
      '  ...',
    ].join('\n'),
  );
  assert.equal(checkDialogReport(logged, 0), 10);
});

for (const [name, output] of [
  ['헤더 누락', tap.replace('TAP version 13\n', '')],
  ['잘못된 버전', tap.replace('version 13', 'version 12')],
  ['중복 헤더', 'TAP version 13\n' + tap],
  ['계획 중복', tap.replace('1..10', '1..10\n1..10')],
  ['계획 뒤 추가 성공', tap.replace('1..10', '1..10\nok 11 - extra')],
  ['계획 뒤 추가 실패', tap.replace('1..10', '1..10\nnot ok 11 - extra')],
  ['중단 선언', tap.replace('1..10', 'Bail out! stopped\n1..10')],
  ['빈 이름', tap.replace('case 1\n', '  \n')],
  ['SKIP 표시', tap.replace('case 1\n', 'case 1 # SKIP\n')],
  ['TODO 표시', tap.replace('case 1\n', 'case 1 # todo later\n')],
  ['suite 집계 누락', tap.replace('# suites 0\n', '')],
  ['suite 구조 변경', tap.replace('# suites 0', '# suites 1')],
  ['중첩 결과', tap.replace('1..10', '    ok 1 - nested\n1..10')],
  ['소요 시간 중복', tap + '\n# duration_ms 42'],
]) {
  test(name + ' 시 정상 집계와 종료 코드만으로 통과하지 않는다', () => {
    assert.throws(() => checkDialogReport(output, 0));
  });
}

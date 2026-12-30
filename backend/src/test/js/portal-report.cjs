const { readFileSync, appendFileSync } = require('node:fs');
const { normalize } = require('node:path');

const fields = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];

// 테스트 로그도 "# skipped 0"처럼 출력되므로 마지막 TAP 계획 행 이후만 읽는다.
function readTotals(lines) {
  const plan = lines.findLastIndex(line => /^1\.\.\d+$/.test(line));
  if (plan < 0 || !/^# duration_ms \d+(?:\.\d+)?$/.test(lines.at(-1))) return null;
  const totals = {};
  for (const line of lines.slice(plan + 1)) {
    const match = /^# (\w+) (.*)$/.exec(line);
    if (!match || !fields.includes(match[1])) continue;
    const [, key, value] = match;
    if (Object.hasOwn(totals, key) || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) return null;
    totals[key] = Number(value);
  }
  return fields.every(key => Object.hasOwn(totals, key)) ? totals : null;
}

function evaluateReport(tap, exitCode, suite) {
  const suitePath = typeof suite === 'string' && suite.trim() ? normalize(suite) : null;
  const lines = tap.trimEnd().split(/\r?\n/);
  const totals = readTotals(lines);
  // Node는 등록된 테스트가 없어도 파일 자체를 성공 한 건으로 보고한다.
  if (suitePath && totals?.tests === 1 && lines.includes('ok 1 - ' + suitePath)) {
    totals.tests = 0;
    totals.pass = 0;
  }
  let error = null;
  if (!suitePath) {
    error = '포털 Chrome 검사 파일 경로가 누락됐습니다.';
  } else if (!totals) {
    error = '최종 TAP 집계가 없거나 올바르지 않습니다. 테스트 파일과 실행 로그를 확인하세요.';
  } else if (!totals.tests) {
    error = '포털 Chrome 테스트가 등록되지 않았습니다.';
  } else if (totals.skipped || totals.todo || totals.cancelled) {
    error = '건너뜀, TODO 또는 취소된 테스트가 있습니다.';
  } else if (exitCode !== 0 || totals.fail || totals.tests !== totals.pass) {
    error = '검사 실행 또는 테스트가 실패했습니다. Chrome과 Playwright 준비 상태 및 실패 로그를 확인하세요.';
  }

  const summary = [
    '### 운영자 포털 Chrome 회귀 검사',
    '',
    '| 전체 | 성공 | 실패 | 취소 | 건너뜀 | TODO |',
    '| ---: | ---: | ---: | ---: | ---: | ---: |',
    '| ' + fields.map(key => totals?.[key] ?? '—').join(' | ') + ' |',
    '',
    error || '모든 테스트가 통과했습니다.',
    ''
  ].join('\n');
  return { error, summary };
}

if (require.main === module) {
  const { error, summary } = evaluateReport(readFileSync(process.argv[2], 'utf8'), Number(process.argv[3]), process.argv[4]);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (error) {
    console.error('::error::' + error);
    process.exitCode = 1;
  }
}

module.exports = { evaluateReport };

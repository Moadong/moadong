import { spawnSync } from 'node:child_process';

export function runChromeTests(file, minimumTests) {
  const result = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', file],
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );

  if (result.error) throw result.error;
  process.stdout.write(result.stdout);
  checkChromeReport(result.stdout, result.status, minimumTests);
}

// Node의 단일 파일, 최상위 test() 형식만 허용한다. 빈 파일도 파일 자체가 1건으로 집계된다.
export function checkChromeReport(tap, status, minimumTests) {
  if (!Number.isSafeInteger(minimumTests) || minimumTests < 1) {
    throw new Error('Chrome 테스트 최소 건수를 지정하세요.');
  }
  if (status !== 0) {
    throw new Error('Chrome 실행 또는 테스트 실패. 위 TAP 로그를 확인하세요.');
  }

  const lines = tap.trimEnd().split(/\r?\n/);
  if (lines[0] !== 'TAP version 13') {
    throw new Error('Chrome 테스트 TAP 헤더가 없거나 버전이 다릅니다.');
  }

  const plan = lines.findIndex((line) => /^1\.\.\d+$/.test(line));
  if (plan < 0) throw new Error('Chrome 테스트 TAP 계획이 없습니다.');

  // # 진단 로그와 들여쓴 YAML 메타데이터는 결과 건수에 포함하지 않는다.
  let count = 0;
  for (const line of lines.slice(1, plan)) {
    if (line.startsWith('#') || !line.trim()) continue;
    if (/^  (?:---$|\.\.\.$|[\w-]+: )/.test(line)) continue;

    const result = /^ok (\d+) - (.+)$/.exec(line);
    if (
      !result ||
      result[1] !== String(count + 1) ||
      !result[2].trim() ||
      /#\s*(?:skip|todo)\b/i.test(result[2])
    ) {
      throw new Error(
        `Chrome 테스트 ${count + 1}번 결과가 누락되거나 비정상입니다.`,
      );
    }
    count++;
  }
  if (count < minimumTests || lines[plan] !== `1..${count}`) {
    throw new Error(
      `Chrome 테스트는 최소 ${minimumTests}건이 빠짐없이 통과해야 합니다.`,
    );
  }

  // Node 20·22의 최종 집계만 허용한다. 중복 계획이나 추가 실패 결과도 거부한다.
  const summary = lines.slice(plan + 1);
  const expected = [
    `# tests ${count}`,
    '# suites 0',
    `# pass ${count}`,
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
  ];
  if (
    summary.length !== expected.length + 1 ||
    expected.some((line, i) => summary[i] !== line) ||
    !/^# duration_ms \d+(?:\.\d+)?$/.test(summary.at(-1))
  ) {
    throw new Error('Chrome 테스트의 최종 TAP 집계가 일치하지 않습니다.');
  }
  return count;
}

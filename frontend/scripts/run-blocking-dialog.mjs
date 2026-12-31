import { spawnSync } from 'node:child_process';
import { checkDialogReport } from './blocking-dialog-report.mjs';

const result = spawnSync(
  process.execPath,
  ['--test', '--test-reporter=tap', 'scripts/blocking-session-dialog.test.mjs'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
);

if (result.error) throw result.error;
process.stdout.write(result.stdout);
checkDialogReport(result.stdout, result.status);

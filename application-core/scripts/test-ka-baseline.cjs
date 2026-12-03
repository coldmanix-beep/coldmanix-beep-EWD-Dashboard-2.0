'use strict';

const { spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

let extracted;
try {
  const configured = process.env.EWD_P3_DIST;
  if (!configured) {
    extracted = mkdtempSync(join(tmpdir(), 'ewd-030-regression-'));
    const unpack = spawnSync('python3', ['-m', 'zipfile', '-e',
      join(__dirname, '../delivery/EWD-Dashboard-0.3.0.zip'), extracted], { stdio: 'inherit' });
    if (unpack.error) throw unpack.error;
    if (unpack.status !== 0) throw new Error('Das Referenzpaket 0.3.0 konnte nicht entpackt werden.');
  }
  const run = spawnSync(process.execPath, ['--test', join(__dirname, '../test/ka-browser.test.cjs'), ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, EWD_P3_DIST: configured || extracted },
  });
  if (run.error) throw run.error;
  process.exitCode = run.status ?? 1;
} finally {
  if (extracted) rmSync(extracted, { recursive: true, force: true });
}

'use strict';

const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const path = require('node:path');
const root = path.join(__dirname, '..');
const { version } = require('../package.json');
const archiveName = 'EWD-Technical-Lab-' + version + '.zip';

require('./build.cjs');

const inputs = {
  'START_HIER.html': 'dist/START_HIER.html',
  'ANWENDERSTAND.txt': '../docs/P1_1_ANWENDERSTAND.txt',
  'EWD-Technical-Lab.html': 'dist/EWD-Technical-Lab.html',
  'TECHNISCHE-PRUEFANLEITUNG.md': '../docs/P1_FIRMENRECHNER.md',
  'P1.1-TECHNISCHER-TESTBERICHT.md': '../docs/P1_1_TESTBERICHT.md',
  'P1-REFERENZTESTBERICHT.md': '../docs/P1_TESTBERICHT.md',
  'SYNTHETISCH.json': 'fixtures/synthetic-25.json',
  'LICENSE-sql.js.txt': 'node_modules/sql.js/LICENSE',
  'AUTHORS-sql.js.txt': 'node_modules/sql.js/AUTHORS',
  'ARCHITEKTUR.md': '../docs/P1_ARCHITEKTUR.md',
  'P1_BENCHMARK_CLOUD.json': '../docs/P1_BENCHMARK_CLOUD.json',
  'source/package.json': 'package.json',
  'source/package-lock.json': 'package-lock.json',
  'source/src/guide.js': 'src/guide.js',
  'source/src/start.html': 'src/start.html',
  'source/src/core.js': 'src/core.js',
  'source/src/browser.js': 'src/browser.js',
  'source/src/offline.html': 'src/offline.html',
  'source/test/core.test.cjs': 'test/core.test.cjs',
  'source/test/browser.test.cjs': 'test/browser.test.cjs',
  'source/fixtures/synthetic-25.json': 'fixtures/synthetic-25.json',
  'source/scripts/build.cjs': 'scripts/build.cjs',
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = Object.entries(inputs).map(([name, file]) =>
  sha256(fs.readFileSync(path.join(root, file))) + '  ' + name).join('\n') + '\n';
fs.writeFileSync(path.join(root, 'dist/SHA256SUMS.txt'), manifest);
inputs['SHA256SUMS.txt'] = 'dist/SHA256SUMS.txt';

const archive = path.join(root, 'dist', archiveName);
const createZip = [
  'import json, sys, zipfile',
  'from pathlib import Path',
  'with zipfile.ZipFile(sys.argv[1], "w") as archive:',
  '    for name, file in json.loads(sys.argv[2]).items():',
  '        member = zipfile.ZipInfo(name, (2026, 12, 3, 0, 0, 0))',
  '        member.external_attr = 0o100644 << 16',
  '        archive.writestr(member, Path(file).read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)',
].join('\n');
const result = spawnSync('python3', ['-c', createZip, archive, JSON.stringify(inputs)], {
  cwd: root, stdio: 'inherit',
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
const digest = sha256(fs.readFileSync(archive));
fs.writeFileSync(archive + '.sha256', digest + '  ' + archiveName + '\n');
console.log(digest + '  ' + path.relative(root, archive));

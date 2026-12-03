import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import './build.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const inputs = {
  'START_HIER.html': 'dist/START_HIER.html',
  'Admin.html': 'dist/Admin.html',
  'Dashboard.html': 'dist/Dashboard.html',
  'Beispiele/01-Drei-Stichtage.csv': 'fixtures/01-Drei-Stichtage.csv',
  'Beispiele/02-Neuer-Stichtag.csv': 'fixtures/02-Neuer-Stichtag.csv',
  'Beispiele/03-Fehlerprobe.csv': 'fixtures/03-Fehlerprobe.csv',
  'Pruefprotokolle/ANWENDERPROTOKOLL.txt': '../docs/P2_ANWENDERPROTOKOLL.txt',
  'Pruefprotokolle/TESTBERICHT.md': '../docs/P2_TESTBERICHT.md',
  'Pruefprotokolle/CLOUD-MESSUNGEN.json': '../docs/P2_CLOUD_MESSUNGEN.json',
  'ADR-001.md': '../docs/ADR-001.md',
  'ENTWICKLUNG.md': '../docs/P2_ENTWICKLUNG.md',
  'LIZENZEN.md': '../docs/P2_LIZENZEN.md',
};

const hash = input => createHash('sha256').update(input).digest('hex');
const manifest = [];
for (const [member, file] of Object.entries(inputs)) manifest.push(hash(await readFile(join(root, file))) + '  ' + member);
await writeFile(join(root, 'dist/SHA256SUMS.txt'), manifest.join('\n') + '\n');
inputs['SHA256SUMS.txt'] = 'dist/SHA256SUMS.txt';
const name = 'EWD-Dashboard-' + version + '.zip';
const archive = join(root, 'dist', name);
const python = [
  'from pathlib import Path',
  'import json, sys, zipfile',
  'with zipfile.ZipFile(sys.argv[1], "w") as archive:',
  '    for member, file in json.loads(sys.argv[2]).items():',
  '        info = zipfile.ZipInfo(member, (2026, 12, 3, 0, 0, 0))',
  '        info.external_attr = 0o100644 << 16',
  '        archive.writestr(info, Path(file).read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)',
].join('\n');
execFileSync('python3', ['-c', python, archive, JSON.stringify(inputs)], { cwd: root, stdio: 'inherit' });
const checksum = hash(await readFile(archive)) + '  ' + name + '\n';
await writeFile(archive + '.sha256', checksum);
process.stdout.write(checksum);

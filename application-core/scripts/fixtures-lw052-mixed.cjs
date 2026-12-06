'use strict';

const assert = require('node:assert/strict');
const { open } = require('node:fs/promises');
const { join } = require('node:path');
const { headers, name, sourceRows } = require('./fixtures-lw051.cjs');
const { headers007Base } = require('../dist/ka/test/lw-structures.cjs');
const quote = value => /[";\r\n]/.test(String(value ?? '')) ? '"' + String(value).replaceAll('"','""') + '"' : String(value ?? '');

async function writeRows(directory, filename, columns, count, make) {
  const file = await open(join(directory, filename), 'wx');
  try {
    let buffer = columns.join(';') + '\r\n';
    for (let i = 0; i < count; i++) {
      const row = make(i);
      buffer += columns.map(field => quote(row[field])).join(';') + '\r\n';
      if (buffer.length >= 1024 * 1024) { await file.writeFile(buffer); buffer = ''; }
    }
    if (buffer) await file.writeFile(buffer);
  } finally { await file.close(); }
  return filename;
}

async function generateMixed(directory, count = 66_000) {
  assert.ok(Number.isInteger(count) && count >= 1 && count <= 3_000_000);
  const rows = {};
  const files = [];
  for (const kind of ['LW_002','LW_005','LW_006','LW_007']) {
    const bases = sourceRows(kind);
    const parent = i => 'SYN-' + kind + '-' + String(i).padStart(10,'0');
    function record(i, next) {
      const example = bases[i % bases.length], sector = i % 2 ? 'Gas' : 'Strom';
      const day = new Date(Date.UTC(2026, 10, 4 + i % 14)).toISOString().slice(0, 10);
      const local = day.slice(8) + '.' + day.slice(5,7) + '.' + day.slice(0,4);
      const id = parent(i), dated = { DATUM: local, ANGELEGTAM: local + ' 10:30:00', JAHR: '2026', MONAT: '11', TAG: day.slice(8) };
      const common = { ...example, ...dated, SPARTE: sector, GPKUWECHSELID: id, CRMAUFTRAGSID: id };
      if (kind === 'LW_002') return { ...common, TAG: local, KOMMUNIKATION: i % 3 ? 'EDIFACT Eingang' : 'EDIFACT Ausgang' };
      if (kind === 'LW_005') {
        return { ...common, TARIF: 'Synthetischer Tarif ' + String.fromCharCode(65 + i % 26),
          ANMELDUNG_ID: id + '-A', ANMELDUNG_ANTWORT_ID: id + (next ? '-A2' : '-A1'),
          KUENDIGUNG_ID: id + '-K', KUENDIGUNG_ANTWORT_ID: id + (next ? '-K2' : '-K1'),
          AA_ANGELEGTAM: next ? '24.11.2026 10:00:00' : '17.11.2026 10:00:00' };
      }
      const answer = id + (next ? '-NEU' : '-ALT');
      if (kind === 'LW_006') return { ...common, KUENDIGUNG_ID: id + '-K', KUENDIGUNG_KATEGORIE: 'E02', ANTWORT_ID: answer };
      return { ...common, ANTWORT_ID: answer, ANTWORT_ANGELEGTAM: next ? '24.11.2026 10:00:00' : '17.11.2026 10:00:00' };
    }
    const baseName = name(kind, '2026-11-16', true);
    files.push(await writeRows(directory, baseName, kind === 'LW_007' ? headers007Base : headers(kind), count, i => record(i, false)));
    const follow = Math.floor(count / 8);
    if (kind !== 'LW_002') files.push(await writeRows(directory, name(kind,'2026-11-23'), headers(kind), follow, i => record(i, true)));
    rows[kind] = { population: count, gas: Math.floor(count / 2), additionalObservations: kind === 'LW_002' ? 0 : follow };
  }
  return { files, rows };
}

if (require.main === module) generateMixed(process.argv[2], Number(process.argv[3] ?? 66_000))
  .then(result => console.log(JSON.stringify(result)))
  .catch(error => { console.error(error); process.exitCode = 1; });

module.exports = { generateMixed };

'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { parseCSV } = require('../dist/ka/test/schema.cjs');
const { KaLedger } = require('../dist/ka/test/ledger.cjs');
const { fullBackup, fullRestore } = require('../dist/ka/test/full-backup.cjs');
const { kpiSession, kpis, pointsFor } = require('../dist/ka/test/kpi.cjs');
const { prepare, makeDraft } = require('../dist/ka/test/publication.cjs');
const { analysisSession } = require('../dist/ka/test/analysis.cjs');
const { csv, name, values } = require('./fixtures-ka.cjs');
const german = iso => iso.split('-').reverse().join('.');
const iso = (index, offset = 0) => new Date(Date.UTC(2024, 0, index * 7 + 1 + offset)).toISOString().slice(0, 10);

async function disk(directory) {
  await fs.mkdir(directory);
  return { names: () => fs.readdir(directory), read: name => fs.readFile(join(directory, name), 'utf8'),
    create: (name, value) => fs.writeFile(join(directory, name), value, { flag: 'wx' }) };
}

async function main() {
  const stress = process.env.EWD_P41_STRESS === '1';
  const count = stress ? 36 : 156;
  const volume = stress ? { invoices: 1400, orders: 1250, plan: 125, bookings: 530 } : { invoices: 60, orders: 300, plan: 1, bookings: 1 };
  const root = await fs.mkdtemp(join(os.tmpdir(), 'ewd-p4-benchmark-'));
  const timeMs = {}, ledgerBytes = { csv: 0 };
  const measure = async (label, fn) => {
    const start = performance.now();
    const result = await fn();
    timeMs[label] = Math.round(performance.now() - start);
    return result;
  };
  try {
    const workspace = await disk(join(root, 'workspace'));
    const ledger = await new KaLedger(workspace).open();
    await measure('generateParseAndImport', async () => {
      for (let week = 0; week < count; week++) {
        const date = iso(week);
        const groups = [
          ['KA_001', Array.from({ length: volume.invoices }, (_, row) => values.invoice('SYN-R' + week + ':' + row,
            'SYN-A' + row, 'SYN-V' + row, german(date),
            { BIS: german(iso(week, -7)), RECHNUNGSSTATUS: row % 7 ? 'Gebucht' : 'Entwurf', EXPORT_TYP: week ? 'DELTA' : 'BASE',
              VERTRAGSART: ['Strom', 'Gas', 'Sonstige'][row % 3], VERTRAGSVERSION: String(row % 12),
              RECHNUNGSART: ['JVA', 'SR', 'Turnusrechnung', 'Schlussrechnung'][row % 4],
              EXPORT_GRUND: 'SYN-' + ((week + 11) * (row + 523)).toString(36) }))],
          ['KA_003', Array.from({ length: volume.orders }, (_, row) => values.order('SYN-A' + (week + row), 'SYN-V' + (week + row),
            { Abrechnungsdatum: german(iso(week, -14)), 'Überfällig Am': german(iso(week, -7)),
              Fehlergrund: row % 6 === 0 ? 'Synthetische Prüfung ' + (row % 12) : '', Abrechnungssperre: row % 17 === 0 ? 'Ja' : 'Nein' }))],
          ['KA_005', Array.from({ length: volume.plan }, (_, row) => values.forecast(10000 + week + row,
            ['zum Monatsende', 'FIX zum 01.03.', 'SA zum 15.10.', 'unendlich'][row % 4], { VERTRAGSBEGINN: '01.01.2020',
              VERTRAGSENDE: '01.01.2032', VERTRAGSVERSION: 'SYN-' + row }))],
          ['KA_006', Array.from({ length: volume.bookings }, (_, row) => values.invoice('SYN-B' + week + '-' + row,
            'SYN-A' + (week + row), 'SYN-V' + (week + row), german(date), {
              RECHNUNGSSTATUS: ['Prognose', 'geprüft hat Fehler', 'Entwurf', 'Buchungsdaten fehlerhaft'][row % 4],
              FEHLERGRUND: row % 3 ? 'SYN-Abweichung ' + row % 59 : '', VERTRAGSVERSION: 'SYN-' + row % 15,
            }))],
        ];
        for (const [kind, rows] of groups) {
          const content = new TextEncoder().encode(csv(kind, rows));
          ledgerBytes.csv += content.byteLength;
          await ledger.import(await parseCSV(name(kind, date), content.buffer), false);
        }
      }
    });
    ledgerBytes.partitionWrites = ledger.entries.reduce((bytes, entry) => bytes + entry.storedBytes, 0);
    const opened = await measure('coldOpenLedger', () => new KaLedger(workspace).open());
    const analyze = async label => measure(label, async () => {
      const session = kpiSession(), audit = analysisSession('2026-12');
      const entries = opened.active(), before = opened.io.read;
      for (let at = 0; at < entries.length; at += 4) {
        const group = await Promise.all(entries.slice(at, at + 4).map(entry => opened.load(entry)));
        session.add(group);
        audit.add(group);
      }
      ledgerBytes[label + 'Read'] = opened.io.read - before;
      return { result: session.finish(), audit: audit.finish() };
    });
    const first = await analyze('firstAnalysis'), second = await analyze('repeatAnalysis');
    assert.deepEqual(first, second);
    assert.equal(first.result.report.series.backlog.length, count);
    assert.equal(first.result.report.series.backlog.at(-1).values.stock, volume.orders);
    const release = await measure('prepareRelease', () => prepare(makeDraft(first.audit, 'wide', first.result.report), 1));
    ledgerBytes.release = Buffer.byteLength(release.payload);
    await measure('filter250Runs', () => {
      for (let i = 0; i < 250; i++) pointsFor(first.result.report, kpis['KA-W023'], iso(i % count), iso(count - 1));
    });
    const backup = await disk(join(root, 'backup'));
    const files = await measure('fullBackup', () => fullBackup(workspace, undefined, backup, '0.4.1'));
    const target = await disk(join(root, 'target'));
    await measure('fullRestore', () => fullRestore(backup, target));
    const restored = await new KaLedger(target).open();
    assert.deepEqual(restored.entries, opened.entries);
    console.log(JSON.stringify({ node: process.version, os: os.platform(), architecture: os.arch(), weeks: count, files,
      history: opened.entries.length, rowsPerWeeklyPackage: volume, rows: opened.entries.reduce((sum, entry) => sum + entry.rows, 0), ledgerBytes, timeMs }, null, 2));
  } finally { await fs.rm(root, { force: true, recursive: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

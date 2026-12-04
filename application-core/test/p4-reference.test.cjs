'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const { join } = require('node:path');
const core = path => require('../dist/ka/test/' + path + '.cjs');
const { parseCSV } = core('schema');
const { kpiSession, checkedReport, pointsFor, kpis } = core('kpi');
const { calculate } = core('analysis');
const { KaLedger } = core('ledger');
const { makeDraft, publish, releases, openPackage, prepare } = core('publication');
const { fullBackup, fullRestore } = core('full-backup');
const { csv, name, values } = require('../scripts/fixtures-ka.cjs');
const encoded = text => new TextEncoder().encode(text).buffer;
const order = (i, fields = {}) => values.order('SYN-A' + i, 'SYN-V' + i, fields);
const invoice = (i, owner, status, extra = {}) => values.invoice('SYN-R' + i, owner === null ? '' : 'SYN-A' + owner,
  'SYN-V' + owner, '19.02.2029', { RECHNUNGSSTATUS: status, ...extra });
const weeks = ['2029-01-29', '2029-02-01', '2029-02-05', '2029-02-19'];
const first = Array.from({ length: 10 }, (_, i) => order(i + 1));
const second = [order(1, { Fehlergrund: 'SYN PRIVAT I', Abrechnungssperre: 'Ja' }),
  ...first.slice(1, 7), order(11), order(12, { Gesellschaft: 'SYN-Nord' })];
const third = [...second.slice(0, -1), order(8, { 'Überfällig Am': '20.02.2029' })];
const source = [
  ['KA_003', weeks[0], [order(100)]], ['KA_003', weeks[1], first],
  ['KA_003', weeks[2], second], ['KA_003', weeks[3], third],
  ['KA_006', weeks[3], [invoice(1, 1, 'Buchungsdaten fehlerhaft'), invoice(2, 1, 'geprüft hat Fehler'),
    invoice(3, 2, 'geprüft hat Fehler'), invoice(4, 90, 'Prognose'), invoice(5, 91, 'Entwurf'), invoice(6, null, 'für Buchung')]],
  ['KA_001', weeks[3], [invoice(7, 1, 'Gebucht'), invoice(8, 2, 'Gebucht')]],
  ['KA_005', weeks[3], [values.forecast(100, 'zum 28.02.', { VERTRAGSENDE: '01.01.2030' })]],
];

async function folder(directory) {
  await fs.mkdir(directory, { recursive: true });
  return { directory, names: () => fs.readdir(directory), read: file => fs.readFile(join(directory, file), 'utf8'),
    create: (file, text) => fs.writeFile(join(directory, file), text, { flag: 'wx' }) };
}

async function fromLedger(ledger, filter) {
  const active = ledger.active();
  const work = kpiSession(filter);
  const parts = [];
  let i = 0;
  while (i < active.length) {
    const group = [], execution = active[i].execution;
    while (active[i]?.execution === execution) group.push(await ledger.load(active[i++]));
    parts.push(...group);
    work.add(group);
  }
  return { ...work.finish(), audit: calculate(parts, '2029-02') };
}

test('Vier Quellen, Vollsicherung, Quarantäne, Wiederöffnung, neue KPI und neue Freigabe', async t => {
  const root = await fs.mkdtemp(join(os.tmpdir(), 'ewd-p4-reference-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const imports = await folder(join(root, 'Import'));
  const workspace = await folder(join(root, 'Daten'));
  const output = await folder(join(root, 'Ergebnisse'));
  const ledger = await new KaLedger(workspace).open();
  for (const [kind, execution, rows] of source) {
    const filename = name(kind, execution);
    await imports.create(filename, csv(kind, rows));
    await ledger.import(await parseCSV(filename, encoded(await imports.read(filename))), false);
  }
  const before = await fromLedger(ledger);
  const [history, a, b, c] = before.report.series.backlog;
  assert.equal(history.date, weeks[0]);
  assert.equal(history.values.stock, 1);
  assert.equal(a.date, weeks[1]);
  assert.deepEqual([a.values.stock, b.values.stock, b.values.incoming, b.values.outgoing, b.values.retained, b.values.shifts],
    [10, 9, 2, 3, 7, 1]);
  assert.equal(c.values.interval, 14);
  assert.equal(c.values.reentry, 1);
  assert.equal(c.values.lock1, 1);
  assert.equal(b.values.error0after, 8);
  assert.equal(b.values.error1after, 1);
  for (const index of [0, 1]) {
    const value = field => b.values['error' + index + field];
    assert.equal(value('before') + value('incoming') + value('shiftIn') - value('outgoing') - value('shiftOut'), value('after'));
  }
  assert.deepEqual(before.report.series.joins[0].values,
    { orders: 9, bookingOrders: 4, intersection: 2, union: 11, withoutOrder: 1 });
  const filtered = await fromLedger(ledger, { company: 'SYN-Nord' });
  assert.equal(filtered.report.series.backlog[2].values.stock, 1);
  assert.equal(filtered.report.series.backlog[3].values.stock, 0);
  assert.equal(before.audit.series.at(-1).forecast.regular, '100');
  const draft = makeDraft(before.audit, 'wide', before.report);
  await publish(output, draft);
  const backup = await folder(join(root, 'Sicherung'));
  const files = await fullBackup(workspace, output, backup, '0.4.0-alpha.1');
  assert.equal(files, (await workspace.names()).length + (await output.names()).length);
  const restoreData = await folder(join(root, 'Restore-Daten'));
  const restoreOutput = await folder(join(root, 'Restore-Ergebnisse'));
  await fullRestore(backup, restoreData, restoreOutput);
  await fs.rename(imports.directory, join(root, 'Quarantaene'));
  await assert.rejects(imports.names(), { code: 'ENOENT' });

  const reopened = await new KaLedger(restoreData).open();
  const after = await fromLedger(reopened);
  assert.deepEqual(after, before);
  assert.deepEqual(await fromLedger(reopened, { company: 'SYN-Nord' }), filtered);
  const extra = { ...kpis['KA-W020'], measure: 'overdue0', fields: [['overdue0', 'Aufträge vor Überfälligkeitsdatum']] };
  assert.equal(pointsFor(after.report, extra).at(-1).values[extra.measure], 1);
  assert.equal((await releases(restoreOutput)).versions.length, 1);
  await publish(restoreOutput, makeDraft(after.audit, 'wide', after.report));
  assert.equal((await releases(restoreOutput)).versions[0].generation, 2);
  assert.doesNotMatch(JSON.stringify(after.report), /SYN-A[0-9]|SYN-V[0-9]|ABRECHNUNGID/i);
  const secondBackup = await folder(join(root, 'Sicherung-ohne-Quellen'));
  await fullBackup(restoreData, restoreOutput, secondBackup, '0.4.0-alpha.1');
  const secondData = await folder(join(root, 'Wiederholung-Daten'));
  const secondOutput = await folder(join(root, 'Wiederholung-Ergebnisse'));
  await fullRestore(secondBackup, secondData, secondOutput);
  assert.equal((await releases(secondOutput)).versions.length, 2);
  assert.deepEqual(await fromLedger(await new KaLedger(secondData).open()), before);

  const firstPart = (await backup.names()).find(file => file.startsWith('workspace--ka-part-'));
  await fs.appendFile(join(backup.directory, firstPart), 'verändert');
  const failed = await folder(join(root, 'Defekter-Versuch'));
  await assert.rejects(fullRestore(backup, failed, await folder(join(root, 'Defekte-Ergebnisse'))), /verändert/);
  assert.deepEqual(await failed.names(), []);
});

test('Release-Schema weist private und unbekannte KPI-Felder zurück und liest alte Entwürfe', async () => {
  assert.throws(() => checkedReport({ version: 1, series: {
    backlog: [{ date: '2029-02-19', values: { Fehlergrund: 10 } }],
  } }), /ungültiges Aggregatformat/);
  assert.throws(() => checkedReport({ version: 1, series: {
    backlog: [{ date: '2029-02-19', values: { stock: 'SYN-ID' } }],
  } }), /ungültiges Aggregatformat/);
  const parsed = await parseCSV(name('KA_003', weeks[0]), encoded(csv('KA_003', first)));
  const old = await prepare(makeDraft(calculate([parsed.partition], '2029-02'), 'wide'), 1);
  const release = await openPackage(JSON.stringify({ format: 'ewd-ka-view-package-1', marker: old.marker, payload: old.payload }));
  assert.equal(release.rows[0].totals.KA_003, 10);
  assert.equal(release.kpi, undefined);
});

test('69-MiB-Klasse KA_001 BASE durchläuft Parser, Partition, Sicherung und Restore', { timeout: 120000 }, async t => {
  const start = performance.now();
  const payload = 'SYNTHETISCH'.repeat(5400);
  const baseRows = Array.from({ length: 1216 }, (_, index) => invoice(2000 + index, index, 'Gebucht', {
    EXPORT_TYP: 'BASE', EXPORT_GRUND: payload,
  }));
  const large = encoded(csv('KA_001', baseRows));
  assert.ok(large.byteLength > 64 * 1024 ** 2);
  const parsed = await parseCSV(name('KA_001', weeks[3]), large);
  const parsedAt = performance.now();
  assert.equal(parsed.partition.rows.length, baseRows.length);
  const root = await fs.mkdtemp(join(os.tmpdir(), 'ewd-p4-base-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const workspace = await folder(join(root, 'Daten'));
  const ledger = await new KaLedger(workspace).open();
  const imported = await ledger.import(parsed, false);
  const storedAt = performance.now();
  const backup = await folder(join(root, 'Sicherung'));
  await fullBackup(workspace, undefined, backup, '0.4.0-alpha.1');
  const savedAt = performance.now();
  const restored = await folder(join(root, 'Wiederherstellung'));
  await fullRestore(backup, restored);
  const restoredAt = performance.now();
  const reopened = await new KaLedger(restored).open();
  assert.equal((await reopened.load(reopened.active()[0])).rows.length, baseRows.length);
  t.diagnostic(JSON.stringify({ rawBytes: large.byteLength, rows: baseRows.length, storedBytes: imported.entry.storedBytes,
    creationAndParseMs: Math.round(parsedAt - start), storageMs: Math.round(storedAt - parsedAt),
    fullBackupMs: Math.round(savedAt - storedAt), fullRestoreMs: Math.round(restoredAt - savedAt) }));
});

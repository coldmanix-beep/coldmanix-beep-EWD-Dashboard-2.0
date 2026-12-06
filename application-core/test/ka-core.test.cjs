'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const { join } = require('node:path');
const core = path => require('../dist/ka/test/' + path + '.cjs');
const { adapters, identity, parseCSV, addAmounts, cell, types } = core('schema');
const { calculate } = core('analysis');
const { deadline, forecast } = core('forecast');
const { KaLedger } = core('ledger');
const { prepare, makeDraft, publish, releases, openPackage } = core('publication');
const { csv, name, values } = require('../scripts/fixtures-ka.cjs');
const root = join(__dirname, '../fixtures/ka');
const buffer = text => new TextEncoder().encode(text).buffer;
const all = async (directory = 'Basis') => {
  const folder = join(root, directory);
  return Promise.all((await fs.readdir(folder)).sort().map(async file =>
    parseCSV(file, await fs.readFile(join(folder, file)).then(data => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)))));
};
function memory() {
  const files = new Map();
  return { files, async names() { return [...files.keys()]; },
    async read(name) { if (!files.has(name)) throw new Error('fehlt'); return files.get(name); },
    async create(name, text) { if (files.has(name)) throw new Error('belegt'); files.set(name, text); } };
}

test('Vier exakte CSV-Verträge mit je drei Wochen, UTF-8/BOM, langen IDs, Quoting und Null', async () => {
  const parsed = await all();
  assert.equal(parsed.length, 12);
  for (const kind of types) assert.equal(parsed.filter(item => item.partition.kind === kind).length, 3);
  assert.deepEqual(types.map(kind => adapters[kind].columns.length), [27, 17, 7, 28]);
  assert.equal(adapters.KA_001.columns[21], 'Gutschrift/Forderung');
  assert.equal(adapters.KA_003.columns[15], 'Überfälligkeit IN Tagen');
  assert.equal(adapters.KA_006.columns[10], 'FEHLERGRUND');
  const first = parsed[0].partition;
  assert.equal(cell(first.kind, first.rows[0], 'RECHNUNGSID'), '000000000000000000101');
  assert.equal(cell(first.kind, first.rows[0], 'ANGELEGTAM'), '2026-11-02T09:00:00');
  assert.equal(cell(first.kind, first.rows[0], 'VERTRAGSENDE'), '4999-12-31');
  assert.equal(cell(first.kind, first.rows[0], 'EXPORT_GRUND'), 'Synthetischer Export; Grund "Prüfung"');
  assert.equal(cell('KA_003', parsed[3].partition.rows[2], 'VertragID'), null);
  const original = await fs.readFile(join(root, 'Basis', name('KA_001', '2026-11-02')), 'utf8');
  assert.equal((await parseCSV(name('KA_001', '2026-11-02'), buffer('\ufeff' + original.replaceAll('\n', '\r\n')))).partition.rows.length, 3);
  assert.equal(identity('KA_001_RECHNUNGSOUTPUT_2026-11-31.csv'), null);
  assert.equal(addAmounts(['1234.56', '-1234.55', null, '0.001']), '0,011');
  assert.equal(addAmounts([null]), null);
});

test('Validierung erklärt fehlerhafte Felder ohne Quellwerte und entdoppelt identische Zeilen', async () => {
  await assert.rejects(all('Sonderfaelle/Fehler'), /Zeile 2, Spalte AbrechnungID/);
  const data = values.invoice('SYN-R', 'SYN-A', 'SYN-V', '02.11.2026');
  const filename = name('KA_001', '2026-11-02');
  const same = await parseCSV(filename, buffer(csv('KA_001', [data, data])));
  assert.equal(same.duplicates, 1);
  assert.equal(same.readRows, 2);
  await assert.rejects(parseCSV(filename, buffer(csv('KA_001', [data, { ...data, RESTBETRAG: 'MUSTER-VERTRAULICH' }]))),
    error => /Zeile 3, Spalte RESTBETRAG/.test(error.message) && !error.message.includes('MUSTER-VERTRAULICH'));
  await assert.rejects(parseCSV(filename, buffer(csv('KA_001', [data, { ...data, RESTBETRAG: '7,00' }]))), /Widersprüchliche Zeilen/);
});

test('Delta-Upsert, Snapshotwechsel, Fehlwochen, exakte Summen und 1:n-Verknüpfungen', async () => {
  const audit = calculate((await all()).map(item => item.partition), '2026-11');
  assert.equal(audit.series.length, 3);
  for (const kind of types) assert.deepEqual(audit.gaps[kind], ['2026-11-09']);
  const [first, second, third] = audit.series;
  assert.equal(first.links.order001, 1);
  assert.equal(first.links.order006, 1);
  assert.equal(first.links.multi, 1);
  assert.equal(first.links.mismatch, 1);
  assert.equal(first.links.invoiceConflicts, 1);
  assert.equal(first.amounts, '3704,25');
  assert.equal(second.deltaStock, 4);
  assert.equal(second.changedInvoices, 1);
  assert.equal(second.orderChanges.statusChanges, 1);
  assert.equal(second.orderChanges.blocks, 1);
  assert.equal(second.orderChanges.previous, '2026-11-02');
  assert.equal(third.deltaStock, 6);
  assert.equal(third.links.chronology, 1);
  assert.equal(third.links.invoiceUnassigned, 1);
  assert.equal(third.unpostedChanges.statusChanges, 1);
  const sparse = calculate((await all()).filter(item => item.partition.kind === 'KA_003').map(item => item.partition), '2026-11');
  assert.equal(sparse.series[0].totals.KA_006, null);
  assert.equal(sparse.series[0].links.noMatch, null);
});

test('KA_005 trennt FIX, SA, unendlich und ungeklärte Vertragsgrenzen', async () => {
  const rows = (await all()).find(item => item.partition.kind === 'KA_005').partition.rows;
  const allRules = forecast(rows, '2026-11');
  assert.deepEqual(allRules, { weight: '91', regular: '67', infinite: '9', infiniteRows: 1,
    open: '15', openRows: 5, monthEnd: '7' });
  assert.equal(forecast(rows, '2026-11', 'FIX').regular, '20');
  assert.equal(forecast(rows, '2026-11', 'SA').regular, '30');
  assert.equal(deadline('FIX zum 30.11.2026').date, deadline('SA zum 30.11.2026').date);
  assert.equal(deadline('zum 29.02.').mode, 'open');
  assert.equal(deadline('31.12.4999').original, '31.12.4999');
  assert.equal(forecast(rows, '2028-02').regular, '0');
  const leap = await parseCSV(name('KA_005', '2028-02-01'), buffer(csv('KA_005', [
    values.forecast(3, 'zum Monatsende', { VERTRAGSBEGINN: '01.02.2028', VERTRAGSENDE: '01.03.2028' }),
  ])));
  assert.equal(forecast(leap.partition.rows, '2028-02').monthEnd, '3');
  assert.equal(forecast(leap.partition.rows, '2028-01').monthEnd, '0');
  assert.equal(forecast(leap.partition.rows, '2028-12').monthEnd, '0');
});

test('Korrektur, umbenannte Dublette, verspätete Woche, Neustart und sichere Restore-Reihenfolge', async () => {
  const folder = memory();
  const ledger = await new KaLedger(folder).open();
  for (const item of await all()) await ledger.import(item, false);
  assert.equal((await ledger.import((await all('Sonderfaelle/Dublette'))[0], false)).state, 'duplicate');
  const late = (await all('Sonderfaelle/Verspaetet'))[0];
  assert.equal((await ledger.import(late, false)).state, 'late');
  const correction = (await all('Sonderfaelle/Korrektur'))[0];
  await assert.rejects(ledger.import(correction, false), /Korrektur/);
  const corrected = await ledger.import(correction, true);
  assert.equal(corrected.state, 'correction');
  assert.equal(ledger.entries.length, 14);
  assert.equal(ledger.active().length, 13);
  assert.notDeepEqual(await ledger.load(corrected.entry), await ledger.load(ledger.entries.find(entry => entry.id === corrected.entry.previous)));
  assert.equal((await new KaLedger(folder).open()).entries.length, 14);
  const backup = await ledger.backup();
  const restored = await new KaLedger(memory()).open();
  await assert.rejects(restored.restore(backup.slice(0, -2) + 'x}'));
  assert.equal(restored.entries.length, 0);
  await restored.restore(backup);
  const compute = async source => calculate(await Promise.all(source.active().map(entry => source.load(entry))), '2026-11');
  assert.deepEqual(await compute(restored), await compute(ledger));
  assert.deepEqual((await compute(restored)).gaps.KA_003, []);
  await assert.rejects(restored.restore(backup), /leeren Datenordner/);
});

test('Defekte Nutzlast wird beim Lesen erkannt und parallele veraltete Schreibsicht abgewehrt', async () => {
  const file = memory();
  const a = await new KaLedger(file).open(), b = await new KaLedger(file).open();
  const items = await all();
  const entry = (await a.import(items[0], false)).entry;
  await assert.rejects(b.import(items[1], false), /anderen Sitzung/);
  file.files.set('ka-part-' + entry.payloadHash + '.json', '{}');
  await assert.rejects(a.load(entry), /verändert/);
  await assert.rejects(a.backup(), /verändert/);
});

test('Die eigene synthetische Originalkopie bleibt bis Wiederöffnung und verifiziertem Restore bestehen', async () => {
  const temp = await fs.mkdtemp(join(os.tmpdir(), 'ewd-ka-source-test-'));
  const filename = name('KA_001', '2026-11-02');
  const copy = join(temp, filename);
  try {
    await fs.copyFile(join(root, 'Basis', filename), copy);
    const original = await fs.readFile(copy, 'utf8');
    const data = await parseCSV(filename, buffer(original));
    const folder = memory();
    const ledger = await new KaLedger(folder).open();
    await ledger.import(data, false);
    const reopened = await new KaLedger(folder).open();
    const restored = await new KaLedger(memory()).open();
    await restored.restore(await reopened.backup());
    assert.deepEqual(await restored.load(restored.entries[0]), data.partition);
    assert.equal(await fs.readFile(copy, 'utf8'), original);
    await fs.unlink(copy);
    await assert.rejects(fs.access(copy), { code: 'ENOENT' });
    assert.deepEqual(await restored.load(restored.entries[0]), data.partition);
  } finally { await fs.rm(temp, { recursive: true, force: true }); }
});

test('Release-Isolation, Freigabemarker zuletzt, Rückfall, manipulierter Stand und privates Paket', async () => {
  const folder = memory();
  const audit = calculate((await all()).map(item => item.partition), '2026-11');
  const draft = makeDraft(audit, 'wide');
  const v1 = await publish(folder, draft);
  assert.equal(v1.generation, 1);
  assert.equal(await publish(folder, draft, true), null);
  assert.deepEqual((await releases(folder)).versions.map(item => item.generation), [1]);
  await publish(folder, draft);
  const rollback = await publish(folder, draft, false, v1.id);
  assert.equal(rollback.generation, 3);
  assert.equal(rollback.rollbackOf, v1.id);
  folder.files.set('ka-view-' + rollback.id + '.json', '{}');
  assert.deepEqual((await releases(folder)).versions.map(item => item.generation), [2, 1]);
  const { releaseIndex } = core('publication');
  const index = await releaseIndex(folder);
  assert.equal(index.highest, 3);
  assert.equal(index.rejected, 1);
  assert.deepEqual(index.versions.map(version => version.generation), [2, 1]);
  assert.ok(index.versions.every(version => !('rows' in version) && !('kpi' in version)));
  assert.equal(index.selected, undefined);
  assert.deepEqual((await releaseIndex(folder, { id: v1.id })).selected, v1);
  assert.equal((await releaseIndex(folder, 'latest')).selected.generation, 2);
  assert.equal((await releaseIndex(folder, { id: rollback.id })).selected, undefined);
  const { marker, payload } = await prepare(draft, 4);
  assert.doesNotMatch(payload, /SYN-A02|SYN-V01|RECHNUNGSID|VertragID/);
  assert.equal((await openPackage(JSON.stringify({ format: 'ewd-ka-view-package-1', marker, payload }))).generation, 4);
  await assert.rejects(openPackage(JSON.stringify({ format: 'ewd-ka-backup-1' })), /Ergebnispaket/);
  const unsafe = structuredClone(draft);
  unsafe.rows[0].RECHNUNGSID = 'SYN-A02';
  await assert.rejects(prepare(unsafe, 4), /Aggregatformat/);
});

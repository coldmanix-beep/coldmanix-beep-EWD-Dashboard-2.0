'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const core = path => require('../dist/ka/test/' + path + '.cjs');
const { KaLedger, encodePartition } = core('ledger');
const { BatchJournal, execute, queue, totals, copyInfo } = core('batch');
const { parseCSV } = core('schema');
const locale = core('locale');

const base = join(__dirname, '../fixtures/ka');
async function load(path) {
  const directory = join(base, path);
  const names = await fs.readdir(directory);
  return Promise.all(names.map(async name => new File([await fs.readFile(join(directory, name))], name)));
}
function memory() {
  const values = new Map();
  return { values, async names() { return [...values.keys()]; },
    async read(name) { if (!values.has(name)) throw new Error('Datei fehlt'); return values.get(name); },
    async create(name, value) { if (values.has(name)) throw new Error('Datei belegt'); values.set(name, value); } };
}
async function adapter(file, progress) {
  progress({ phase: 'Datei lesen', done: 0, total: file.size });
  const parsed = await parseCSV(file.name, await file.arrayBuffer(), (phase, done, total) => progress({ phase, done, total }));
  return { parsed, payload: await encodePartition(parsed.partition) };
}
function hooks(ledger, journal, override = {}) {
  return { ledger, journal, parse: adapter, aborted: () => false, progress: () => {}, result: () => {}, begun: () => {}, ...override };
}

test('Deutsche Formatierung ist explizit, exakt und unabhängig von Browser-Locale', () => {
  assert.equal(locale.parseDate('29.02.2024'), '2024-02-29');
  assert.equal(locale.parseDate('29.02.2026'), null);
  assert.equal(locale.parseDate('2026-11-02'), null);
  assert.equal(locale.date('2026-11-02'), '02.11.2026');
  assert.equal(locale.date(null), 'Keine Daten');
  assert.equal(locale.isoWeek('2021-01-01'), 'KW 53 / 2020');
  assert.equal(locale.isoWeek('2026-01-01'), 'KW 01 / 2026');
  assert.equal(locale.time('2026-03-29T00:59:59Z'), '29.03.2026 01:59:59 MEZ (Europe/Berlin)');
  assert.equal(locale.time('2026-03-29T01:00:00Z'), '29.03.2026 03:00:00 MESZ (Europe/Berlin)');
  assert.equal(locale.time('2026-12-31T23:00:00Z'), '01.01.2027 00:00:00 MEZ (Europe/Berlin)');
  assert.equal(locale.time('2026-12-31T23:00:00'), '31.12.2026 23:00:00 (ohne Zeitzone)');
  assert.equal(locale.time(null), 'Keine Daten');
  assert.equal(locale.month('2026-11', true), 'November 2026');
  assert.equal(locale.parseMonth('11.2026'), '2026-11');
  assert.equal(locale.number(2145.6), '2.145,6');
  assert.equal(locale.money('-123456789123456789,0001'), '-123.456.789.123.456.789,0001 €');
  assert.equal(locale.exactCount('123456789123456789'), '123.456.789.123.456.789');
  assert.equal(locale.bytes(2_500_000), '2,5 MB');
});

test('12 Dateien, Wiederholung, gemischter Ordner und explizite Korrektur behalten alle Stände', async () => {
  const folder = memory();
  const ledger = await new KaLedger(folder).open(), journal = new BatchJournal(folder);
  const baseFiles = await load('Basis');
  const first = await execute(queue(baseFiles.reverse()), 'Ordner', hooks(ledger, journal));
  assert.equal(totals(first.results).successful, 12);
  assert.ok(first.results.every(item => item.ms > 0 && item.written > 0 && item.importedAt && item.completedAt));
  assert.deepEqual(first.info.files.map(item => item.execution), [...first.info.files.map(item => item.execution)].sort());
  const repeated = await execute(queue(baseFiles), 'Ordner', hooks(ledger, journal));
  assert.equal(totals(repeated.results).duplicate, 12);
  const mix = queue(await load('Sammeltest'));
  const mixed = await execute(mix, 'Ordner', hooks(ledger, journal));
  const sum = totals(mixed.results);
  assert.deepEqual([sum.successful, sum.duplicate, sum.errors, sum.conflicts, sum.unsupported], [1, 1, 1, 2, 1]);
  assert.match(mixed.results.find(item => item.state === 'Fehler').detail, /Zeile 2, Spalte AbrechnungID/);
  assert.equal(mixed.results.find(item => item.state === 'Fehler').readRows, 1);
  assert.equal(ledger.active().length, 13);
  assert.equal(ledger.entries.length, 13);
  const chosen = mix.find(item => item.conflictHash && item.file.name.includes('(1)'));
  const old = ledger.active().find(item => item.kind === 'KA_003' && item.execution === '2026-11-16');
  const correction = await execute([chosen], 'Bestätigung', hooks(ledger, journal), { hash: chosen.conflictHash, correction: true });
  assert.equal(correction.results[0].state, 'Korrektur übernommen');
  assert.equal(ledger.active().length, 13);
  assert.equal(ledger.entries.length, 14);
  assert.equal(ledger.active().find(item => item.kind === 'KA_003' && item.execution === '2026-11-16').previous, old.id);
  const reopen = new BatchJournal(folder);
  const history = await reopen.list();
  assert.equal(history.length, 4);
  assert.deepEqual((await reopen.open(mixed.info)).results, mixed.results);
  assert.doesNotMatch(copyInfo(mixed.info, mixed.results, mixed.end), /\.csv|SYN-V01|SYN-A78/);
});

test('Auch ohne Altstand werden konkurrierende Dateien zurückgestellt', async () => {
  const folder = memory(), ledger = await new KaLedger(folder).open();
  const result = await execute(queue((await load('Sammeltest')).filter(file => /16 \(/.test(file.name))),
    'Ordner', hooks(ledger, new BatchJournal(folder)));
  assert.equal(totals(result.results).conflicts, 2);
  assert.equal(ledger.entries.length, 0);
});

test('Abbruch in kritischer Schreibphase bestätigt genau den laufenden Stand und markiert den Rest nachvollziehbar abgebrochen', async () => {
  const folder = memory();
  let stopped = false;
  const create = folder.create;
  folder.create = async (name, value) => {
    await create.call(folder, name, value);
    if (name.startsWith('ka-index-')) stopped = true;
  };
  const ledger = await new KaLedger(folder).open(), journal = new BatchJournal(folder);
  const files = (await load('Basis')).slice(0, 3);
  const result = await execute(queue(files), 'Ordner', hooks(ledger, journal, { aborted: () => stopped }));
  assert.equal(result.end.state, 'Abgebrochen');
  assert.deepEqual(result.results.map(item => item.state), ['Übernommen', 'Abgebrochen', 'Abgebrochen']);
  assert.deepEqual((await journal.open(result.info)).results, result.results);
  const reopened = await new KaLedger(folder).open();
  const replay = await execute(queue(files), 'Ordner', hooks(reopened, journal));
  assert.deepEqual(replay.results.map(item => item.state), ['Dublette', 'Übernommen', 'Übernommen']);
});

test('Worker-Abbruch und systemischer Schreibfehler bleiben von einzelnen CSV-Fehlern getrennt', async () => {
  const folder = memory();
  const ledger = await new KaLedger(folder).open(), journal = new BatchJournal(folder);
  const files = (await load('Basis')).slice(0, 3);
  let stop = false;
  const abort = await execute(queue(files), 'Ordner', hooks(ledger, journal, {
    parse: async () => { stop = true; throw new DOMException('Abbruch', 'AbortError'); },
    aborted: () => stop,
  }));
  assert.deepEqual(abort.results.map(item => item.state), ['Abgebrochen', 'Abgebrochen', 'Abgebrochen']);
  const create = folder.create;
  folder.create = async (name, value) => {
    if (name.startsWith('ka-index-')) throw new Error('simulated storage fault');
    await create.call(folder, name, value);
  };
  const failed = await execute(queue(files), 'Ordner', hooks(ledger, journal));
  assert.equal(failed.end.state, 'Angehalten');
  assert.deepEqual(failed.results.map(item => item.state), ['Speicherung prüfen', 'Nicht verarbeitet', 'Nicht verarbeitet']);
  assert.equal((await new KaLedger(folder).open()).entries.length, 0);
});

test('Ein fehlender Partitionsinhalt sperrt Neuberechnung und fachliche Sicherung', async () => {
  const folder = memory();
  const ledger = await new KaLedger(folder).open();
  const input = (await load('Basis'))[0];
  const { parsed } = await adapter(input, () => {});
  const { entry } = await ledger.import(parsed, false);
  folder.values.delete('ka-part-' + entry.payloadHash + '.json');
  const reopened = await new KaLedger(folder).open();
  assert.equal(reopened.rejected, 1);
  assert.throws(() => reopened.assertReadableHistory(), /unvollständig/);
  await assert.rejects(reopened.backup(), /unvollständig/);
});

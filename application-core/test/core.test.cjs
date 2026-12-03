'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { digest } = require('../dist/test/contracts.cjs');
const { syntheticOrders } = require('../dist/test/importer.cjs');
const { stockProvider, filteredSeries } = require('../dist/test/kpi.cjs');
const { prepareRelease, publish, viewerPackage } = require('../dist/test/publish.cjs');
const { openPackage, scanReleases, partName, commitName } = require('../dist/test/release.cjs');
const { comparableMeasurements, Operation } = require('../dist/test/observability.cjs');
const { emptyWorkspace, withImport, folderDataStore, encodeWorkspace, decodeWorkspace } = require('../dist/test/workspace.cjs');

const buffer = text => new TextEncoder().encode(text).buffer;
const parse = text => syntheticOrders.parse(buffer(text), () => {});
const header = 'STICHTAG;AUFTRAG;GESELLSCHAFT;SPARTE';
const fixture = file => fs.readFile(join(__dirname, '../fixtures', file), 'utf8');
const first = async () => parse(await fixture('01-Drei-Stichtage.csv'));
const filtered = (partitions, overrides = {}) => filteredSeries(partitions, {
  from: '', to: '', company: '', sector: '', ...overrides,
});
function memoryFiles() {
  const values = new Map();
  return {
    values,
    async names() { return [...values.keys()]; },
    async read(name) {
      if (!values.has(name)) throw new Error('Datei fehlt');
      return values.get(name);
    },
    async create(name, text) {
      if (values.has(name)) throw new Error('Datei existiert');
      values.set(name, text);
    },
  };
}

test('UTF-8/BOM, Anführungszeichen, semikolongetrennte Spalten und Fortschritt', async () => {
  const progress = [];
  const text = '\ufeff' + header + '\r\n"2026-11-09";"SYN-A1";"TEST-SÜD";"GAS"\r\n';
  const imported = await syntheticOrders.parse(buffer(text), (...args) => progress.push(args));
  assert.deepEqual(imported.rows, [{ date: '2026-11-09', key: 'SYN-A1', company: 'TEST-SÜD', sector: 'GAS' }]);
  assert.equal(imported.hash, await digest(buffer(text)));
  assert.deepEqual(progress.map(item => item[0]), ['struktur', 'pruefen', 'pruefen']);
  assert.ok(progress.at(-1)[1] > 0);
});

test('ungültige Datei, echtes Datum, doppelte Testschlüssel und Schutz gegen fremde Daten', async () => {
  await assert.rejects(parse(await fixture('03-Fehlerprobe.csv')), /Zeile 2/);
  await assert.rejects(parse('FALSCHE;SPALTEN\n'), /Spalten/);
  await assert.rejects(parse(header + '\n2026-11-09;KUNDE;TEST-NORD;GAS'), /Testwerte/);
  await assert.rejects(parse(header + '\n2026-11-09;SYN-1;TEST-NORD;GAS\n2026-11-09;SYN-1;TEST-SÜD;GAS'), /doppelt/);
  await assert.rejects(syntheticOrders.parse(Uint8Array.from([0xff]).buffer, () => {}), /UTF-8/);
});

test('Identischer Hash und überlappender Testschlüssel ändern den bisherigen Stand nicht', async () => {
  const imported = await first();
  const data = withImport(emptyWorkspace(), imported);
  await assert.rejects(async () => withImport(data, imported), /bereits übernommen/);
  const overlap = await parse(header + '\n2026-11-09;SYN-A1;TEST-NORD;STROM');
  assert.throws(() => withImport(data, overlap), /schon vorhanden/);
  assert.equal(data.imports[0].rows.length, 18);
  assert.equal(withImport(data, await parse(await fixture('02-Neuer-Stichtag.csv'))).imports.length, 2);
});

test('Bestand, Bewegungen, Zeitfilter und fehlende Gruppen haben feste Referenzwerte', async () => {
  const partitions = stockProvider.compute((await first()).rows);
  assert.deepEqual(filtered(partitions).map(row => [row.stock, row.arrivals, row.departures]),
    [[5, null, null], [7, 3, 1], [6, 1, 2]]);
  assert.deepEqual(filtered(partitions, { company: 'TEST-NORD', sector: 'STROM', from: '2026-11-16' })
    .map(row => [row.stock, row.arrivals, row.departures]), [[3, 2, 1], [2, 0, 1]]);
  assert.equal(filtered(stockProvider.compute((await first()).rows.slice(0, 2)))[0].stock, null);
  assert.equal(filtered(partitions, { from: '2026-12-01' }).length, 0);
});

test('Bis zum letzten Marker bleibt Version 1 für zehn unabhängige Lesevorgänge sichtbar', async () => {
  const partitions = stockProvider.compute((await first()).rows);
  const files = memoryFiles();
  const firstVersion = await prepareRelease(partitions, 'compact', 1);
  await publish(files, firstVersion);
  const second = await prepareRelease(partitions, 'wide', 2);
  await assert.rejects(publish(files, second, async () => {
    const readers = await Promise.all(Array.from({ length: 10 }, () => scanReleases(files)));
    assert.ok(readers.every(state => state.staged === 1 && state.valid[0].manifest.generation === 1));
    throw new Error('absichtlich unterbrochen');
  }), /unterbrochen/);
  assert.equal((await scanReleases(files)).valid[0].manifest.generation, 1);
  const retry = await prepareRelease(partitions, 'wide', 2);
  await publish(files, retry);
  const rollback = await prepareRelease(partitions, 'compact', 3, firstVersion.manifest.id);
  await publish(files, rollback);
  const current = await scanReleases(files);
  assert.deepEqual(current.valid.map(item => item.manifest.generation), [3, 2, 1]);
  assert.equal(current.valid[0].manifest.rollbackOf, firstVersion.manifest.id);
});

test('Kaputte Nutzlast, doppelte Generationen und bereits belegte Marker werden erkannt', async () => {
  const partitions = stockProvider.compute((await first()).rows);
  const files = memoryFiles();
  const v1 = await prepareRelease(partitions, 'wide', 1);
  await publish(files, v1);
  const v2 = await prepareRelease(partitions, 'wide', 2);
  await publish(files, v2);
  const copy = await prepareRelease(partitions, 'wide', 2);
  await assert.rejects(publish(files, copy), /inzwischen verändert/);
  files.values.set(commitName(copy.manifest.id, 2), JSON.stringify(copy.marker));
  assert.equal((await scanReleases(files)).conflicted, true);
  files.values.delete(commitName(copy.manifest.id, 2));
  files.values.set(partName(v2.manifest.id, partitions[0].date), '{}');
  const recovered = await scanReleases(files);
  assert.equal(recovered.rejected, 1);
  assert.equal(recovered.highestMarker, 2);
  assert.equal(recovered.valid[0].manifest.generation, 1);
});

test('Viewer-Paket lässt Rohdaten selbst bei nachberechneten Prüfsummen nicht passieren', async () => {
  const partitions = stockProvider.compute((await first()).rows);
  const prepared = await prepareRelease(partitions, 'compact', 1);
  const text = viewerPackage(prepared);
  assert.equal((await openPackage(text)).partitions.length, 3);
  assert.doesNotMatch(text, /SYN-A1|measurement|operation/);
  await assert.rejects(openPackage(text.replace('TEST-NORD', 'TEST-NEU')), /unvollständig|verändert/);
  const extended = structuredClone(partitions);
  extended[0].groups[0].key = 'SYN-A1';
  await assert.rejects(prepareRelease(extended, 'compact', 1), /unzulässige Felder/);
  await assert.rejects(openPackage(await encodeWorkspace(emptyWorkspace(), 0)), /Dashboard-Paket/);
});

test('Arbeitsordner-Neustart, Sicherung und Wiederöffnung nach kaputtem Journalstand', async () => {
  const files = memoryFiles();
  const firstInstance = folderDataStore(files);
  await firstInstance.load();
  const data = { ...withImport(emptyWorkspace(), await first()), layout: 'wide' };
  await firstInstance.save(data);
  const secondInstance = folderDataStore(files);
  assert.deepEqual((await secondInstance.load()).data, data);
  await secondInstance.save({ ...data, layout: 'compact' });
  await assert.rejects(firstInstance.save(data), /anderen Sitzung/);
  const newest = (await files.names()).find(name => name.startsWith('arbeitsstand-0000002'));
  files.values.set(newest, '{}');
  const fallback = await folderDataStore(files).load();
  assert.equal(fallback.invalid, 1);
  assert.equal(fallback.data.layout, 'wide');
  assert.deepEqual((await decodeWorkspace(await encodeWorkspace(data, 0))).data, data);
});

test('Protokoll erfasst getrennte Laufzeiten und zeigt Perzentile erst ab 20 vergleichbaren Messungen', () => {
  const op = new Operation();
  op.log('Info', 'Import', 'Synthetische Datei geprüft');
  op.measure('Import', performance.now(), 10, 5);
  assert.equal(op.events[0].operation, op.metrics[0].operation);
  const times = Array.from({ length: 20 }, (_, ms) => ({ ...op.metrics[0], ms: ms + 1 }));
  assert.equal(comparableMeasurements(times.slice(1))[0].p95, null);
  assert.deepEqual(comparableMeasurements(times.concat([{ ...times[0], bytes: 11 }])).map(item => [item.n, item.median, item.p95]),
    [[20, 10, 19], [1, null, null]]);
});

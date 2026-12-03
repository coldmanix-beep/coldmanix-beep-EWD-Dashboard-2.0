'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const init = require('sql.js');
const core = require('../src/core.js');
const id = n => n.toString(16).padStart(32, '0');

test('synthetische SQLite- und Partitionsabfrage gegen festen Referenzwert', async () => {
  const SQL = await init();
  const rows = core.fixture(25);
  const expected = { count: 3, sum: 2628, idSum: 39 };
  const documented = require('../fixtures/synthetic-25.json');
  assert.deepEqual(documented.rows, rows);
  assert.deepEqual(documented.expected, expected);
  assert.deepEqual(core.reference(rows, 0), expected);
  assert.deepEqual(core.queryPartition(core.partitionFiles(rows).get('part-0.json')), expected);
  const reopened = new SQL.Database(core.sqliteImage(SQL, rows));
  try {
    assert.deepEqual(core.querySqlite(reopened, 0), expected);
    assert.deepEqual(core.querySqlite(reopened, 12), { count: 0, sum: 0, idSum: 0 });
  } finally {
    reopened.close();
  }
});

test('Benchmark prüft dieselbe Referenz in beiden Formaten und variiert die Reihenfolge', async () => {
  const results = await core.benchmark(await init(), core.fixture(100), core.memoryStore(), 2);
  assert.equal(results.length, 2);
  assert.deepEqual(results.map(item => item.order[0]), ['partitions', 'sqlite']);
  for (const sample of results) {
    for (const name of ['partitions', 'sqlite']) {
      assert.deepEqual(sample[name].result, sample.expected);
      assert.deepEqual(sample[name].warm, sample.expected);
      assert.ok(sample[name].writtenBytes >= sample[name].readBytes);
    }
  }
  assert.equal(core.percentile([5, 1, 3], 0.5), 3);
  assert.ok(Math.abs(core.percentile([1, 3, 5], 0.95) - 4.8) < 1e-10);
});

test('Leser sehen bis zum Marker Version 1 und behalten sie als Rückfallversion', async () => {
  const store = core.memoryStore();
  await core.publish(store, await core.makePackage(id(1), 1));
  let resume;
  const blocked = new Promise(resolve => { resume = resolve; });
  let stage;
  const staged = new Promise(resolve => { stage = resolve; });
  const writing = core.publish(store, await core.makePackage(id(2), 2), () => {
    stage();
    return blocked;
  });
  await staged;
  try {
    const readers = await Promise.all(Array.from({ length: 10 }, () => core.listReleases(store)));
    assert.ok(readers.every(state => state.current.id === id(1)));
  } finally {
    resume();
    await writing;
  }
  assert.equal((await core.listReleases(store)).current.id, id(2));
  assert.deepEqual((await core.listReleases(store)).valid.map(item => item.generation), [2, 1]);
});

test('Unterbrechung, defekter Marker und defekte Nutzlast verdrängen Version 1 nicht', async () => {
  const store = core.memoryStore();
  await core.publish(store, await core.makePackage(id(1), 1));
  const packet = await core.makePackage(id(2), 2);
  await assert.rejects(core.publish(store, packet, () => { throw new Error('Abbruch'); }), /Abbruch/);
  assert.equal((await core.listReleases(store)).current.id, id(1));
  assert.ok((await store.list()).includes(core.releaseDataName(id(2))));
  await assert.rejects(core.publish(store, packet), /existiert bereits/);
  await store.write(core.markerName(id(2)), core.utf8('{'));
  assert.equal((await core.listReleases(store)).rejected.length, 1);
  await core.publish(store, await core.makePackage(id(3), 2));
  await store.write(core.releaseDataName(id(3)), core.utf8('{}'));
  const state = await core.listReleases(store);
  assert.equal(state.current.id, id(1));
  assert.equal(state.rejected.length, 2);
});

test('Gleiche höchste Generation erfordert manuelle Auflösung', async () => {
  const store = core.memoryStore();
  for (const n of [1, 2]) await core.publish(store, await core.makePackage(id(n), 1));
  const state = await core.listReleases(store);
  assert.equal(state.ambiguous, true);
  assert.equal(state.current, null);
});

test('Manuelles Paket weist Manipulation und falsches Schema ab', async () => {
  const packet = await core.makePackage(id(1), 1);
  assert.equal((await core.openPackage(packet)).generation, 1);
  await assert.rejects(core.openPackage({ ...packet, payload: packet.payload + ' ' }), /prüfsumme/);
  const payload = JSON.stringify({ ...JSON.parse(packet.payload), format: 'extern' });
  await assert.rejects(core.openPackage({ payload, sha256: await core.sha256(core.utf8(payload)) }), /Paketinhalt/);
});

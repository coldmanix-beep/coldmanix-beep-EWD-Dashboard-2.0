'use strict';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const utf8 = (text) => encoder.encode(text);
const jsonBytes = (value) => utf8(JSON.stringify(value));
const fromJson = (bytes) => JSON.parse(decoder.decode(bytes));
const hex = (bytes) => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');

async function sha256(bytes) {
  return hex(await globalThis.crypto.subtle.digest('SHA-256', bytes));
}

function fixture(rowCount) {
  return Array.from({ length: rowCount }, (_, id) => [
    id + 1,
    id % 12,
    (id * 73) % 10000,
    'SYNTHETISCH-' + String(id + 1).padStart(8, '0') + '-OFFLINE-TECHNICAL-LAB-' + 'X'.repeat(38),
  ]);
}

function addRow(summary, row) {
  summary.count += 1;
  summary.sum += row[2];
  summary.idSum += row[0];
  return summary;
}

function reference(rows, partition) {
  return rows.filter(row => row[1] === partition).reduce(addRow, { count: 0, sum: 0, idSum: 0 });
}

function partitionFiles(rows) {
  const groups = Array.from({ length: 12 }, () => []);
  for (const row of rows) groups[row[1]].push(row);
  return new Map(groups.map((group, i) => ['part-' + i + '.json', jsonBytes(group)]));
}

function queryPartition(bytes) {
  return fromJson(bytes).reduce(addRow, { count: 0, sum: 0, idSum: 0 });
}

function sqliteImage(SQL, rows) {
  const database = new SQL.Database();
  try {
    database.run('CREATE TABLE fixture (id INTEGER PRIMARY KEY, bucket INTEGER NOT NULL, amount INTEGER NOT NULL, label TEXT NOT NULL); BEGIN');
    const insert = database.prepare('INSERT INTO fixture VALUES (?, ?, ?, ?)');
    try {
      for (const row of rows) insert.run(row);
    } finally {
      insert.free();
    }
    database.run('CREATE INDEX fixture_bucket ON fixture(bucket); COMMIT');
    return database.export();
  } finally {
    database.close();
  }
}

function querySqlite(database, partition) {
  const [[count, sum, idSum]] = database.exec(
    'SELECT COUNT(*), COALESCE(SUM(amount), 0), COALESCE(SUM(id), 0) FROM fixture WHERE bucket = ?',
    [partition],
  )[0].values;
  return { count, sum, idSum };
}

function timed(results, key, fn) {
  const start = performance.now();
  const result = fn();
  results[key] = performance.now() - start;
  return result;
}

async function timedAsync(results, key, fn) {
  const start = performance.now();
  const result = await fn();
  results[key] = performance.now() - start;
  return result;
}

function memoryStore() {
  const files = new Map();
  return {
    async write(name, bytes) { files.set(name, bytes.slice()); },
    async read(name) {
      if (!files.has(name)) throw new Error('Datei fehlt: ' + name);
      return files.get(name).slice();
    },
    async list() { return Array.from(files.keys()); },
  };
}

async function benchmark(SQL, rows, store, sampleCount = 5, progress = () => {}) {
  const samples = [];
  for (let trial = 0; trial < sampleCount; trial += 1) {
    const partition = (trial * 5 + 2) % 12;
    const target = 'part-' + partition + '.json';
    const expected = reference(rows, partition);

    async function partitions() {
      const ms = {};
      const files = timed(ms, 'encodeMs', () => partitionFiles(rows));
      await timedAsync(ms, 'writeMs', async () => {
        for (const [name, bytes] of files) await store.write(name, bytes);
      });
      const bytes = await timedAsync(ms, 'readMs', () => store.read(target));
      const cold = timed(ms, 'openMs', () => fromJson(bytes));
      const query = () => cold.reduce(addRow, { count: 0, sum: 0, idSum: 0 });
      const result = timed(ms, 'queryMs', query);
      const warm = timed(ms, 'warmQueryMs', query);
      return { ...ms, writtenBytes: [...files.values()].reduce((sum, item) => sum + item.length, 0), readBytes: bytes.length, result, warm };
    }

    async function sqlite() {
      const ms = {};
      const image = timed(ms, 'encodeMs', () => sqliteImage(SQL, rows));
      await timedAsync(ms, 'writeMs', () => store.write('fixture.sqlite', image));
      const bytes = await timedAsync(ms, 'readMs', () => store.read('fixture.sqlite'));
      const database = timed(ms, 'openMs', () => new SQL.Database(bytes));
      try {
        const query = () => querySqlite(database, partition);
        const result = timed(ms, 'queryMs', query);
        const warm = timed(ms, 'warmQueryMs', query);
        return { ...ms, writtenBytes: image.length, readBytes: bytes.length, result, warm };
      } finally {
        database.close();
      }
    }

    const order = trial % 2 ? ['sqlite', 'partitions'] : ['partitions', 'sqlite'];
    const run = { sqlite, partitions };
    const results = {};
    for (const name of order) {
      const item = await run[name]();
      for (const result of [item.result, item.warm]) {
        if (JSON.stringify(result) !== JSON.stringify(expected)) throw new Error('Referenzabweichung: ' + name);
      }
      results[name] = item;
    }
    samples.push({ partition, expected, order, ...results });
    progress(samples.length, sampleCount);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return samples;
}

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  return sorted[lower] + (sorted[Math.ceil(position)] - sorted[lower]) * (position - lower);
}

const releaseIds = /^[a-f0-9]{32}$/;
const releaseDataName = id => 'release-' + id + '.json';
const markerName = id => 'commit-' + id + '.json';

function validateReleaseData(value) {
  if (value?.format !== 'ewd-lab-v1' || typeof value.id !== 'string' || !releaseIds.test(value.id) ||
      !Number.isSafeInteger(value.generation) || value.generation < 1 ||
      value.fixture !== 'SYNTHETISCH') {
    throw new Error('Ungültiger synthetischer Paketinhalt');
  }
  return { format: value.format, id: value.id, generation: value.generation, fixture: value.fixture };
}

async function makePackage(id, generation) {
  const value = validateReleaseData({ format: 'ewd-lab-v1', id, generation, fixture: 'SYNTHETISCH' });
  const payload = JSON.stringify(value);
  return { payload, sha256: await sha256(utf8(payload)) };
}

async function openPackage(packet) {
  if (typeof packet?.payload !== 'string' || packet.sha256 !== await sha256(utf8(packet.payload))) {
    throw new Error('Paketprüfsumme ungültig');
  }
  return validateReleaseData(JSON.parse(packet.payload));
}

async function publish(store, packet, beforeCommit = async () => {}) {
  const release = await openPackage(packet);
  const { id } = release;
  if ((await store.list()).some(name => name === markerName(id) || name === releaseDataName(id))) {
    throw new Error('Release-ID existiert bereits');
  }
  const bytes = jsonBytes(packet);
  await store.write(releaseDataName(id), bytes);
  const digest = await sha256(bytes);
  if (await sha256(await store.read(releaseDataName(id))) !== digest) {
    throw new Error('Geschriebene Nutzlast weicht ab');
  }
  await beforeCommit();
  await store.write(markerName(id), jsonBytes({ id, sha256: digest }));
}

async function listReleases(store) {
  const valid = [];
  const rejected = [];
  for (const name of (await store.list()).sort()) {
    const match = /^commit-([a-f0-9]{32})\.json$/.exec(name);
    if (!match) continue;
    const [, id] = match;
    try {
      const marker = fromJson(await store.read(name));
      const bytes = await store.read(releaseDataName(id));
      if (marker.id !== id || marker.sha256 !== await sha256(bytes)) throw new Error('Integritätsprüfung fehlgeschlagen');
      const release = await openPackage(fromJson(bytes));
      if (release.id !== id) throw new Error('Release-ID abweichend');
      valid.push(release);
    } catch (error) {
      rejected.push({ id, reason: error.name });
    }
  }
  valid.sort((a, b) => b.generation - a.generation || a.id.localeCompare(b.id));
  const ambiguous = valid.length > 1 && valid[0].generation === valid[1].generation;
  return { valid, rejected, ambiguous, current: ambiguous ? null : valid[0] ?? null };
}

if (typeof module !== 'undefined') {
  module.exports = {
    utf8, jsonBytes, fromJson, sha256, fixture, reference, partitionFiles, queryPartition,
    sqliteImage, querySqlite, memoryStore, benchmark, percentile, makePackage, openPackage,
    publish, listReleases, markerName, releaseDataName,
  };
}

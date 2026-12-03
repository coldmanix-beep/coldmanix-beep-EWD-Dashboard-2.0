'use strict';

const { mkdtemp, mkdir, writeFile, readFile, readdir, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { KaLedger } = require('../dist/ka/test/ledger.cjs');
const { parseCSV } = require('../dist/ka/test/schema.cjs');
const { analysisSession, calculate } = require('../dist/ka/test/analysis.cjs');
const { csv, name, values } = require('./fixtures-ka.cjs');

const buffer = text => new TextEncoder().encode(text).buffer;
const elapsed = start => performance.now() - start;
const iso = d => d.toISOString().slice(0, 10);
const local = date => date.split('-').reverse().join('.');
const invoiceId = (week, index) => 'SYN-R' + week + '-' + index.toString(36).padStart(6, '0');
const orderId = index => 'SYN-A' + index.toString(36).padStart(6, '0');

function sample({ target, date, week }) {
  const localDate = local(date);
  const generate = index => values.invoice(invoiceId(week, index), orderId(Math.floor(index / 2)), 'SYN-V', localDate,
    { EXPORT_GRUND: 'Synthetische Messzeile aus der reproduzierbaren EWD-Speicherprüfung' });
  const rowBytes = Buffer.byteLength(csv('KA_001', [generate(0)])) - Buffer.byteLength(csv('KA_001', [])) + 1;
  return csv('KA_001', Array.from({ length: Math.ceil(target / rowBytes) }, (_, index) => generate(index)));
}

function actualFolder(path) {
  const io = { read: 0, written: 0 };
  return {
    io,
    async names() { return readdir(path); },
    async read(name) {
      const data = await readFile(join(path, name));
      io.read += data.length;
      return data.toString('utf8');
    },
    async create(name, data) {
      await writeFile(join(path, name), data, { flag: 'wx' });
      io.written += Buffer.byteLength(data);
    },
  };
}

async function sizeRuns(top) {
  const results = [];
  for (const target of [2_000_000, 10_000_000, 30_000_000]) {
    const path = join(top, String(target));
    await mkdir(path);
    await writeFile(join(path, 'source.csv'), sample({ target, date: '2026-11-02', week: '00' }));
    const disk = await new KaLedger(actualFolder(path)).open();
    const start = performance.now();
    const source = await readFile(join(path, 'source.csv'), 'utf8');
    const beforeParse = performance.now();
    const parsed = await parseCSV(name('KA_001', '2026-11-02'), buffer(source));
    const parseMs = elapsed(beforeParse);
    const beforeSave = performance.now();
    await disk.import(parsed, false);
    const saveMs = elapsed(beforeSave);
    results.push({ inputBytes: parsed.bytes, rows: parsed.readRows, totalMs: elapsed(start), parseMs, saveMs,
      verifiedReadBytes: disk.io.read, persistedBytes: disk.io.written });
  }
  return results;
}

async function historyRun(top) {
  const partitioned = join(top, 'partitioned'), journalCopy = join(top, 'journal-copy');
  await mkdir(partitioned);
  await mkdir(journalCopy);
  const partitionFiles = actualFolder(partitioned), fullFiles = actualFolder(journalCopy);
  const ledger = await new KaLedger(partitionFiles).open();
  const normalized = [];
  let partitionElapsed = 0, copyElapsed = 0;
  let revision = 0;
  const growth = [];
  for (let week = 0; week < 12; week++) {
    const date = iso(new Date(Date.UTC(2026, 8, 7 + week * 7)));
    const localDate = local(date), suffix = String(week).padStart(2, '0');
    const examples = {
      KA_001: sample({ target: 2_000_000, date, week: suffix }),
      KA_003: csv('KA_003', Array.from({ length: 200 }, (_, index) =>
        values.order(orderId(index), 'SYN-V', { Fehlergrund: 'Synthetischer Stand ' + date }))),
      KA_005: csv('KA_005', [values.forecast(200 + week, 'zum Monatsende')]),
      KA_006: csv('KA_006', Array.from({ length: 200 }, (_, index) =>
        values.invoice(invoiceId(suffix, index), orderId(Math.floor(index / 2)), 'SYN-V', localDate, { FEHLERGRUND: 'Test' }))),
    };
    for (const [kind, text] of Object.entries(examples)) {
      const parsed = await parseCSV(name(kind, date), buffer(text));
      const p3Start = performance.now();
      await ledger.import(parsed, false);
      partitionElapsed += elapsed(p3Start);
      normalized.push(parsed.partition);
      const fullStart = performance.now();
      const contents = JSON.stringify(normalized);
      await fullFiles.create('copy-' + ++revision + '.json', contents);
      assert.equal(await fullFiles.read('copy-' + revision + '.json'), contents);
      copyElapsed += elapsed(fullStart);
    }
    growth.push({ weeks: week + 1, partitionedBytes: partitionFiles.io.written, fullCopyBytes: fullFiles.io.written });
  }
  const p3Restart = actualFolder(partitioned);
  let start = performance.now();
  const reopened = await new KaLedger(p3Restart).open();
  const p3RestartMs = elapsed(start), p3RestartBytes = p3Restart.io.read;
  start = performance.now();
  const session = analysisSession('2026-11');
  const active = reopened.active();
  let index = 0;
  let latestDay;
  while (index < active.length) {
    const execution = active[index].execution;
    const batch = [];
    while (active[index]?.execution === execution) batch.push(await reopened.load(active[index++]));
    session.add(batch);
    latestDay = batch;
  }
  const result = session.finish();
  const p3QueryMs = elapsed(start), p3QueryBytes = p3Restart.io.read - p3RestartBytes;
  const fullRestart = actualFolder(journalCopy);
  start = performance.now();
  const all = JSON.parse(await fullRestart.read('copy-' + revision + '.json'));
  const fullRestartMs = elapsed(start);
  start = performance.now();
  const fullResult = calculate(all, '2026-11');
  const fullQueryMs = elapsed(start);
  assert.deepEqual(result, fullResult);
  const backupStarted = performance.now();
  const backup = await reopened.backup();
  const backupMs = elapsed(backupStarted);
  const backupPath = join(top, 'restored');
  await mkdir(backupPath);
  const restoreFiles = actualFolder(backupPath);
  const restore = await new KaLedger(restoreFiles).open();
  const restoreStarted = performance.now();
  await restore.restore(backup);
  const restoreMs = elapsed(restoreStarted);
  assert.equal(restore.active().length, 48);
  assert.deepEqual(await restore.load(restore.active().at(-1)), latestDay.at(-1));
  return {
    weeks: 12, growth, imports: revision, totalRows: normalized.reduce((sum, item) => sum + item.rows.length, 0),
    partitioned: { storageBytes: partitionFiles.io.written, writeMs: partitionElapsed, writeReadBytes: partitionFiles.io.read,
      restartMs: p3RestartMs, restartBytes: p3RestartBytes, queryMs: p3QueryMs, queryBytes: p3QueryBytes },
    fullCopy: { storageBytes: fullFiles.io.written, writeMs: copyElapsed, writeReadBytes: fullFiles.io.read,
      restartMs: fullRestartMs, restartBytes: fullRestart.io.read, queryMs: fullQueryMs, queryBytes: 0 },
    backup: { bytes: Buffer.byteLength(backup), backupMs, restoreMs, restoreBytes: restoreFiles.io.written },
    resultsEqual: true, finalInvoiceStock: result.series.at(-1).deltaStock,
  };
}

async function run() {
  const temp = await mkdtemp(join(tmpdir(), 'ewd-ka-benchmark-'));
  try {
    const output = { runtime: process.version, os: process.platform, filesystem: 'local temporary directory', sizes: await sizeRuns(temp) };
    output.history = await historyRun(temp);
    process.stdout.write(JSON.stringify(output, null, 2) + '\n');
  } finally { await rm(temp, { recursive: true, force: true }); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });

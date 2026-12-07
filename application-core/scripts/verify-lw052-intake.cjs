'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { openAsBlob } = require('node:fs');
const { basename, join } = require('node:path');
const { tmpdir } = require('node:os');
const { scratch } = require('../test/fs-scratch.cjs');
const { parseFile } = require('../dist/ka/test/csv-stream.cjs');
const { KaLedger } = require('../dist/ka/test/ledger.cjs');

async function main() {
  const [input, expectedRows, expectedHash] = process.argv.slice(2);
  assert.match(basename(input), /^LW_003_VERSORGERWECHSEL_BASE_[0-9-]+\.csv$/);
  const target = await fs.mkdtemp(join(tmpdir(), 'ewd052-intake-'));
  const storage = {
    names: () => fs.readdir(target),
    read: name => fs.readFile(join(target, name), 'utf8'),
    create: (name, value) => fs.writeFile(join(target, name), value, { flag: 'wx' }),
  };
  try {
    const file = new File([await openAsBlob(input)], basename(input));
    const store = await new KaLedger(storage).open();
    const start = performance.now(), phases = {};
    const parsed = await parseFile(file, (text, segment) => store.stage(text, segment),
      (phase, done, total) => { phases[phase] = { done, total, elapsedMs: Math.round(performance.now() - start) }; },
      undefined, scratch(target));
    assert.equal(store.active().length, 0);
    assert.equal(parsed.parsed.storedRows, Number(expectedRows));
    if (expectedHash) assert.equal(parsed.parsed.hash, expectedHash);
    const imported = await store.import(parsed.parsed, false, parsed.payload);
    assert.equal(imported.state, 'new');
    const reopened = await new KaLedger(storage).open();
    const [active] = reopened.active();
    const sectors = {};
    let read = 0;
    const { cell } = require('../dist/ka/test/schema.cjs');
    for await (const { partition } of reopened.parts(active)) {
      read += partition.rows.length;
      for (const row of partition.rows) {
        const sector = cell('LW_003', row, 'SPARTE') ?? 'Unbekannt';
        sectors[sector] = (sectors[sector] ?? 0) + 1;
      }
    }
    assert.equal(read, Number(expectedRows));
    assert.ok(!(await storage.names()).some(name => name.startsWith('ewd-import-staging-')));
    console.log(JSON.stringify({ node: process.version, inputBytes: file.size, originalSha256: parsed.parsed.hash, rows: read,
      sectors, localSections: active.segmentCount, indexBytes: active.storedBytes, storedBytes: active.totalStoredBytes,
      phaseMs: phases, wallMs: Math.round(performance.now() - start), maxRssBytes: 1024 * process.resourceUsage().maxRSS }));
  } finally { await fs.rm(target, { recursive: true, force: true }); }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

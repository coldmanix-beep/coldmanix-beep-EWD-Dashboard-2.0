'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { generate, companionSources } = require('../scripts/fixtures-lw052-volume.cjs');
const { environment, prepare, choose, click, panel } = require('./browser-harness.cjs');

const supplied = process.env.EWD_LW052_VOLUME;
const combined = process.env.EWD_LW052_COMBINED === '1';
const rows = Number(process.env.EWD_LW052_ROWS ?? (supplied ? 3_000_000 : 66_000));
const gas = Number(process.env.EWD_LW052_GAS ?? 1_000_062);
const name = 'LW_003_VERSORGERWECHSEL_BASE_2026-12-07.csv';

test('Dateibasierter BASE bis zum abschnittsweise gelesenen Browser-Widget', { timeout: supplied ? 3_600_000 : 360_000 }, async () => {
  const temp = await fs.mkdtemp(join(tmpdir(), 'ewd052-browser-fixture-'));
  const env = await environment();
  let tick;
  let peakRss = 0, peakRenderer = 0;
  try {
    const file = supplied ?? join(temp, name);
    const expected = supplied ? { rows, population: { Gas: gas } } : await generate(file, rows, 385052, { matchedReference: combined });
    const context = await env.launch('de-DE'), admin = context.pages()[0], root = 'SYN-052-LARGE';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin, root, combined ? companionSources() : []);
    await admin.evaluate(() => {
      const transfer = document.createElement('input');
      transfer.type = 'file';
      transfer.id = 'fixture-transfer';
      document.body.append(transfer);
    });
    const input = admin.locator('#fixture-transfer');
    await input.setInputFiles(file);
    const bytes = await input.evaluate(async (control, { root, name }) => {
      const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
      const inbox = await base.getDirectoryHandle('02_IMPORT');
      const sink = await (await inbox.getFileHandle(name, { create: true })).createWritable();
      const original = control.files[0];
      await original.stream().pipeTo(sink);
      control.remove();
      return original.size;
    }, { root, name });
    if (rows >= 3_000_000) assert.ok(bytes >= 1024 ** 3);
    await choose(admin, root);
    await click(admin, 'dashboard-root', 'Stammordner verbunden');
    await panel(admin, 'wochenlauf');
    const start = performance.now();
    const sample = () => {
      const lines = execFileSync('ps', ['-C','chromium','-o','rss=,args='], { encoding: 'utf8' }).trim().split('\n')
        .filter(line => line.includes('--user-data-dir=' + env.profile));
      const rss = line => Number(line.trim().split(/\s+/,1)[0]) * 1024;
      peakRss = Math.max(peakRss, lines.reduce((sum,line) => sum + rss(line), 0));
      peakRenderer = Math.max(peakRenderer, ...lines.filter(line => line.includes('--type=renderer')).map(rss));
    };
    tick = setInterval(() => {
      try { sample(); } catch { /* The browser may have stopped between samples. */ }
      if (supplied) admin.locator('#week-progress-label').textContent({timeout:1500})
        .then(phase => console.log(JSON.stringify({ elapsedMs: Math.round(performance.now()-start), phase, peakRenderer, peakRss }))).catch(()=>{});
    }, supplied ? 15_000 : 2_000);
    await admin.locator('#week-run').click();
    try {
      await admin.waitForFunction(() => /Version 1 automatisch veröffentlicht|Import angehalten/.test(document.querySelector('#status').textContent),
        undefined, { timeout: supplied ? 2_400_000 : 240_000 });
    } catch (error) {
      console.error(await admin.locator('#status').textContent());
      console.error(await admin.locator('#week-progress-label').textContent());
      console.error(await admin.locator('#week-notes').textContent());
      throw error;
    }
    assert.match(await admin.locator('#status').textContent(), /Version 1 automatisch veröffentlicht/);
    const releasedMs = Math.round(performance.now() - start);
    const index = await admin.evaluate(async root => {
      const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
      const results = await base.getDirectoryHandle('04_RELEASE');
      for await (const [name, handle] of results.entries()) {
        if (!/^ka-view-[a-f0-9]{32}\.json$/.test(name)) continue;
        const file = await handle.getFile(), release = JSON.parse(await file.text());
        return { generation: release.generation, manifestBytes: file.size, index: release.slicedLw?.[0] };
      }
    }, root);
    assert.equal(index.generation, 1);
    assert.equal(index.index.metadata.rows, expected.rows);
    assert.ok(index.index.slices.length > 1);
    assert.ok(index.index.slices.every(block => block.bytes <= 8 * 1024 ** 2));

    const viewer = await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#lw-003'));
    await choose(viewer, root);
    await click(viewer, 'dashboard-root-read', 'Freigaben geprüft');
    const metric = viewer.locator('[data-binding="LW3-K01"] tbody td').nth(1);
    const localized = n => new Intl.NumberFormat('de-DE').format(n);
    await viewer.waitForFunction(expected => document.querySelectorAll('[data-binding="LW3-K01"] tbody td')[1]?.textContent === expected,
      localized(expected.rows), { timeout: supplied ? 950_000 : 90_000 });
    const viewerMs = Math.round(performance.now() - start - releasedMs);
    assert.equal(await viewer.locator('#board [data-widget]').count(), 14);
    await viewer.getByText('Fachfilter öffnen', { exact: true }).click();
    await viewer.locator('summary').filter({ hasText: /^Sparte ·/ }).click();
    await viewer.getByLabel('Gas', { exact: true }).check();
    await viewer.waitForFunction(expected => document.querySelectorAll('[data-binding="LW3-K01"] tbody td')[1]?.textContent === expected,
      localized(expected.population.Gas), { timeout: supplied ? 950_000 : 90_000 });
    assert.equal(await metric.textContent(), localized(expected.population.Gas));
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
    console.log(JSON.stringify({ rows, inputBytes: bytes, releaseMs: releasedMs, viewerMs, manifestBytes: index.manifestBytes,
      blocks: index.index.slices.length, maxBlockBytes: Math.max(...index.index.slices.map(block => block.bytes)),
      all: expected.rows, gas: expected.population.Gas, peakRss, peakRenderer }));
  } finally { clearInterval(tick); await env.close(); await fs.rm(temp, { recursive: true, force: true }); }
});

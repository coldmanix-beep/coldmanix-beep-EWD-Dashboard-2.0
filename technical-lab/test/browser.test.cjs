'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const http = require('node:http');
const { chromium } = require('playwright-core');

const artifact = process.env.EWD_LAB_HTML ?? join(__dirname, '../dist/EWD-Technical-Lab.html');
const loopback = process.env.EWD_LAB_TEST_MODE === 'loopback';

async function serveArtifact() {
  const html = await fs.readFile(artifact);
  const server = http.createServer((request, response) => {
    if (request.url !== '/lab.html') {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, entry: 'http://127.0.0.1:' + server.address().port + '/lab.html' };
}
const executablePath = process.env.EWD_CHROMIUM ?? '/usr/bin/chromium';

async function open(profile, entry) {
  const context = await chromium.launchPersistentContext(profile, {
    executablePath, chromiumSandbox: true, offline: !loopback,
  });
  const external = [];
  context.on('request', request => {
    if (/^https?:/i.test(request.url()) && request.url() !== entry) external.push(request.url());
  });
  if (loopback) {
    await context.route(/^https?:/i, route => route.request().url() === entry ? route.continue() : route.abort());
  }
  const page = context.pages()[0];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return { context, page, external, errors };
}

async function action(page, button, status, outcome = 'Pass') {
  await page.locator('#' + button).click();
  await page.waitForFunction(text => document.querySelector('#status').textContent === text ||
    document.querySelector('#status').textContent.endsWith(' · Fail'), status + ' · ' + outcome);
  const report = JSON.parse(await page.locator('#report').textContent());
  const last = report.records.at(-1);
  assert.equal(last.check, status);
  assert.equal(last.outcome, outcome, JSON.stringify(last));
  return last.details;
}

test((loopback ? 'Loopback-Testursprung' : 'Offline-Datei') + ': Worker/WASM, Benchmark, Paket und Cache nach Browserneustart', { timeout: 240000 }, async () => {
  const profile = await fs.mkdtemp(join(os.tmpdir(), 'ewd-chromium-'));
  let context;
  let server;
  try {
    let entry = pathToFileURL(artifact).href;
    if (loopback) ({ server, entry } = await serveArtifact());
    let run = await open(profile, entry);
    ({ context } = run);
    const { page } = run;
    await page.goto(entry);
    assert.equal(await page.title(), 'EWD Technical Lab');
    assert.deepEqual(await action(page, 'worker', 'Worker und SQLite/WASM'), { result: 42 });
    const details = await action(page, 'cache-write', 'Cache-Testwert gespeichert');
    await page.selectOption('#size', process.env.EWD_BENCHMARK_ROWS ?? '1200');
    const benchmark = await action(page, 'benchmark-memory', 'Speicherbenchmark');
    assert.equal(benchmark.samples.length, 5);
    for (const sample of benchmark.samples) {
      assert.deepEqual(sample.partitions.result, sample.expected);
      assert.deepEqual(sample.sqlite.result, sample.expected);
    }
    assert.equal(await page.locator('#summary table tr').count(), 7);
    if (process.env.EWD_BENCHMARK_JSON) {
      await fs.writeFile(process.env.EWD_BENCHMARK_JSON, JSON.stringify(benchmark, null, 2));
    }

    const download = page.waitForEvent('download');
    await action(page, 'package-export', 'Manuelles Paket erzeugt');
    const packagePath = await (await download).path();
    await page.locator('#package-import').setInputFiles(packagePath);
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Manuelles Paket geprüft · Pass');
    const bytes = JSON.parse(await fs.readFile(packagePath, 'utf8'));
    bytes.payload += ' ';
    await page.locator('#package-import').setInputFiles({
      name: 'synthetic-tampered.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bytes)),
    });
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Manuelles Paket geprüft · Fail');
    if (loopback) {
      // Browser-managed temporary filesystem for adapter coverage. The native picker,
      // Windows permissions and network storage are independent manual checks.
      const id = await page.evaluate(async () => {
        active = await createRun(await navigator.storage.getDirectory());
        return active.id;
      });
      assert.equal((await action(page, 'initial', 'Version 1 veröffentlicht')).current, 1);
      const reader = await context.newPage();
      await reader.goto(entry);
      await reader.evaluate(async runId => {
        const root = await navigator.storage.getDirectory();
        const folder = await root.getDirectoryHandle('ewd-lab-' + runId);
        active = { store: storeFor(folder), id: runId };
      }, id);
      await action(reader, 'recover', 'Neue Version 2 veröffentlicht', 'Fail');
      assert.equal((await action(reader, 'inspect', 'Gültige Versionen geprüft')).current, 1);
      assert.equal((await action(page, 'interrupt', 'Unterbrechung vor Freigabe')).current, 1);
      assert.equal((await action(reader, 'inspect', 'Gültige Versionen geprüft')).current, 1);
      assert.equal((await action(page, 'recover', 'Neue Version 2 veröffentlicht')).current, 2);
      assert.deepEqual((await action(reader, 'inspect', 'Gültige Versionen geprüft')).valid, [2, 1]);
      await page.selectOption('#size', '1200');
      assert.equal((await action(page, 'benchmark-folder', 'Ordnerbenchmark')).samples.length, 5);
      assert.equal((await action(page, 'cleanup', 'Eigene Testdateien gelöscht')).deleted, 19);
      const runExists = await page.evaluate(async runId => {
        const root = await navigator.storage.getDirectory();
        for await (const name of root.keys()) if (name === 'ewd-lab-' + runId) return true;
        return false;
      }, id);
      assert.equal(runExists, false);
    }
    assert.deepEqual(run.errors, []);
    assert.deepEqual(run.external, []);
    await context.close();
    context = undefined;

    run = await open(profile, entry);
    ({ context } = run);
    await run.page.goto(entry);
    assert.deepEqual(await action(run.page, 'cache-read', 'Cache-Testwert gelesen'), details);
    await action(run.page, 'cache-clear', 'Cache-Testwert gelöscht');
    await action(run.page, 'cache-read', 'Cache-Testwert gelesen', 'Fail');
    assert.deepEqual(run.errors, []);
    assert.deepEqual(run.external, []);
  } finally {
    await context?.close();
    if (server) await new Promise(resolve => server.close(resolve));
    await fs.rm(profile, { recursive: true, force: true });
  }
});

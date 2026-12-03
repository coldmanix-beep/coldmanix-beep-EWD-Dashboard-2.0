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
  const start = await fs.readFile(new URL('START_HIER.html', pathToFileURL(artifact)));
  const server = http.createServer((request, response) => {
    if (request.url !== '/lab.html' && request.url !== '/START_HIER.html') {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(request.url === '/lab.html' ? html : start);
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
  const allowed = new Set([entry, new URL('START_HIER.html', entry).href]);
  const external = [];
  context.on('request', request => {
    if (/^https?:/i.test(request.url()) && !allowed.has(request.url())) external.push(request.url());
  });
  if (loopback) {
    await context.route(/^https?:/i, route => allowed.has(route.request().url()) ? route.continue() : route.abort());
  }
  const page = context.pages()[0];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return { context, page, external, errors };
}

async function openStep(page, id) {
  const panel = page.locator('#step-' + id);
  if (!await panel.evaluate(element => element.open)) await panel.locator('summary').click();
}

async function action(page, button, status, outcome = 'Pass') {
  const control = page.locator('#' + button);
  const section = await control.evaluate(element => element.closest('details.step')?.id.slice(5));
  if (section) await openStep(page, section);
  await control.click();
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
    assert.match(await page.locator('header').textContent(), /1\.1\.0/);
    const guide = await context.newPage();
    await guide.goto(new URL('START_HIER.html', entry).href);
    assert.match(await guide.title(), /Start hier.*1\.1\.0/);
    assert.equal(await guide.locator('a').getAttribute('href'), 'EWD-Technical-Lab.html');
    await guide.close();

    assert.match(await page.locator('#guide-counts').textContent(), /0 bestanden.*9 offen/);
    await page.selectOption('#test-place', 'network');
    assert.match(await page.locator('#guide-next').textContent(), /Rechenfunktion prüfen/);
    assert.deepEqual(await action(page, 'worker', 'Worker und SQLite/WASM'), { result: 42 });
    assert.match(await page.locator('#guide-next').textContent(), /Testordner auswählen/);

    if (loopback) {
      // The browser-managed temporary filesystem covers the adapter in Chromium.
      // This substitute does not test the native picker, Windows ACLs or network storage.
      await page.evaluate(() => {
        window.showDirectoryPicker = async () => { throw new DOMException('Abbruch', 'AbortError'); };
      });
      await action(page, 'new-run', 'Testordner erstellt', 'Fail');
      assert.match(await page.locator('#guide-action').textContent(), /Auswahl wurde abgebrochen/);
      assert.match(await page.locator('#guide-counts').textContent(), /1 bestanden.*1 fehlgeschlagen.*7 offen/);
      await page.evaluate(() => {
        window.showDirectoryPicker = () => navigator.storage.getDirectory();
      });
      const { runId } = await action(page, 'new-run', 'Testordner erstellt');
      assert.match(await page.locator('#guide-counts').textContent(), /2 bestanden.*0 fehlgeschlagen.*7 offen/);
      assert.equal((await action(page, 'initial', 'Version 1 veröffentlicht')).current, 1);
      const reader = await context.newPage();
      await reader.goto(entry);
      await reader.evaluate(() => { window.showDirectoryPicker = () => navigator.storage.getDirectory(); });
      await openStep(reader, 'folder');
      await reader.locator('#run-id').fill(runId);
      assert.equal((await action(reader, 'reopen', 'Testlauf lesend geöffnet')).current, 1);
      await action(reader, 'recover', 'Neue Version 2 veröffentlicht', 'Fail');
      await action(page, 'reader-pass', 'Zweites Fenster laut Anwender geprüft');
      assert.equal((await action(page, 'interrupt', 'Unterbrechung vor Freigabe')).current, 1);
      assert.equal((await action(reader, 'inspect', 'Gültige Versionen geprüft')).current, 1);
      assert.equal((await action(page, 'recover', 'Neue Version 2 veröffentlicht')).current, 2);
      assert.deepEqual((await action(reader, 'inspect', 'Gültige Versionen geprüft')).valid, [2, 1]);
      await action(page, 'release-pass', 'Versionsfolge laut Anwender geprüft');
    }
    await openStep(page, 'measure');
    await page.selectOption('#size', process.env.EWD_BENCHMARK_ROWS ?? '1200');
    await page.evaluate(() => {
      const label = document.querySelector('#progress-label');
      window.observedProgress = [];
      new MutationObserver(() => window.observedProgress.push(label.textContent))
        .observe(label, { childList: true });
    });
    const benchmark = await action(page, 'benchmark-memory', 'Speicherbenchmark');
    assert.equal(benchmark.samples.length, 5);
    for (const sample of benchmark.samples) {
      assert.deepEqual(sample.partitions.result, sample.expected);
      assert.deepEqual(sample.sqlite.result, sample.expected);
    }
    assert.equal(await page.locator('#summary table tr').count(), 7);
    assert.equal(await page.locator('#measure-bar').getAttribute('value'), '5');
    assert.ok((await page.evaluate(() => window.observedProgress)).includes('1 von 5 Messrunden fertig'));
    if (process.env.EWD_BENCHMARK_JSON) {
      await fs.writeFile(process.env.EWD_BENCHMARK_JSON, JSON.stringify(benchmark, null, 2));
    }

    if (loopback) {
      await page.selectOption('#size', '1200');
      if (benchmark.rows !== 1200) await action(page, 'benchmark-memory', 'Speicherbenchmark');
      assert.equal((await action(page, 'benchmark-folder', 'Ordnerbenchmark')).samples.length, 5);
      const guardedFile = await page.evaluate(async () => {
        const name = 'lab-run.json';
        const backup = [...await active.store.read(name)];
        const handle = await active.folder.getFileHandle(name);
        const stream = await handle.createWritable();
        await stream.write('verändert');
        await stream.close();
        return backup;
      });
      await action(page, 'cleanup', 'Eigene Testdateien gelöscht', 'Fail');
      assert.match(await page.locator('#step-cleanup .step-result').textContent(), /unbekannte oder veränderte Dateien/);
      await page.evaluate(async bytes => {
        const handle = await active.folder.getFileHandle('lab-run.json');
        const stream = await handle.createWritable();
        await stream.write(Uint8Array.from(bytes));
        await stream.close();
      }, guardedFile);
      const runId = await page.locator('#run-id').inputValue();
      assert.equal((await action(page, 'cleanup', 'Eigene Testdateien gelöscht')).deleted, 19);
      const runExists = await page.evaluate(async id => {
        const root = await navigator.storage.getDirectory();
        for await (const name of root.keys()) if (name === 'ewd-lab-' + id) return true;
        return false;
      }, runId);
      assert.equal(runExists, false);
    }

    const details = await action(page, 'cache-write', 'Cache-Testwert gespeichert');
    assert.match(await page.locator('#guide-action').textContent(), /Schließen Sie nun alle Fenster/);
    assert.deepEqual(run.errors, []);
    assert.deepEqual(run.external, []);
    await context.close();
    context = undefined;

    run = await open(profile, entry);
    ({ context } = run);
    await run.page.goto(entry);
    await action(run.page, 'resume-checks', 'Prüfstand nach Nutzer-Neustart wieder geöffnet');
    assert.equal(await run.page.locator('#test-place').inputValue(), 'network');
    assert.deepEqual(await action(run.page, 'cache-read', 'Cache-Testwert gelesen'), details);
    await action(run.page, 'cache-clear', 'Cache-Testwert gelöscht');
    assert.equal(await run.page.locator('#step-cache .step-state').textContent(), 'Bestanden');

    const download = run.page.waitForEvent('download');
    await action(run.page, 'package-export', 'Manuelles Paket erzeugt');
    const packagePath = await (await download).path();
    await run.page.locator('#package-import').setInputFiles(packagePath);
    await run.page.waitForFunction(() => document.querySelector('#status').textContent === 'Manuelles Paket geprüft · Pass');
    assert.equal(await run.page.locator('#step-package .step-state').textContent(), 'Bestanden');
    const bytes = JSON.parse(await fs.readFile(packagePath, 'utf8'));
    bytes.payload += ' ';
    await run.page.locator('#package-import').setInputFiles({
      name: 'synthetic-tampered.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bytes)),
    });
    await run.page.waitForFunction(() => document.querySelector('#status').textContent === 'Manuelles Paket geprüft · Fail');
    assert.match(await run.page.locator('#step-package .step-result').textContent(), /erneut herunter/);
    await run.page.locator('#package-import').setInputFiles(packagePath);
    await run.page.waitForFunction(() => document.querySelector('#status').textContent === 'Manuelles Paket geprüft · Pass');
    if (loopback) assert.match(await run.page.locator('#guide-counts').textContent(), /9 bestanden.*0 fehlgeschlagen.*0 offen/);

    const readable = run.page.waitForEvent('download');
    await action(run.page, 'save-user-report', 'Lesbarer Prüfbericht erzeugt');
    const readableFile = await readable;
    assert.equal(readableFile.suggestedFilename(), 'EWD-Pruefbericht-1.1.0.txt');
    const plain = await fs.readFile(await readableFile.path(), 'utf8');
    assert.match(plain, /Auf einem Netzlaufwerk/);
    assert.match(plain, /1.200 Testzeilen|312.000 Testzeilen/);
    assert.match(plain, /Bestanden/);
    const raw = run.page.waitForEvent('download');
    await action(run.page, 'save-report', 'Prüfprotokoll erzeugt');
    const rawFile = await raw;
    assert.equal(rawFile.suggestedFilename(), 'EWD-Technisches-Protokoll-1.1.0.json');
    const protocol = JSON.parse(await fs.readFile(await rawFile.path(), 'utf8'));
    assert.equal(protocol.version, '1.1.0');
    assert.equal(protocol.environment.testPlace, 'network');
    assert.ok(protocol.records.some(entry => entry.check === 'Worker und SQLite/WASM'));
    assert.ok(protocol.records.some(entry => entry.action === 'benchmark-memory' && entry.details.samples.length === 5));
    if (loopback) assert.ok(protocol.records.some(entry => entry.details?.source === 'Anwenderbestätigung'));
    await action(run.page, 'cache-read', 'Cache-Testwert gelesen', 'Fail');
    assert.deepEqual(run.errors, []);
    assert.deepEqual(run.external, []);
  } finally {
    await context?.close();
    if (server) await new Promise(resolve => server.close(resolve));
    await fs.rm(profile, { recursive: true, force: true });
  }
});

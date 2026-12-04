'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const dist = process.env.EWD_P2_DIST ?? join(__dirname, '../dist');
const loopback = process.env.EWD_P2_MODE === 'loopback';
const executablePath = process.env.EWD_CHROMIUM ?? '/usr/bin/chromium';
const fixture = file => join(__dirname, '../fixtures', file + '.csv');

async function environment() {
  const profile = await fs.mkdtemp(join(os.tmpdir(), 'ewd-p2-chromium-'));
  const allowed = ['START_HIER.html', 'Admin.html', 'Dashboard.html'];
  const paths = Object.fromEntries(allowed.map(name => ['/' + name, join(dist, name)]));
  let base = pathToFileURL(dist + '/').href;
  let server;
  if (loopback) {
    server = http.createServer(async (req, res) => {
      if (!Object.hasOwn(paths, req.url)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(await fs.readFile(paths[req.url]));
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    base = 'http://127.0.0.1:' + server.address().port + '/';
  }
  const seenExternal = [];
  const pageErrors = [];
  let context;
  return {
    profile, url: name => new URL(name, base).href, seenExternal, pageErrors,
    async launch() {
      context = await chromium.launchPersistentContext(profile, {
        executablePath, chromiumSandbox: true, offline: !loopback,
      });
      const permitted = new Set(allowed.map(name => new URL(name, base).href));
      context.on('request', request => {
        if (/^https?:/i.test(request.url()) && !permitted.has(request.url())) seenExternal.push(request.url());
      });
      const observe = page => page.on('pageerror', error => pageErrors.push(error.message));
      context.on('page', observe);
      context.pages().forEach(observe);
      if (loopback) {
        await context.route(/^https?:/i, route => permitted.has(route.request().url()) ? route.continue() : route.abort());
        // Browser-internal test filesystem. The real chooser, Windows and SMB are separate field tests.
        await context.addInitScript(() => {
          window.showDirectoryPicker = async () => {
            if (window.testFolder === 'blocked') throw new DOMException('Test access denied', 'NotAllowedError');
            const root = await navigator.storage.getDirectory();
            const parent = await root.getDirectoryHandle(window.testFolder?.startsWith('nested') ? 'private' :
              window.testFolder ?? 'private', { create: true });
            if (window.testFolder === 'nested-results') return parent.getDirectoryHandle('results', { create: true });
            return parent;
          };
        });
      }
      return context;
    },
    async restart() { await context.close(); context = undefined; return this.launch(); },
    async close() {
      await context?.close();
      if (server) await new Promise(resolve => server.close(resolve));
      await fs.rm(profile, { recursive: true, force: true });
    },
  };
}

const heading = (page, id) => page.locator('#' + id + ' h1').waitFor();
async function panel(page, id) {
  await page.locator('nav a[href="#' + id + '"]').click();
  await heading(page, id);
}
async function status(page, match) {
  await page.waitForFunction(text => document.querySelector('#status').textContent.includes(text), match, { timeout: 15000 });
}
async function click(page, id, match) {
  await page.locator('#' + id).click();
  if (match) await status(page, match);
}
async function folder(page, name) {
  await page.evaluate(value => { window.testFolder = value; }, name);
}
async function importFixture(page, name, result) {
  await panel(page, 'import');
  await page.locator('#csv-input').setInputFiles(fixture(name));
  await click(page, 'import-run', result);
}
async function downloaded(page, id, match) {
  const ready = page.waitForEvent('download');
  await click(page, id, match);
  return ready;
}
async function pickVersion(page, generation) {
  await click(page, 'refresh-results', 'Versionsliste aktualisiert');
  const label = await page.locator('#version option').filter({ hasText: new RegExp('^Version ' + generation + ' ·') }).textContent();
  await page.locator('#version').selectOption({ label });
  await click(page, 'switch-version', 'Gewählte Version ist geöffnet');
  assert.match(await page.locator('#data-state').textContent(), new RegExp('Version ' + generation + ' ·'));
}
async function stock(page, expected) {
  assert.equal(await page.locator('[data-widget="stock"] .big').textContent(), String(expected));
}
async function metricsFile(page) {
  await panel(page, 'logs');
  const file = await downloaded(page, 'log-export', 'Technisches Protokoll');
  return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
}

test('Offline-Build, getrennter Admin/Viewer, Speicherung, Abbruch, Versionen, Layout und Rückfall', { timeout: 150000 }, async () => {
  const env = await environment();
  try {
    let context = await env.launch();
    const start = context.pages()[0];
    const startTime = performance.now();
    await start.goto(env.url('START_HIER.html'));
    assert.equal(await start.title(), 'EWD Dashboard · Start hier · 0.2.0');
    assert.equal(await start.locator('ol > li').count(), 9);
    const opened = context.waitForEvent('page');
    await start.getByRole('link', { name: 'Administration öffnen' }).click();
    let admin = await opened;
    await status(admin, 'Bereit.');
    const coldTestMs = performance.now() - startTime;

    if (!loopback) return; // Real folder behavior is executed manually according to START_HIER.
    await panel(admin, 'data');
    await folder(admin, 'private');
    await click(admin, 'workspace-folder', 'Privater Arbeitsordner geöffnet');
    await importFixture(admin, '01-Drei-Stichtage', '18 Testaufträge übernommen');
    await click(admin, 'import-run', 'bereits übernommen');
    await panel(admin, 'designer');
    await admin.locator('#layout').selectOption('wide');
    await click(admin, 'save-layout', 'Layout im Arbeitsstand gespeichert');
    await panel(admin, 'studio');
    assert.match(await admin.locator('#widgets').textContent(), /Mainboard, Kundenabrechnung/);

    await panel(admin, 'release');
    await click(admin, 'draft', 'Entwurf gespeichert');
    await click(admin, 'validate', 'kann veröffentlicht werden');
    await folder(admin, 'private');
    await click(admin, 'results-folder', 'dürfen nicht ineinander');
    await folder(admin, 'nested-results');
    await click(admin, 'results-folder', 'dürfen nicht ineinander');
    await folder(admin, 'public');
    await click(admin, 'results-folder', 'Ergebnisordner geöffnet');
    await click(admin, 'publish', 'Version 1 veröffentlicht');

    const viewer = await context.newPage();
    await viewer.goto(env.url('Dashboard.html'));
    assert.equal(await viewer.locator('nav a').count(), 8);
    await folder(viewer, 'private');
    await click(viewer, 'open-results', 'private Arbeitsordner ist dafür ungeeignet');
    await folder(viewer, 'public');
    await click(viewer, 'open-results', 'Freigaben geprüft');
    await stock(viewer, 6);
    assert.ok(await viewer.locator('#board .grid.wide').count());
    assert.equal(await viewer.locator('[data-widget]').count(), 5);
    const filterStart = performance.now();
    await viewer.locator('#company').selectOption('TEST-NORD');
    await viewer.locator('#sector').selectOption('STROM');
    await stock(viewer, 2);
    const filterTestMs = performance.now() - filterStart;
    assert.deepEqual(await viewer.locator('[data-widget="table"] tbody tr').last().locator('td').allTextContents(),
      ['23.11.2026', '16.11.2026', '2', '0', '1']);
    await viewer.getByRole('link', { name: 'Kundenabrechnung' }).click();
    await stock(viewer, 2);
    await viewer.getByRole('link', { name: 'Fachboard 2', exact: true }).click();
    await viewer.getByText('Für dieses Fachboard sind noch keine Anzeigen vorgesehen.', { exact: true }).waitFor();
    assert.match(await viewer.locator('#board').textContent(), /noch keine Anzeigen/);
    await viewer.getByRole('link', { name: 'Mainboard' }).click();
    await viewer.locator('#company').selectOption('');
    await viewer.locator('#sector').selectOption('');

    await importFixture(admin, '03-Fehlerprobe', 'Zeile 2');
    await stock(viewer, 6);
    await importFixture(admin, '02-Neuer-Stichtag', '7 Testaufträge übernommen');
    await panel(admin, 'release');
    await click(admin, 'publish', 'Importstand oder Layout haben sich geändert');
    await click(admin, 'draft', 'Entwurf gespeichert');
    await click(admin, 'simulate', 'Unterbrechung simuliert');
    await click(viewer, 'refresh-results', 'unvollständige Freigabe');
    assert.equal(await viewer.locator('#version option').count(), 1);
    await stock(viewer, 6);
    await click(admin, 'publish', 'Version 2 veröffentlicht');
    await click(viewer, 'refresh-results', 'Versionsliste aktualisiert');
    await stock(viewer, 6);
    await pickVersion(viewer, 2);
    await stock(viewer, 7);

    const earlier = await admin.locator('#rollback-version option').filter({ hasText: /^Version 1 ·/ }).textContent();
    await admin.locator('#rollback-version').selectOption({ label: earlier });
    await click(admin, 'rollback', 'Rückfall als Version 3');
    await pickVersion(viewer, 3);
    await stock(viewer, 6);
    assert.match(await viewer.locator('#data-state').textContent(), /Rückfall/);

    await panel(admin, 'performance');
    assert.match(await admin.locator('#performance-table').textContent(), /Ergebnisse berechnen/);
    assert.match(await admin.locator('#comparison-table').textContent(), /Zu wenige Messungen/);
    const log = await metricsFile(admin);
    assert.ok(log.events.some(event => event.severity === 'Fehler' && /bereits übernommen/.test(event.message)));
    assert.ok(log.events.some(event => event.severity === 'Warnung' && /unterbrochen/.test(event.message)));
    assert.ok(log.measurements.some(measurement => measurement.rows === 18 && measurement.phase === 'Import' && measurement.ms > 0));
    const text = await downloaded(admin, 'report', 'Lesbarer Bericht');
    assert.equal(text.suggestedFilename(), 'EWD-Pruefbericht-0.2.0.txt');
    assert.match(await fs.readFile(await text.path(), 'utf8'), /Rückfall/);

    context = await env.restart();
    admin = context.pages()[0];
    await admin.goto(env.url('Admin.html'));
    await panel(admin, 'data');
    await click(admin, 'workspace-folder', 'Privater Arbeitsordner geöffnet');
    assert.equal(await admin.locator('#data-table tbody tr').count(), 2);
    await panel(admin, 'designer');
    assert.equal(await admin.locator('#layout').inputValue(), 'wide');
    await panel(admin, 'release');
    await folder(admin, 'public');
    await click(admin, 'results-folder', 'Ergebnisordner geöffnet');
    assert.equal(await admin.locator('#versions tbody tr').count(), 3);

    if (process.env.EWD_P2_MEASUREMENTS) {
      await fs.writeFile(process.env.EWD_P2_MEASUREMENTS, JSON.stringify({
        coldTestMs, filterTestMs, note: 'Playwright end-to-end wall clock on Cloud loopback', measurements: log.measurements,
      }, null, 2));
    }
    assert.deepEqual(env.seenExternal, []);
    assert.deepEqual(env.pageErrors, []);
  } finally { await env.close(); }
});

test('Manuelle Pakete und Arbeitsstand-Sicherung funktionieren ohne Ordnerzugriff', { timeout: 120000 }, async () => {
  const env = await environment();
  try {
    const context = await env.launch();
    const admin = context.pages()[0];
    await admin.goto(env.url('Admin.html'));
    if (loopback) {
      await folder(admin, 'blocked');
      await panel(admin, 'data');
      await click(admin, 'workspace-folder', 'nicht erlaubt');
    }
    await importFixture(admin, '01-Drei-Stichtage', '18 Testaufträge übernommen');
    await panel(admin, 'data');
    const backup = await downloaded(admin, 'backup', 'Private Sicherung zum Herunterladen bereit');
    await panel(admin, 'release');
    await click(admin, 'draft', 'Entwurf gespeichert');
    const result = await downloaded(admin, 'manual', 'Geprüftes Ergebnispaket');
    assert.match(result.suggestedFilename(), /EWD-Ergebnisse-V1-/);
    const resultPath = await result.path();
    const viewer = await context.newPage();
    await viewer.goto(env.url('Dashboard.html'));
    await viewer.locator('#open-package').setInputFiles(resultPath);
    await status(viewer, 'Ergebnispaket ist geöffnet');
    await stock(viewer, 6);
    const payload = (await fs.readFile(resultPath, 'utf8')).replace('TEST-NORD', 'TEST-NEU');
    assert.doesNotMatch(payload, /SYN-A1|ewd-private-workspace/);
    await viewer.locator('#open-package').setInputFiles({ name: 'Beschädigt.json', mimeType: 'application/json', buffer: Buffer.from(payload) });
    await status(viewer, 'geöffnete Version bleibt sichtbar');
    await stock(viewer, 6);
    await viewer.locator('#open-package').setInputFiles(await backup.path());
    await status(viewer, 'veröffentlichtes Dashboard-Paket');
    const fresh = await context.newPage();
    await fresh.goto(env.url('Admin.html'));
    await panel(fresh, 'data');
    await fresh.locator('#restore').setInputFiles(await backup.path());
    await status(fresh, 'Geprüfte Sicherung geöffnet');
    assert.equal(await fresh.locator('#data-table tbody tr').count(), 1);
    const html = await fs.readFile(join(dist, 'Dashboard.html'), 'utf8');
    assert.doesNotMatch(html, /ewd-private-workspace|csv-input|showDirectoryPicker.*readwrite|Import Center/);
    assert.deepEqual(env.seenExternal, []);
    assert.deepEqual(env.pageErrors, []);
  } finally { await env.close(); }
});

test('Worker-Abbruch und 30-MB-Testimport mit echten Fortschritts- und Laufzeitdaten', { timeout: 150000 }, async () => {
  const env = await environment();
  try {
    const context = await env.launch();
    const admin = context.pages()[0];
    await admin.goto(env.url('Admin.html'));
    await panel(admin, 'import');
    const file = join(env.profile, 'Synthetic-Benchmark.csv');
    const chunks = ['STICHTAG;AUFTRAG;GESELLSCHAFT;SPARTE\n'];
    const dimensions = ['TEST-NORD;GAS', 'TEST-NORD;STROM', 'TEST-SÜD;GAS', 'TEST-SÜD;STROM'];
    const rows = 815_000;
    for (let i = 0; i < rows; i++) {
      chunks.push('2026-12-01;SYN-' + i.toString(36).toUpperCase().padStart(6, '0') + ';' + dimensions[i % 4] + '\n');
    }
    await fs.writeFile(file, chunks.join(''));
    const bytes = (await fs.stat(file)).size;
    assert.ok(bytes >= 29_000_000 && bytes < 36_000_000);
    await admin.locator('#csv-input').setInputFiles(file);
    await admin.evaluate(() => {
      document.querySelector('#import-run').click();
      document.querySelector('#cancel').click();
    });
    await status(admin, 'Vorgang wurde abgebrochen');
    await panel(admin, 'data');
    assert.match(await admin.locator('#data-table').textContent(), /Noch keine Testdateien/);
    await panel(admin, 'import');
    await admin.evaluate(() => {
      window.progressSeen = [];
      const label = document.querySelector('#progress-label');
      new MutationObserver(() => window.progressSeen.push(label.textContent)).observe(label, { childList: true });
    });
    await click(admin, 'import-run');
    await admin.waitForFunction(() => document.querySelector('#status').textContent.includes('815000 Testaufträge übernommen'), null, { timeout: 60000 });
    assert.ok((await admin.evaluate(() => window.progressSeen)).some(label => label.includes('Testaufträge prüfen')));
    const log = await metricsFile(admin);
    const measurement = log.measurements.find(item => item.phase === 'Import' && item.rows === rows);
    assert.equal(measurement.bytes, bytes);
    assert.ok(measurement.ms > 0);
    if (process.env.EWD_P2_BULK) {
      await fs.writeFile(process.env.EWD_P2_BULK, JSON.stringify({
        note: 'Worker CSV import, no disk persistence, Cloud loopback',
        ...measurement,
      }, null, 2));
    }
    assert.deepEqual(env.seenExternal, []);
    assert.deepEqual(env.pageErrors, []);
  } finally { await env.close(); }
});

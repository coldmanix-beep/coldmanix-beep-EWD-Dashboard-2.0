'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const dist = process.env.EWD_P3_DIST ?? join(__dirname, '../dist/ka');
const loopback = process.env.EWD_P3_MODE === 'loopback';
const fixtureRoot = join(__dirname, '../fixtures/ka');
const allowed = [
  'START_HIER.html', '01_ADMIN/Admin.html', '04_RELEASE/Dashboard.html',
  '01_ADMIN/P2-Admin.html', '04_RELEASE/P2-Dashboard.html', 'P2-origin/Admin.html',
];

async function environment() {
  const profile = await fs.mkdtemp(join(os.tmpdir(), 'ewd-ka-chromium-'));
  let base = pathToFileURL(dist + '/').href;
  let server;
  if (loopback) {
    server = http.createServer(async (req, res) => {
      const file = (req.url ?? '').slice(1);
      if (!allowed.includes(file)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(await fs.readFile(file === 'P2-origin/Admin.html' ? join(__dirname, '../dist/Admin.html') : join(dist, file)));
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    base = 'http://127.0.0.1:' + server.address().port + '/';
  }
  let context;
  const external = [], errors = [];
  return {
    url: name => new URL(name, base).href,
    external, errors,
    async launch() {
      context = await chromium.launchPersistentContext(profile, {
        executablePath: process.env.EWD_CHROMIUM ?? '/usr/bin/chromium', chromiumSandbox: true, offline: !loopback,
      });
      const observe = page => page.on('pageerror', error => errors.push(error.message));
      context.on('page', observe);
      context.pages().forEach(observe);
      const accepted = new Set(allowed.map(name => new URL(name, base).href));
      context.on('request', request => {
        if (/^https?:/i.test(request.url()) && !accepted.has(request.url())) external.push(request.url());
      });
      if (loopback) {
        await context.route(/^https?:/i, route => accepted.has(route.request().url()) ? route.continue() : route.abort());
        // Browser-internal storage is a test adapter, independent of the native Windows/SMB picker.
        await context.addInitScript(() => {
          window.showDirectoryPicker = async ({ mode }) => {
            window.selectedMode = mode;
            if (window.testFolder === 'blocked') throw new DOMException('Denied', 'NotAllowedError');
            const root = await navigator.storage.getDirectory();
            return root.getDirectoryHandle(window.testFolder ?? 'data', { create: true });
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

async function panel(page, id) {
  await page.locator('nav a[href="#' + id + '"]').click();
  await page.locator('#' + id + ' h1').waitFor();
}
async function status(page, match) {
  try {
    await page.waitForFunction(text => document.querySelector('#status').textContent.includes(text), match, { timeout: 10000 });
  } catch (error) {
    throw new Error('Erwartet: ' + match + ' · Anzeige: ' + await page.locator('#status').textContent(), { cause: error });
  }
}
async function click(page, id, expected) {
  await page.locator('#' + id).click();
  if (expected) await status(page, expected);
}
async function folder(page, name) {
  await page.evaluate(value => { window.testFolder = value; }, name);
}
async function csvs(directory) {
  const path = join(fixtureRoot, directory);
  return (await fs.readdir(path)).sort().map(name => join(path, name));
}
async function chooseFile(page, directory) {
  await page.locator('#files').setInputFiles(await csvs(directory));
}
async function download(page, id) {
  const result = page.waitForEvent('download');
  await click(page, id);
  return result;
}

test('Vier Imports, Fehler und Korrektur, Historie, Veröffentlichung, Rückfall und Wiederöffnung im Browser', { timeout: 180000 }, async () => {
  const env = await environment();
  try {
    let context = await env.launch();
    const start = context.pages()[0];
    await start.goto(env.url('START_HIER.html'));
    assert.equal(await start.locator('ol > li').count(), 9);
    const opened = context.waitForEvent('page');
    await start.getByRole('link', { name: 'Administration öffnen' }).click();
    let admin = await opened;
    await status(admin, 'Öffnen Sie zuerst');
    if (!loopback) return;
    await click(admin, 'data-folder', 'Datenordner geöffnet');
    await folder(admin, 'release');
    await click(admin, 'release-folder', 'Ergebnisordner geöffnet');
    await panel(admin, 'import');
    await chooseFile(admin, 'Basis');
    assert.equal(await admin.locator('#queue tbody tr').count(), 12);
    await admin.evaluate(() => {
      document.querySelector('#run').click();
      document.querySelector('#cancel').click();
    });
    await status(admin, 'Vorgang wurde abgebrochen');
    assert.match(await admin.locator('#queue tbody tr').first().textContent(), /Abgebrochen/);
    for (let i = 0; i < 12; i++) {
      await admin.locator('#selected').selectOption(String(i));
      await click(admin, 'run', 'Übernommen');
    }
    await chooseFile(admin, 'Sonderfaelle/Dublette');
    await click(admin, 'run', 'Identischer Inhalt');
    await chooseFile(admin, 'Sonderfaelle/Fehler');
    await click(admin, 'run', 'Zeile 2, Spalte AbrechnungID');
    await panel(admin, 'analysis');
    await admin.locator('#month').fill('2026-11');
    await click(admin, 'calculate', '3 Stichtage ausgewertet');
    assert.match(await admin.locator('#gaps').textContent(), /KA_003 2026-11-09/);
    const audit = await admin.locator('#audit tbody tr').first().locator('td').allTextContents();
    assert.deepEqual(audit.slice(0, 6), ['2026-11-02', '3', '3', '10', '1', '3']);
    assert.match(await admin.locator('#forecast tbody tr').first().textContent(), /67/);
    await admin.locator('#frist').selectOption('FIX');
    await click(admin, 'calculate', '3 Stichtage ausgewertet');
    assert.equal(await admin.locator('#forecast tbody tr').first().locator('td').nth(2).textContent(), '20');
    await admin.locator('#frist').selectOption('');
    await panel(admin, 'import');
    await chooseFile(admin, 'Sonderfaelle/Verspaetet');
    await click(admin, 'run', 'Verspätet übernommen');
    await chooseFile(admin, 'Sonderfaelle/Korrektur');
    await click(admin, 'run', 'bestätigen Sie eine Korrektur');
    await admin.locator('#correction').check();
    await click(admin, 'run', 'Korrektur übernommen');
    await panel(admin, 'data');
    assert.equal(await admin.locator('#history tbody tr').count(), 14);
    const corrected = await admin.locator('#entry option').filter({ hasText: /2026-11-16.*Korrektur/ }).first().getAttribute('value');
    await admin.locator('#entry').selectOption(corrected);
    await click(admin, 'compare', '1 neu, 1 nicht mehr enthalten, 1 geändert');
    const dataBackup = await download(admin, 'backup');
    await panel(admin, 'layout');
    await admin.locator('#layout-choice').selectOption('wide');
    await click(admin, 'layout-save', 'Layout für die aktiven Boards gespeichert');
    await panel(admin, 'analysis');
    await click(admin, 'calculate', '4 Stichtage ausgewertet');
    assert.doesNotMatch(await admin.locator('#gaps').textContent(), /KA_003/);
    await panel(admin, 'release');
    await click(admin, 'draft', 'Entwurf separat gespeichert');
    await click(admin, 'publish', 'Version 1 veröffentlicht');

    const viewer = await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
    assert.equal(await viewer.locator('nav a').count(), 8);
    await click(viewer, 'folder', 'private Datenordner darf nicht geöffnet werden');
    await folder(viewer, 'release');
    await click(viewer, 'folder', 'Freigaben geprüft');
    assert.equal(await viewer.evaluate(() => window.selectedMode), 'read');
    assert.match(await viewer.locator('#active').textContent(), /Version 1/);
    assert.ok(await viewer.locator('#board .grid.wide').count());
    assert.equal(await viewer.locator('[data-widget="overview"] tbody tr').last().locator('td').last().textContent(), '6');
    await viewer.getByRole('link', { name: 'Kundenabrechnung' }).click();
    await viewer.locator('#from').fill('2026-11-16');
    assert.equal(await viewer.locator('[data-widget="overview"] tbody tr').count(), 2);
    assert.equal(await viewer.locator('[data-widget="preview"] tbody tr').count(), 2);
    await click(admin, 'simulate', 'Unterbrechung simuliert');
    await click(viewer, 'refresh', 'Versionsliste aktualisiert');
    assert.equal(await viewer.locator('#versions option').count(), 1);
    await click(admin, 'publish', 'Version 2 veröffentlicht');
    await click(viewer, 'refresh', 'Versionsliste aktualisiert');
    assert.match(await viewer.locator('#active').textContent(), /Version 1/);
    await viewer.locator('#versions').selectOption({ label: 'Version 2' });
    await click(viewer, 'switch', 'Gewählte Version angezeigt');
    await admin.locator('#versions').selectOption({ label: 'Version 1' });
    await click(admin, 'rollback', 'Rückfall als Version 3');
    await click(viewer, 'refresh', 'Versionsliste aktualisiert');
    await viewer.locator('#versions').selectOption({ label: 'Version 3' });
    await click(viewer, 'switch', 'Gewählte Version angezeigt');
    assert.match(await viewer.locator('#active').textContent(), /Rückfall/);
    await viewer.locator('#package').setInputFiles(await dataBackup.path());
    await status(viewer, 'veröffentlichtes KA-Ergebnispaket');
    assert.match(await viewer.locator('#active').textContent(), /Version 3/);

    const restore = await context.newPage();
    await restore.goto(env.url('01_ADMIN/Admin.html'));
    await folder(restore, 'backup');
    await click(restore, 'data-folder', 'Datenordner geöffnet');
    await panel(restore, 'data');
    await restore.locator('#restore').setInputFiles(await dataBackup.path());
    await status(restore, '14 Stände wiederhergestellt');
    await admin.bringToFront();
    await panel(admin, 'logs');
    const log = await download(admin, 'technical');
    const process = JSON.parse(await fs.readFile(await log.path(), 'utf8'));
    assert.ok(process.events.some(entry => entry.phase === 'Stand speichern' && entry.written > 0));
    assert.ok(process.events.some(entry => entry.phase === 'Partitionen lesen' && entry.read > 0));
    assert.doesNotMatch(JSON.stringify(process), /SYN-FALSCH|SYN-V03/);
    const report = await download(admin, 'report');
    assert.equal(report.suggestedFilename(), 'EWD-KA-Pruefbericht-0.3.0.txt');

    context = await env.restart();
    admin = context.pages()[0];
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await click(admin, 'data-folder', '14 gespeicherte Stände');
    await panel(admin, 'layout');
    assert.equal(await admin.locator('#layout-choice').inputValue(), 'wide');
    await panel(admin, 'release');
    assert.match(await admin.locator('#release-status').textContent(), /Geprüfter Entwurf gespeichert/);
    const viewerHTML = await fs.readFile(join(dist, '04_RELEASE/Dashboard.html'), 'utf8');
    assert.doesNotMatch(viewerHTML, /ewd-ka-backup-1|parseCSV|ABRAUFTRAGID|createWritable/);
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally { await env.close(); }
});

test('Mitgelieferter P2-Einstieg öffnet den bestehenden P2-Stand und bleibt vom KA-Register getrennt', { timeout: 90000 }, async () => {
  const env = await environment();
  try {
    const context = await env.launch();
    const page = context.pages()[0];
    await page.goto(env.url(loopback ? 'P2-origin/Admin.html' : '01_ADMIN/P2-Admin.html'));
    await status(page, 'Bereit.');
    if (!loopback) return;
    await panel(page, 'data');
    await click(page, 'workspace-folder', 'Privater Arbeitsordner geöffnet');
    await panel(page, 'import');
    await page.locator('#csv-input').setInputFiles(join(__dirname, '../fixtures/01-Drei-Stichtage.csv'));
    await click(page, 'import-run', '18 Testaufträge übernommen');
    const capture = () => page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle('data');
      const state = {};
      for await (const [name, handle] of folder) {
        if (name.startsWith('arbeitsstand-')) state[name] = await (await handle.getFile()).text();
      }
      return state;
    });
    const before = await capture();
    assert.equal(Object.keys(before).length, 1);
    await page.goto(env.url('01_ADMIN/Admin.html'));
    await click(page, 'data-folder', '0 gespeicherte Stände');
    await page.goto(env.url('01_ADMIN/P2-Admin.html'));
    await panel(page, 'data');
    await click(page, 'workspace-folder', 'Privater Arbeitsordner geöffnet');
    assert.equal(await page.locator('#data-table tbody tr').count(), 1);
    assert.deepEqual(await capture(), before);
    assert.deepEqual(env.errors, []);
  } finally { await env.close(); }
});

test('Manueller Ersatzweg ohne Ordnerzugriff liefert ein verifiziertes Viewer-Paket', { timeout: 90000 }, async () => {
  const env = await environment();
  try {
    const context = await env.launch();
    const admin = context.pages()[0];
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    if (loopback) {
      await folder(admin, 'blocked');
      await click(admin, 'data-folder', 'nicht erlaubt');
    }
    await click(admin, 'memory', 'Test im Fenster geöffnet');
    await panel(admin, 'import');
    await admin.locator('#files').setInputFiles((await csvs('Basis'))[0]);
    await click(admin, 'run', 'Übernommen');
    await panel(admin, 'analysis');
    await admin.locator('#month').fill('2026-11');
    await click(admin, 'calculate', '1 Stichtage ausgewertet');
    await panel(admin, 'release');
    await click(admin, 'draft', 'Entwurf separat gespeichert');
    const pack = await download(admin, 'manual');
    await status(admin, 'Ergebnispaket Version 1');
    const viewer = await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
    const path = await pack.path();
    await viewer.locator('#package').setInputFiles(path);
    await status(viewer, 'Geprüftes Ergebnispaket geöffnet');
    const payload = JSON.parse(await fs.readFile(path, 'utf8'));
    payload.payload += ' ';
    await viewer.locator('#package').setInputFiles({
      name: 'SYN-Fehler-Paket.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload)),
    });
    await status(viewer, 'Prüfsumme stimmt nicht');
    assert.match(await viewer.locator('#active').textContent(), /Version 1/);
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally { await env.close(); }
});

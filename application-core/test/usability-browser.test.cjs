'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const { csv, name, values } = require('../scripts/fixtures-ka.cjs');

const dist = process.env.EWD_P31_DIST ?? join(__dirname, '../dist/ka');
const old = process.env.EWD_P30_DIST;
const previous = process.env.EWD_P4_PREVIOUS;
const snapshots = process.env.EWD_P31_SCREENSHOTS;
const fixtureRoot = join(__dirname, '../fixtures/ka');
const loopback = process.env.EWD_P31_MODE === 'loopback';

async function environment() {
  const profile = await fs.mkdtemp(join(os.tmpdir(), 'ewd-031-browser-'));
  const programs = new Map([
    ['START_HIER.html', join(dist, 'START_HIER.html')], ['01_ADMIN/Admin.html', join(dist, '01_ADMIN/Admin.html')],
    ['04_RELEASE/Dashboard.html', join(dist, '04_RELEASE/Dashboard.html')],
    ['01_ADMIN/P2-Admin.html', join(dist, '01_ADMIN/P2-Admin.html')],
    ['04_RELEASE/P2-Dashboard.html', join(dist, '04_RELEASE/P2-Dashboard.html')],
    ['08_DOKUMENTATION/UPDATE.html', join(dist, '08_DOKUMENTATION/UPDATE.html')],
  ]);
  if (old) programs.set('old/01_ADMIN/Admin.html', join(old, '01_ADMIN/Admin.html'));
  if (previous) programs.set('previous/01_ADMIN/Admin.html', join(previous, '01_ADMIN/Admin.html'));
  let base = pathToFileURL(dist + '/').href;
  let server;
  if (loopback) {
    server = http.createServer(async (req, res) => {
      const file = programs.get((req.url ?? '').slice(1));
      if (!file) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(await fs.readFile(file));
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
    url: file => new URL(file, base).href, external, errors,
    async launch(locale = 'en-US') {
      context = await chromium.launchPersistentContext(profile, {
        executablePath: process.env.EWD_CHROMIUM ?? '/usr/bin/chromium',
        chromiumSandbox: true, offline: !loopback, locale, viewport: { width: 1366, height: 768 },
      });
      const observe = page => page.on('pageerror', error => errors.push(error.message));
      context.on('page', observe);
      context.pages().forEach(observe);
      const accepted = new Set([...programs.keys()].map(file => new URL(file, base).href));
      context.on('request', request => {
        if (/^https?:/i.test(request.url()) && !accepted.has(request.url())) external.push(request.url());
      });
      if (loopback) {
        await context.route(/^https?:/i, route => accepted.has(route.request().url()) ? route.continue() : route.abort());
        // The browser-managed test directory stands in for the native chooser.
        await context.addInitScript(() => {
          window.picked = 0;
          window.showDirectoryPicker = async ({ mode }) => {
            window.picked++;
            window.pickMode = mode;
            if (window.pickFolder === 'blocked') throw new DOMException('Denied', 'NotAllowedError');
            let folder = await navigator.storage.getDirectory();
            for (const part of (window.pickFolder ?? 'data').split('/')) folder = await folder.getDirectoryHandle(part, { create: true });
            return folder;
          };
        });
      }
      if (process.env.EWD_P47_REGISTRY) await context.addInitScript(() => {
        // Regression of the retained published widget layouts. The new shared
        // population views are exercised separately in profile-browser.test.
        addEventListener('hashchange', () => {
          if (/^#(ka|overview|output|backlog|booking|forecast)$/.test(location.hash)) {
            location.hash = 'registry-' + (location.hash === '#ka' ? 'overview' : location.hash.slice(1));
          }
        }, true);
      });
      return context;
    },
    async restart(locale) { await context.close(); context = undefined; return this.launch(locale); },
    async close() {
      await context?.close();
      if (server) await new Promise(resolve => server.close(resolve));
      await fs.rm(profile, { recursive: true, force: true });
    },
  };
}

async function fromDisk(directory) {
  const path = join(fixtureRoot, directory);
  return Promise.all((await fs.readdir(path)).map(async file => [file, await fs.readFile(join(path, file), 'utf8')]));
}
async function seed(page, directory, files) {
  await page.evaluate(async ({ directory, files }) => {
    const root = await navigator.storage.getDirectory();
    const inner = await root.getDirectoryHandle(directory, { create: true });
    for (const [file, text] of files) {
      const stream = await (await inner.getFileHandle(file, { create: true })).createWritable();
      await stream.write(text);
      await stream.close();
    }
  }, { directory, files });
}
const panel = async (page, id) => {
  const direct=page.locator('.nav-links a[href="#' + id + '"], nav:not(#admin-nav) a[href="#' + id + '"]');
  if(await direct.count())await direct.first().click();
  else if(id==='wochenlauf')await page.locator('.nav-links a[href="#import"]').click();
  else if(['catalog','analysis','logs'].includes(id)){
    await page.locator('.nav-links a[href="#einstellungen"]').click();
    await page.locator('#einstellungen a[href="#'+id+'"]').click();
  } else throw Error('Navigation fehlt: '+id);
  await page.locator('#' + id + ' h1').waitFor();
};
const status = async (page, value) => {
  try {
    await page.waitForFunction(text => document.querySelector('#status').textContent.includes(text), value, { timeout: 50000 });
  } catch (error) {
    throw new Error(value + ' · Anzeige: ' + await page.locator('#status').textContent(), { cause: error });
  }
};
const click = async (page, id, result) => {
  const control = page.locator('#' + id);
  await control.evaluate(element => {
    for (let details = element.closest('details'); details; details = details.parentElement?.closest('details')) details.open = true;
  });
  await control.click();
  if (result) await status(page, result);
};
const choose = (page, directory) => page.evaluate(value => { window.pickFolder = value; }, directory);
const download = async (page, id) => {
  const event = page.waitForEvent('download');
  await click(page, id);
  return event;
};
async function details(page, selector) {
  const summary = page.locator(selector);
  if (!await summary.evaluate(node => node.parentElement.open)) await summary.click();
}
async function image(page, label) {
  for (const size of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(size);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    if (snapshots) {
      await fs.mkdir(snapshots, { recursive: true });
      await page.screenshot({ path: join(snapshots, label + '-' + size.width + 'x' + size.height + '.png'),
        fullPage: false, animations: 'disabled' });
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}
async function savedBatch(page) {
  const file = await download(page, 'batch-export');
  return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
}
async function findOption(page, id, label) {
  const value = await page.locator('#' + id + ' option').filter({ hasText: label }).first().getAttribute('value');
  await page.locator('#' + id).selectOption(value);
}

test('Sammelimport, Chronologie, Fehler, deutschsprachige Vorschau und geprüfte Freigabe mit Rückfall', { timeout: 180000 }, async () => {
  const env = await environment();
  try {
    let context = await env.launch('en-US');
    const page = context.pages()[0];
    await page.goto(env.url('START_HIER.html'));
    const introduction = await page.title();
    const is041 = /0\.4\.[1-8]/.test(introduction);
    assert.equal(await page.locator('ol > li').count(), is041 ? 4 : introduction.includes('0.4.0') ? 10 : 8);
    await page.goto(env.url('01_ADMIN/Admin.html'));
    if (!loopback) return;
    assert.equal(await page.evaluate(() => navigator.language), 'en-US');
    await click(page, 'nav-toggle');
    assert.equal(await page.locator('#nav-toggle').getAttribute('aria-expanded'), 'false');
    await page.locator('#nav-toggle').press('Enter');
    assert.equal(await page.locator('#nav-toggle').getAttribute('aria-expanded'), 'true');
    await click(page, 'data-folder', 'Datenordner geöffnet');
    await choose(page, 'results');
    await click(page, 'release-folder', 'Ergebnisordner geöffnet');

    const basis = await fromDisk('Basis');
    const mix = await fromDisk('Sammeltest');
    await seed(page, 'Basis', basis);
    await seed(page, 'Gemischt', mix);
    await panel(page, 'import');
    await choose(page, 'Basis');
    const before = await page.evaluate(() => window.picked);
    await click(page, 'source-folder', '12 übernommen');
    assert.equal(await page.evaluate(() => window.picked), before + 1);
    assert.equal(await page.evaluate(() => window.pickMode), 'read');
    assert.equal(await page.locator('#queue tbody tr').count(), 12);
    const first = await page.locator('#queue tbody tr').first().locator('td').allTextContents();
    assert.equal(first[2], '02.11.2026');
    assert.match(first[7], /^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2} M[ES]Z|^\d{2}\.\d{2}\.\d{4} .* MESZ/);
    assert.match(first[8], /ms|s/);
    await image(page, '03-Import-Ergebnis');
    await panel(page, 'cockpit');
    await image(page, '01-Cockpit');
    await panel(page, 'import');
    await click(page, 'source-folder', '12 Dubletten');
    assert.equal(await page.locator('#queue .pill').filter({ hasText: 'Dublette' }).count(), 12);
    const repeated = await savedBatch(page);
    assert.equal(repeated.totals.successful, 0);

    await choose(page, 'Gemischt');
    await details(page, '.toolbar-details summary');
    await click(page, 'preview-folder', 'Vorschau');
    assert.equal(await page.locator('#queue .pill').filter({ hasText: 'Offen' }).count(), 6);
    await click(page, 'run', 'Teilweise erfolgreich');
    const mixed = await savedBatch(page);
    assert.deepEqual([mixed.totals.successful, mixed.totals.duplicate, mixed.totals.conflicts,
      mixed.totals.errors, mixed.totals.unsupported], [1, 1, 2, 1, 1]);
    assert.doesNotMatch(JSON.stringify(mixed), /\.csv|SYN-V01/);
    await page.locator('#file-status').selectOption('Fehler');
    await page.locator('#queue details summary').click();
    assert.match(await page.locator('#queue').textContent(), /Zeile 2, Spalte AbrechnungID/);
    await image(page, '04-Import-Fehler');
    await page.locator('#file-status').selectOption('');
    await findOption(page, 'conflict-file', /16 \(1\)/);
    await page.locator('#confirm-correction').check();
    await click(page, 'confirm-conflict', '1 übernommen');
    await panel(page, 'data');
    assert.equal(await page.locator('#history tbody tr').count(), 14);
    await findOption(page, 'entry', /16\.11\.2026.*Korrektur/);
    await click(page, 'compare', '1 neu, 1 nicht mehr enthalten, 1 geändert');
    await image(page, '05-Data-Manager');
    const backup = await download(page, 'backup');
    await panel(page, 'performance');
    assert.match(await page.locator('#metrics').textContent(), /Datei gesamt/);
    await image(page, '06-Performance');

    await panel(page, 'analysis');
    await page.locator('#month').fill('11.2026');
    await page.locator('#frist').selectOption('FIX');
    await click(page, 'calculate', '4 Stichtage ausgewertet');
    assert.equal(await page.locator('#forecast tbody tr').first().locator('td').nth(2).textContent(), '20');
    assert.match(await page.locator('#gaps').textContent(), /KW 46 \/ 2026/);
    await page.locator('#frist').selectOption('');
    await click(page, 'calculate', '4 Stichtage ausgewertet');
    assert.equal(await page.locator('#forecast tbody tr').first().locator('td').nth(2).textContent(), '67');
    await panel(page, 'release');
    await click(page, 'draft', 'Entwurf separat gespeichert');
    await click(page, 'publish', 'Version 1 veröffentlicht');

    const viewer = await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
    await click(viewer, 'folder', 'private Datenordner darf nicht geöffnet werden');
    await choose(viewer, 'results');
    await click(viewer, 'folder', 'Freigaben geprüft');
    assert.match(await viewer.locator('#active').textContent(), /23\.11\.2026/);
    await viewer.getByRole('link', { name: 'Kundenabrechnung' }).click();
    if (is041) await viewer.getByRole('link', { name: 'Technische Übersicht' }).click();
    await viewer.locator('[data-widget="preview"]').waitFor();
    assert.equal(await viewer.locator('canvas').count(), 1);
    assert.match(await viewer.locator('[data-widget="preview"]').textContent(), /November 2026/);
    await image(viewer, '07-KA-Viewer');
    await viewer.locator('#from').fill('29.02.2026');
    assert.match(await viewer.locator('#filter-note').textContent(), /gültigen Zeitraum/);
    await viewer.locator('#from').fill('16.11.2026');
    assert.equal(await viewer.locator('[data-widget="overview"] tbody tr').count(), 2);
    await click(viewer, 'from-picker');
    await viewer.getByRole('button', { name: '23.11.2026', exact: true }).press('Enter');
    assert.equal(await viewer.locator('#from').inputValue(), '23.11.2026');
    assert.equal(await viewer.locator('[data-widget="overview"] tbody tr').count(), 1);
    await viewer.evaluate(() => { document.documentElement.style.zoom = '1.25'; });
    assert.ok(await viewer.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    await viewer.evaluate(() => { document.documentElement.style.zoom = ''; });
    await details(viewer, '.version-tools summary');
    await click(page, 'simulate', 'Unterbrechung simuliert');
    await click(viewer, 'refresh', 'Versionsliste aktualisiert');
    assert.equal(await viewer.locator('#versions option').count(), 1);
    await click(page, 'publish', 'Version 2 veröffentlicht');
    await click(viewer, 'refresh', 'Versionsliste aktualisiert');
    assert.match(await viewer.locator('#active').textContent(), /Version 1/);
    await findOption(viewer, 'versions', /^Version 2/);
    await click(viewer, 'switch', 'Gewählte Version angezeigt');
    await findOption(page, 'versions', /^Version 1/);
    await click(page, 'rollback', 'Rückfall als Version 3');
    await click(viewer, 'refresh', 'Versionsliste aktualisiert');
    await findOption(viewer, 'versions', /^Version 3/);
    await click(viewer, 'switch', 'Gewählte Version angezeigt');
    assert.match(await viewer.locator('#active').textContent(), /Rückfall/);

    const restore = await context.newPage();
    await restore.goto(env.url('01_ADMIN/Admin.html'));
    await choose(restore, 'restore');
    await click(restore, 'data-folder', 'Datenordner geöffnet');
    await panel(restore, 'data');
    await restore.locator('#restore').setInputFiles(await backup.path());
    await status(restore, '14 Stände wiederhergestellt');
    await panel(page, 'logs');
    const report = await download(page, 'report');
    assert.match(await fs.readFile(await report.path(), 'utf8'), /Rückfall als Version 3/);

    context = await env.restart('de-DE');
    const restarted = context.pages()[0];
    await restarted.goto(env.url('01_ADMIN/Admin.html'));
    assert.equal(await restarted.evaluate(() => navigator.language), 'de-DE');
    await click(restarted, 'data-folder', '14 gespeicherte Stände');
    await panel(restarted, 'import');
    const oldRun = await restarted.locator('#batch-history option').filter({ hasText: /Ordner.*6 Dateien/ }).first().getAttribute('value');
    await restarted.locator('#batch-history').selectOption(oldRun);
    await status(restarted, 'Gespeicherte Messwerte geladen');
    assert.deepEqual(await savedBatch(restarted), mixed);
    const sources = await restarted.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const mixed = await root.getDirectoryHandle('Gemischt');
      const files = [];
      for await (const [name, handle] of mixed.entries()) files.push([name, await (await handle.getFile()).text()]);
      return files.sort((a, b) => a[0].localeCompare(b[0]));
    });
    assert.deepEqual(sources, mix.sort((a, b) => a[0].localeCompare(b[0])));
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally { await env.close(); }
});

test('Gemessener Batch mit drei Dateien von rund 2, 10 und 30 MB, Worker-Abbruch und Wiederanlauf', { timeout: 180000 }, async () => {
  const env = await environment();
  try {
    const context = await env.launch('de-DE');
    const page = context.pages()[0];
    await page.goto(env.url('01_ADMIN/Admin.html'));
    if (!loopback) return;
    await click(page, 'data-folder', 'Datenordner geöffnet');
    const big = [];
    for (const [index, target] of [2_000_000, 10_000_000, 30_000_000].entries()) {
      // Arrange the 30 MB file first by execution day so the running screenshot is reproducible.
      const day = ['23', '16', '02'][index];
      const row = i => values.invoice('SYN-R' + i.toString(36).padStart(6, '0'), 'SYN-A' + i.toString(36).padStart(6, '0'),
        'SYN-V', day + '.11.2026', { EXPORT_GRUND: 'Synthetische Messzeile aus der Batch-Messung mit wiederholbaren Referenzdaten' });
      const size = Buffer.byteLength(csv('KA_001', [row(0)])) - Buffer.byteLength(csv('KA_001', [])) + 1;
      const text = csv('KA_001', Array.from({ length: Math.ceil(target / size) }, (_, i) => row(i)));
      big.push([name('KA_001', '2026-11-' + day), text]);
    }
    await seed(page, 'Gross', big);
    await panel(page, 'import');
    await choose(page, 'Gross');
    await click(page, 'source-folder');
    await page.locator('#measure-card[data-phase="CSV-Zeilen prüfen"]').waitFor();
    await click(page, 'cancel', 'abgebrochen');
    const interrupted = await savedBatch(page);
    assert.equal(interrupted.end.state, 'Abgebrochen');
    assert.equal(interrupted.totals.successful, 0);
    assert.equal(interrupted.totals.open, 2);
    await click(page, 'source-folder');
    if (snapshots) {
      await page.waitForFunction(() => document.querySelector('#measure-card').hasAttribute('data-running') &&
        document.querySelector('#progress').value >= 1);
      await image(page, '02-Import-Laeuft');
    }
    await status(page, '3 übernommen');
    const measurement = await savedBatch(page);
    assert.equal(measurement.totals.successful, 3);
    for (const file of measurement.files) assert.ok(file.ms > 0 && file.written > 0 && file.storedRead > 0 && file.acceptedRows > 0);
    assert.deepEqual(measurement.files.map(file => Math.round(file.size / 1e6)), [30, 10, 2]);
    if (process.env.EWD_P31_MEASUREMENTS) await fs.writeFile(process.env.EWD_P31_MEASUREMENTS, JSON.stringify({
      environment: { browser: await page.evaluate(() => navigator.userAgent), engine: 'Chromium', os: 'Linux', source: 'loopback/OPFS', synthetic: true },
      run: measurement,
    }, null, 2) + '\n');
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally { await env.close(); }
});

test('P3-Altbestand ohne Batchmesswerte bleibt bytegleich und benutzbar', { timeout: 90000, skip: !old || !loopback }, async () => {
  const env = await environment();
  try {
    const context = await env.launch();
    const page = context.pages()[0];
    await page.goto(env.url('old/01_ADMIN/Admin.html'));
    await click(page, 'data-folder', 'Datenordner geöffnet');
    await page.locator('nav a[href="#import"]').click();
    const [[filename, contents]] = await fromDisk('Basis');
    await page.locator('#files').setInputFiles({ name: filename, mimeType: 'text/csv', buffer: Buffer.from(contents) });
    await click(page, 'run', 'Übernommen');
    const capture = () => page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle('data');
      const result = {};
      for await (const [name, handle] of folder.entries()) {
        if (/^ka-(index|part)-/.test(name)) result[name] = await (await handle.getFile()).text();
      }
      return result;
    });
    const data = await capture();
    assert.equal(Object.keys(data).length, 2);
    await page.goto(env.url('01_ADMIN/Admin.html'));
    await click(page, 'data-folder', '1 gespeicherte Stände');
    await panel(page, 'data');
    assert.equal(await page.locator('#history tbody tr').count(), 1);
    await panel(page, 'import');
    assert.equal(await page.locator('#batch-history option').count(), 1);
    assert.deepEqual(await capture(), data);
    assert.deepEqual(env.errors, []);
  } finally { await env.close(); }
});

test('Mehrfachdateiauswahl und manuelles Paket bleiben ohne Ordnerfreigabe nutzbar', { timeout: 90000 }, async () => {
  const env = await environment();
  try {
    const context = await env.launch('en-US');
    const page = context.pages()[0];
    await page.goto(env.url('01_ADMIN/Admin.html'));
    if (loopback) {
      await choose(page, 'blocked');
      await click(page, 'data-folder', 'nicht erlaubt');
    }
    await click(page, 'memory', 'Test im Fenster geöffnet');
    await panel(page, 'import');
    await details(page, '.toolbar-details summary');
    const files = (await fromDisk('Basis')).slice(0, 2).map(([name, text]) =>
      ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) }));
    await page.locator('#files').setInputFiles(files);
    await click(page, 'run', '2 übernommen');
    await panel(page, 'layout');
    await page.locator('#layout-choice').selectOption('wide');
    await click(page, 'layout-save', 'Layout für die aktiven Boards gespeichert');
    await panel(page, 'analysis');
    await page.locator('#month').fill('11.2026');
    await click(page, 'calculate', '2 Stichtage ausgewertet');
    await panel(page, 'release');
    await click(page, 'draft', 'Entwurf separat gespeichert');
    const packageFile = await download(page, 'manual');
    const viewer = await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
    await details(viewer, '.version-tools summary');
    await viewer.locator('#package').setInputFiles(await packageFile.path());
    await status(viewer, 'Geprüftes Ergebnispaket geöffnet');
    assert.equal(await viewer.locator('.widget[data-widget="overview"].span-12').count(), 1);
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally { await env.close(); }
});

test('P4-Referenzboard und Vollsicherung bleiben im Browser ohne CSV-Quelle berechenbar',
  { skip: !process.env.EWD_P4_BROWSER || !loopback, timeout: 180000 }, async () => {
    const env = await environment();
    const chooseAndClick = async (page, folder, id, result) => {
      await choose(page, folder);
      await click(page, id, result);
    };
    try {
      let context = await env.launch('en-US');
      const admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      await seed(admin, 'source', await fromDisk('Basis'));
      await chooseAndClick(admin, 'data', 'data-folder', 'Datenordner geöffnet');
      await chooseAndClick(admin, 'results', 'release-folder', 'Ergebnisordner geöffnet');
      await panel(admin, 'import');
      await chooseAndClick(admin, 'source', 'source-folder', '12 übernommen');
      await panel(admin, 'analysis');
      await click(admin, 'calculate', '3 Stichtage ausgewertet');
      assert.match(await admin.locator('#reference-preview [data-kpi="KA-W020"]').textContent(), /Aufträge/);
      const fullStock = await admin.locator('#reference-preview [data-kpi="KA-W020"] .kpi-value').textContent();
      const rawGroups = await admin.locator('#reference-groups').textContent();
      await admin.locator('#ref-sector').selectOption('Wärme');
      await click(admin, 'reference-filter', 'private KA_003-Vorschau');
      await panel(admin, 'catalog');
      assert.equal(await admin.locator('#kpi-catalog tbody tr').filter({ hasText: /KA-W\d{3}/ }).count(), 65);
      if (await admin.locator('.version-label').textContent() === '0.4.3') {
        assert.equal(await admin.locator('#kpi-catalog tbody tr').filter({ hasText: 'KA-Q-OUTPUT-' }).count(), 16);
      }
      await image(admin, 'P4-KPI-Katalog');
      await panel(admin, 'release');
      await click(admin, 'draft', 'Entwurf separat gespeichert');
      await click(admin, 'publish', 'Version 1 veröffentlicht');
      await panel(admin, 'data');
      await chooseAndClick(admin, 'backup', 'system-backup', 'Sicherungsteile geprüft');
      await details(admin, '#data details summary');
      await chooseAndClick(admin, 'backup', 'restore-source', 'Sicherung gewählt');
      await chooseAndClick(admin, 'restored', 'restore-data', 'Leerer Datenordner gewählt');
      await chooseAndClick(admin, 'restored-results', 'restore-results', 'Leerer Ergebnisordner gewählt');
      admin.once('dialog', dialog => dialog.accept());
      await click(admin, 'system-restore', 'Teile wiederhergestellt');
      await admin.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const source = await root.getDirectoryHandle('source');
        const quarantine = await root.getDirectoryHandle('quarantine', { create: true });
        for await (const [file, handle] of source.entries()) {
          const content = await handle.getFile();
          const stream = await (await quarantine.getFileHandle(file, { create: true })).createWritable();
          await stream.write(content);
          await stream.close();
        }
        await root.removeEntry('source', { recursive: true });
      });
      context = await env.restart('en-US');
      const reopened = context.pages()[0];
      await reopened.goto(env.url('01_ADMIN/Admin.html'));
      await chooseAndClick(reopened, 'restored', 'data-folder', '12 gespeicherte Stände');
      await chooseAndClick(reopened, 'restored-results', 'release-folder', 'Ergebnisordner geöffnet');
      await panel(reopened, 'analysis');
      await click(reopened, 'calculate', '3 Stichtage ausgewertet');
      assert.equal(await reopened.locator('#reference-preview [data-kpi="KA-W020"] .kpi-value').textContent(), fullStock);
      assert.equal(await reopened.locator('#reference-groups').textContent(), rawGroups);
      await image(reopened, 'P4-Referenz-Admin');
      await panel(reopened, 'release');
      await click(reopened, 'draft', 'Entwurf separat gespeichert');
      await click(reopened, 'publish', 'Version 2 veröffentlicht');
      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
      await chooseAndClick(viewer, 'restored-results', 'folder', 'Freigaben geprüft');
      if (await viewer.locator('#ka-navigation').count()) await viewer.locator('#boards a[href="#ka"]').click();
      await viewer.getByRole('link', { name: /^(Rückstandsmanagement|Überfällige Abrechnungsaufträge)$/ }).click();
      assert.equal(await viewer.locator('[data-kpi="KA-W020"] .kpi-value').textContent(), fullStock);
      assert.match(await viewer.locator('#active').textContent(), /Version 2/);
      assert.doesNotMatch(await viewer.locator('#board').textContent(), /Prüfung nötig|SYN-Nord/);
      await image(viewer, 'P4-Referenz-Anwender');
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
    } finally { await env.close(); }
  });

test('P4-Fachboard zeigt den Rechnungsoutput, Szenario, Tastatur-Layout, Freigabe und Rückfall',
  { skip: !process.env.EWD_P4_FINAL || !loopback, timeout: 180000 }, async () => {
    const env = await environment();
    try {
      const context = await env.launch('en-US');
      const admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      await seed(admin, 'source', await fromDisk('Fachboard'));
      await choose(admin, 'data');
      await click(admin, 'data-folder', 'Datenordner geöffnet');
      await choose(admin, 'results');
      await click(admin, 'release-folder', 'Ergebnisordner geöffnet');
      await panel(admin, 'import');
      await choose(admin, 'source');
      await click(admin, 'source-folder', '7 übernommen');
      await panel(admin, 'analysis');
      for (const [field, value] of Object.entries({
        month: '02.2028', cases: '240', minutes: '15', hoursPerFte: '120', availableFte: '0.25', arrivals: '2', departures: '3',
      })) await admin.locator('#staff-' + field).fill(value);
      await click(admin, 'staff-save', 'Szenario gespeichert');
      await click(admin, 'calculate', '5 Stichtage ausgewertet');
      await panel(admin, 'release');
      await click(admin, 'draft', 'Entwurf separat gespeichert');
      await click(admin, 'publish', 'Version 1 veröffentlicht');

      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
      await choose(viewer, 'results');
      await click(viewer, 'folder', 'Freigaben geprüft');
      await context.setOffline(true);
      if (await viewer.locator('#ka-navigation').count() && !await viewer.locator('#ka-navigation').isVisible()) {
        await viewer.locator('#boards a[href="#ka"]').click();
      }
      await viewer.getByRole('link', { name: 'Rechnungsoutput', exact: true }).click();
      const outputValue = viewer.locator('[data-kpi="KA-W001"] .kpi-value');
      assert.equal(await outputValue.textContent(), '10');
      assert.equal(await viewer.locator('[data-kpi="KA-W014"] .kpi-value').textContent(), '2');
      await image(viewer, 'P4-Output');
      await viewer.locator('#from').fill('20.01.2028');
      await viewer.locator('#to').fill('21.01.2028');
      assert.equal(await outputValue.textContent(), '2');
      const firstWidget = viewer.locator('[data-kpi="KA-W001"]');
      await firstWidget.locator('summary').click();
      const logs = [];
      viewer.on('console', message => logs.push(message.text()));
      const exported = viewer.waitForEvent('download', { timeout: 5000 }).catch(error => {
        throw new Error(JSON.stringify({ errors: env.errors, console: logs }), { cause: error });
      });
      await firstWidget.getByRole('button', { name: 'Angezeigte Werte speichern' }).click();
      assert.match(await fs.readFile(await (await exported).path(), 'utf8'), /"21\.01\.2028";"2"/);
      await click(viewer, 'reset-filters');

      await viewer.getByRole('link', { name: /^(Buchungsmonitor|Buchungsdaten fehlerhaft)$/ }).click();
      assert.equal(await viewer.locator('[data-kpi="KA-W041"] .kpi-value').textContent(), '3');
      assert.equal(await viewer.locator('[data-kpi="KA-W042"] .kpi-value').textContent(), '1');
      await image(viewer, 'P4-Buchungsmonitor');
      await viewer.getByRole('link', { name: /^(Forecast und Einsatzplanung|Forecast)$/ }).click();
      if (await viewer.locator('.bi-more > summary').count()) await viewer.locator('.bi-more > summary').click();
      const capacity = viewer.locator('[data-kpi="KA-W066"]');
      await capacity.locator('summary').click();
      assert.match(await capacity.locator('table').textContent(), /01\.02\.202860/);
      await capacity.locator('summary').click();
      await image(viewer, 'P4-Forecast');

      await panel(admin, 'layout');
      await admin.locator('#designer-board').selectOption('output');
      await admin.locator('#designer-widget').selectOption('KA-W001');
      await admin.locator('#designer-remove').press('Enter');
      await admin.locator('#designer-widget').selectOption('KA-W002');
      await admin.locator('#designer-left').press('Enter');
      await admin.locator('#designer-wider').press('Enter');
      assert.match(await admin.locator('#designer-status').textContent(), /Position 3, 1 · Größe 4/);
      await admin.locator('#designer-add-widget').selectOption('KA-W041');
      await admin.locator('#designer-add').press('Enter');
      const designGrid = admin.locator('#designer-grid');
      await designGrid.locator('[data-widget="KA-W041"]').dragTo(designGrid, { targetPosition: { x: 8, y: 76 } });
      assert.match(await admin.locator('#designer-status').textContent(), /Position 1, 3/);
      await admin.locator('#designer-preview').press('Enter');
      assert.equal(await admin.locator('#designer-preview-area [data-kpi="KA-W041"]').count(), 1);
      await image(admin, 'P4-Layoutdesigner');
      await click(admin, 'designer-save', 'Layout 1 gespeichert');
      await panel(admin, 'release');
      await click(admin, 'publish', 'Speichern Sie einen Entwurf');
      await click(admin, 'draft', 'Entwurf separat gespeichert');
      await click(admin, 'publish', 'Version 2 veröffentlicht');

      await context.setOffline(false);
      await viewer.reload();
      await choose(viewer, 'results');
      await click(viewer, 'folder', 'Freigaben geprüft');
      if (await viewer.locator('#ka-navigation').count() && !await viewer.locator('#ka-navigation').isVisible()) {
        await viewer.locator('#boards a[href="#ka"]').click();
      }
      await viewer.getByRole('link', { name: 'Rechnungsoutput', exact: true }).click();
      assert.equal(await viewer.locator('[data-kpi="KA-W001"]').count(), 0);
      assert.equal(await viewer.locator('[data-kpi="KA-W041"] .kpi-value').textContent(), '3');
      await findOption(admin, 'versions', /^Version 1/);
      await click(admin, 'rollback', 'Rückfall als Version 3');
      await viewer.reload();
      await choose(viewer, 'results');
      await click(viewer, 'folder', 'Freigaben geprüft');
      assert.equal(await outputValue.textContent(), '10');
      assert.match(await viewer.locator('#active').textContent(), /Layout 0 · Rückfall/);
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
    } finally { await env.close(); }
  });

test('P4-Programmupdate liest frühere Historie, Importmessungen und Freigabe bytegleich',
  { skip: !previous || !loopback, timeout: 100000 }, async () => {
    const env = await environment();
    const registry = page => page.evaluate(async () => {
      const storage = await navigator.storage.getDirectory();
      const directory = await storage.getDirectoryHandle('data');
      const files = [];
      for await (const [name, handle] of directory.entries()) {
        if (!/^ka-(index|part|policy|batch)-/.test(name)) continue;
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await (await handle.getFile()).arrayBuffer()));
        files.push([name, Array.from(hash).join('.')]);
      }
      return files.sort(([a], [b]) => a.localeCompare(b));
    });
    try {
      const context = await env.launch('en-US');
      const admin = context.pages()[0];
      await admin.goto(env.url('previous/01_ADMIN/Admin.html'));
      await seed(admin, 'source', await fromDisk('Basis'));
      await choose(admin, 'data');
      await click(admin, 'data-folder', 'Datenordner geöffnet');
      await choose(admin, 'results');
      await click(admin, 'release-folder', 'Ergebnisordner geöffnet');
      await panel(admin, 'import');
      await choose(admin, 'source');
      await click(admin, 'source-folder', '12 übernommen');
      await panel(admin, 'analysis');
      await click(admin, 'calculate', '3 Stichtage ausgewertet');
      await panel(admin, 'release');
      await click(admin, 'draft', 'Entwurf separat gespeichert');
      await click(admin, 'publish', 'Version 1 veröffentlicht');
      const before = await registry(admin);
      assert.ok(before.length >= 24);

      await admin.goto(env.url('01_ADMIN/Admin.html'));
      assert.match(await admin.locator('.version-label').textContent(), /0\.4\.[0-8]/);
      await choose(admin, 'data');
      await click(admin, 'data-folder', '12 gespeicherte Stände');
      await choose(admin, 'results');
      await click(admin, 'release-folder', 'Ergebnisordner geöffnet');
      assert.deepEqual(await registry(admin), before);
      await panel(admin, 'analysis');
      await click(admin, 'calculate', '3 Stichtage ausgewertet');
      await panel(admin, 'release');
      await click(admin, 'draft', 'Entwurf separat gespeichert');
      await click(admin, 'publish', 'Version 2 veröffentlicht');
      assert.deepEqual(await registry(admin), before);
      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
      await choose(viewer, 'results');
      await click(viewer, 'folder', 'Freigaben geprüft');
      await details(viewer, '.version-tools summary');
      await findOption(viewer, 'versions', /^Version 1/);
      await click(viewer, 'switch', 'Gewählte Version angezeigt');
      assert.match(await viewer.locator('#active').textContent(), /Version 1/);
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
    } finally { await env.close(); }
  });

test('Historie, unvollständige Lieferung und Nachtrag mit je einem Start bis zur Veröffentlichung',
  { skip: !process.env.EWD_P41_BROWSER || !loopback, timeout: 180000 }, async t => {
    const env = await environment();
    const chooseAndClick = async (page, folder, id, result) => { await choose(page, folder); await click(page, id, result); };
    const position = page => page.evaluate(() => window.scrollTo(0, 0));
    try {
      const context = await env.launch('de-DE');
      const admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      const original = await fromDisk('Wochenlauf/Erstimport');
      const follow = await fromDisk('Wochenlauf/Folgewoche');
      await seed(admin, 'source', original);
      await chooseAndClick(admin, 'data', 'data-folder', 'Datenordner geöffnet');
      await chooseAndClick(admin, 'results', 'release-folder', 'Ergebnisordner geöffnet');
      await chooseAndClick(admin, 'source', 'week-source', 'Eingangsordner verbunden');
      await panel(admin, 'wochenlauf');
      let started = performance.now();
      await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');
      const initialMs = performance.now() - started;
      assert.match(await admin.locator('#week-outcome').textContent(), /Bestanden mit Hinweisen/);
      assert.match(await admin.locator('#week-notes').textContent(), /unendliche Fristen/);
      await position(admin);
      await image(admin, '01-Wochenimport');

      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
      started = performance.now();
      await chooseAndClick(viewer, 'results', 'folder', 'Freigaben geprüft');
      await viewer.locator('#boards a[href="#ka"]').click();
      await viewer.locator('#board [data-kpi="KA-W001"] .kpi-value').waitFor();
      const openMs = performance.now() - started;
      assert.deepEqual(await viewer.locator('#boards a').allTextContents(), ['Mainboard', 'Kundenabrechnung', 'Marktkommunikation',
        'Lieferantenwechsel', 'Stammdatenklärung', 'Forderungsmanagement', 'Netzabrechnung', 'Dezentrale Abrechnung']);
      assert.deepEqual((await viewer.locator('#ka-nav a').allTextContents()).slice(0, 5),
        ['Übersicht', 'Rechnungsoutput', 'Überfällige Abrechnungsaufträge', 'Forecast', 'Buchungsdaten fehlerhaft']);
      await position(viewer);
      await image(viewer, '02-KA-Uebersicht');

      await seed(admin, 'source', follow.slice(0, 3));
      await click(admin, 'week-run', 'Version 2 automatisch veröffentlicht');
      assert.match(await admin.locator('#week-notes').textContent(), /KA_006.*Älterer erfasster Quellstand/);
      await seed(admin, 'source', follow.slice(3));
      started = performance.now();
      await click(admin, 'week-run', 'Version 3 automatisch veröffentlicht');
      const followingMs = performance.now() - started;
      await click(admin, 'week-run', 'Die aktuelle Freigabe ist bereits vorhanden');
      await details(viewer, '.version-tools summary');
      await click(viewer, 'refresh', 'Neue Freigabe verfügbar');
      assert.match(await viewer.locator('#active').textContent(), /Version 1/);
      await findOption(viewer, 'versions', /^Version 3/);
      await click(viewer, 'switch', 'Gewählte Version angezeigt');
      assert.equal(await viewer.locator('#versions option').count(), 3);
      await viewer.locator('.version-tools summary').click();

      await viewer.getByRole('link', { name: 'Rechnungsoutput', exact: true }).click();
      started = performance.now();
      await viewer.locator('#output-cadence').selectOption('quarter');
      await viewer.locator('#board .bi-plot canvas').first().waitFor();
      const filterMs = performance.now() - started;
      assert.equal(await viewer.locator('[data-kpi="KA-W001"] .kpi-value').count(), 1);
      const firstChart = viewer.locator('#board [data-kpi="KA-W005"]').first();
      await firstChart.locator('.bi-inspect select').selectOption({ index: 0 });
      assert.match(await firstChart.locator('output').textContent(), /Gebuchte Rechnungen/);
      await position(viewer);
      await image(viewer, '03-Rechnungsoutput');
      for (const [label, expected, capture] of [
        ['Überfällige Abrechnungsaufträge', 'KA_003', '04-Auftraege'],
        ['Forecast', 'KA_005', '05-Forecast'],
        ['Buchungsdaten fehlerhaft', 'KA_006', '06-Buchungsdaten'],
      ]) {
        await viewer.getByRole('link', { name: label, exact: true }).click();
        await viewer.waitForFunction(source => document.querySelector('#board-context').textContent.includes(source), expected);
        assert.match(await viewer.locator('#board-context').textContent(), new RegExp(expected));
        await position(viewer);
        await image(viewer, capture);
      }
      await viewer.locator('#category-choice').selectOption('sector/strom');
      assert.match(await viewer.locator('[data-kpi="KA-W041"]').textContent(), /keine freigegebene Filtergrundlage/);
      await viewer.getByRole('link', { name: 'Überfällige Abrechnungsaufträge', exact: true }).click();
      assert.equal(await viewer.locator('#category-choice').inputValue(), 'sector/strom');
      assert.ok(await viewer.locator('[data-kpi="KA-W020"] .kpi-value').textContent());
      await viewer.evaluate(() => { document.documentElement.style.zoom = '1.25'; });
      try {
        await viewer.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, null, { timeout: 5000 });
      } catch (error) {
        const overflow = await viewer.evaluate(() => [...document.querySelectorAll('body *')].map(node => [node.tagName, node.className,
          Math.round(node.getBoundingClientRect().right)]).filter(entry => entry[2] > window.innerWidth + 1).slice(0, 15));
        throw new Error('125 % Zoom: ' + JSON.stringify(overflow), { cause: error });
      }
      await context.setOffline(true);
      await click(viewer, 'reset-filters');
      assert.ok(await viewer.locator('[data-kpi="KA-W020"] .kpi-value').textContent());
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
      t.diagnostic(JSON.stringify({ initialMs, followingMs, openMs, filterMs, initialFiles: original.length, followingFiles: follow.length }));
    } finally { await env.close(); }
  });

test('0.4.1 geschütztes Pilotprofil und lokaler Referenzabgleich mit synthetischen Testkopien',
  { skip: !process.env.EWD_P41_BROWSER || !loopback, timeout: 100000 }, async () => {
    const env = await environment();
    const chooseAndClick = async (page, folder, id, result) => { await choose(page, folder); await click(page, id, result); };
    try {
      const context = await env.launch('de-DE');
      const admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      await admin.locator('#profile-mode').selectOption('pilot');
      admin.once('dialog', dialog => dialog.accept());
      await chooseAndClick(admin, 'pilot-data', 'data-folder', 'Datenordner geöffnet');
      await chooseAndClick(admin, 'pilot-results', 'release-folder', 'Ergebnisordner geöffnet');
      await seed(admin, 'pilot-source', await fromDisk('Wochenlauf/Folgewoche'));
      await chooseAndClick(admin, 'pilot-source', 'week-source', 'Eingangsordner verbunden');
      await panel(admin, 'catalog');
      await admin.locator('#mapping-dimension').selectOption('sector');
      await admin.locator('#mapping-target').selectOption('strom');
      await admin.locator('#mapping-raw').fill('SYN-STROM');
      await admin.locator('#mapping-confirm').check();
      await click(admin, 'mapping-save', 'Zuordnung versioniert gespeichert');
      await panel(admin, 'wochenlauf');
      await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');
      await panel(admin, 'catalog');
      await admin.locator('#review-kind').selectOption('KA_005');
      await admin.locator('#review-expected').fill('4');
      await click(admin, 'review-run', 'Kontrollwert lokal geprüft');
      assert.match(await admin.locator('#review-result').textContent(), /Referenz 4.*Anwendung 4.*Abweichung 0/);
      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
      await chooseAndClick(viewer, 'pilot-data', 'folder', 'private Datenordner darf nicht geöffnet werden');
      await chooseAndClick(viewer, 'pilot-results', 'folder', 'Freigaben geprüft');
      assert.equal(await viewer.locator('#view-profile').textContent(), 'Lokaler Echtdatenpilot');
      await viewer.locator('#boards a[href="#ka"]').click();
      await viewer.getByRole('link', { name: 'Rechnungsoutput', exact: true }).click();
      const count = viewer.locator('[data-measure="count"] strong').first();
      await count.waitFor();
      const whole = await count.textContent();
      await viewer.locator('#ka-filter-panel').evaluate(node=>node.open=true);
      const sectors=viewer.locator('.multi-filter[data-dimension="sector"]');
      await sectors.evaluate(node=>node.open=true);
      await sectors.getByRole('checkbox',{name:'Strom',exact:true}).check();
      await viewer.waitForFunction(value=>document.querySelector('[data-measure="count"] strong')?.textContent!==value,whole);
      assert.notEqual(whole,await count.textContent());
      assert.equal(await viewer.getByRole('button', { name: 'Angezeigte Werte speichern' }).count(), 0);
      assert.doesNotMatch(await viewer.locator('#board').textContent(), /SYN-STROM/);
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
    } finally { await env.close(); }
  });

test('0.4.2 verbindet mit einer Auswahl und berechnet aus dem leeren Eingang erneut',
  { skip: !process.env.EWD_P42_BROWSER || !loopback, timeout: 100000 }, async t => {
    const env = await environment();
    try {
      const context = await env.launch('de-DE');
      const admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      const incoming = await fromDisk('Wochenlauf/Folgewoche');
      await admin.evaluate(async files => {
        const storage = await navigator.storage.getDirectory();
        const root = await storage.getDirectoryHandle('delivery', { create: true });
        const folders = ['01_ADMIN', '02_IMPORT', '03_DATA', '04_RELEASE', '05_UPDATE', '06_ARCHIV', '07_BACKUP', '08_DOKUMENTATION'];
        const children = await Promise.all(folders.map(name => root.getDirectoryHandle(name, { create: true })));
        const write = async (directory, name, text) => {
          const stream = await (await directory.getFileHandle(name, { create: true })).createWritable();
          await stream.write(text);
          await stream.close();
        };
        for (const [i, role] of [[2, 'workspace'], [3, 'results']]) {
          await write(children[i], 'ewd-p2-ordner.json', JSON.stringify({ format: 'ewd-p2-folder-1', role }));
        }
        for (const [name, text] of files) await write(children[1], name, text);
      }, incoming);
      await choose(admin, 'delivery');
      await click(admin, 'dashboard-root', 'Stammordner verbunden');
      assert.equal(await admin.evaluate(() => window.picked), 1);
      await panel(admin, 'wochenlauf');
      await admin.locator('#archive-exclusive').check();
      const start = performance.now();
      await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');
      const archiveMs = performance.now() - start;
      const inventory = await admin.evaluate(async () => {
        const storage = await navigator.storage.getDirectory();
        const root = await storage.getDirectoryHandle('delivery');
        const source = await root.getDirectoryHandle('02_IMPORT');
        const archive = await root.getDirectoryHandle('06_ARCHIV');
        const files = [];
        async function collect(directory) {
          for await (const handle of directory.values()) {
            if (handle.kind === 'directory') await collect(handle);
            else files.push([handle.name, await (await handle.getFile()).text()]);
          }
        }
        await collect(archive);
        return { remaining: !(await source.values().next()).done, files };
      });
      assert.equal(inventory.remaining, false);
      assert.deepEqual(inventory.files.sort(), incoming.sort());
      await admin.evaluate(() => window.scrollTo(0, 0));
      await image(admin, '01-Wochenimport-mit-Archiv');
      assert.equal(await admin.evaluate(() => window.picked), 1);
      // Remove only the browser-managed synthetic copies to test complete source independence.
      await admin.evaluate(async () => {
        const storage = await navigator.storage.getDirectory();
        const root = await storage.getDirectoryHandle('delivery');
        await root.removeEntry('06_ARCHIV', { recursive: true });
        await root.getDirectoryHandle('06_ARCHIV', { create: true });
      });
      const reopened = await context.newPage();
      await reopened.goto(env.url('01_ADMIN/Admin.html'));
      await choose(reopened, 'delivery');
      await click(reopened, 'dashboard-root', 'Stammordner verbunden');
      await panel(reopened, 'wochenlauf');
      const repeat = performance.now();
      await click(reopened, 'week-run', 'Die aktuelle Freigabe ist bereits vorhanden');
      const emptyMs = performance.now() - repeat;
      assert.equal(await reopened.evaluate(() => window.picked), 1);
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
      t.diagnostic(JSON.stringify({ archiveMs, emptyMs, files: incoming.length }));
    } finally { await env.close(); }
  });

test('0.4.3 zeigt geprüfte Beträge erst nach Freigabe und erhält Kalenderfilter über Sideboards',
  { skip: !process.env.EWD_P43_BROWSER || !loopback, timeout: 120000 }, async () => {
    const env = await environment();
    try {
      const context = await env.launch('de-DE');
      const admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      const original = await fromDisk('Wochenlauf/Erstimport');
      await seed(admin, 'source', original);
      for (const [folder, action, result] of [['data', 'data-folder', 'Datenordner geöffnet'],
        ['results', 'release-folder', 'Ergebnisordner geöffnet'], ['source', 'week-source', 'Eingangsordner verbunden']]) {
        await choose(admin, folder);
        await click(admin, action, result);
      }
      await panel(admin, 'wochenlauf');
      await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');

      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
      await choose(viewer, 'results');
      await click(viewer, 'folder', 'Freigaben geprüft');
      await viewer.locator('#boards a[href="#ka"]').click();
      await viewer.getByRole('link', { name: 'Rechnungsoutput', exact: true }).click();
      const volume = viewer.locator('[data-kpi="KA-Q-OUTPUT-VOLUME"]');
      await volume.waitFor();
      const currentProfile = /^0\.4\.[78]$/.test(await admin.locator('.version-label').textContent());
      if (currentProfile) assert.match(await volume.locator('.kpi-value').textContent(), /€$/);
      else assert.match(await volume.textContent(), /Betragsdefinition fehlt/);

      await panel(admin, 'catalog');
      await click(admin, 'finance-preview', 'Private Vorschau bereit');
      assert.match(await admin.locator('#finance-preview-table').textContent(), /Forderung/);
      if (currentProfile) {
        assert.match(await admin.locator('#finance-profile').textContent(), /Finanzdefinition 2/);
        assert.equal(await admin.locator('#finance-draft').isVisible(), false);
        assert.equal(await admin.locator('#finance-approve').isVisible(), false);
      } else {
      await admin.locator('#finance-receivable').fill('Forderung');
      await admin.locator('#finance-credit').fill('Gutschrift');
      await admin.locator('#finance-credit-sign').selectOption('negative');
      await click(admin, 'finance-draft', 'Betragsdefinition versioniert gespeichert');
      assert.match(await admin.locator('#finance-state').textContent(), /Entwurf/);
      await admin.locator('#finance-confirm').check();
      await click(admin, 'finance-approve', 'Betragsdefinition versioniert gespeichert');
      assert.match(await admin.locator('#finance-state').textContent(), /bestätigt/);
      }
      await admin.locator('#mapping-dimension').selectOption('company');
      await admin.locator('#mapping-raw').fill('SYN-LIEFERANT');
      await admin.locator('#mapping-target').selectOption('a');
      await admin.locator('#mapping-confirm').check();
      await click(admin, 'mapping-save', 'Zuordnung versioniert gespeichert');

      await panel(admin, 'wochenlauf');
      await click(admin, 'week-run', 'Version 2 automatisch veröffentlicht');
      await details(viewer, '.version-tools summary');
      await click(viewer, 'refresh', 'Neue Freigabe verfügbar');
      await findOption(viewer, 'versions', /^Version 2/);
      await click(viewer, 'switch', 'Gewählte Version angezeigt');
      await viewer.locator('.version-tools summary').click();
      assert.match(await volume.locator('.kpi-value').textContent(), /€$/);
      await viewer.locator('#board .bi-plot canvas').first().waitFor();
      await image(viewer, '01-Rechnungsoutput');
      await viewer.locator('[data-kpi="KA-W005"]').evaluate(node => node.scrollIntoView({ block: 'center' }));
      await image(viewer, '03-Output-je-Woche');

      await viewer.getByText('Gesellschaften und Rechnungsbeträge', { exact: true }).click();
      const companies = viewer.locator('[data-kpi="KA-Q-OUTPUT-COMPANY-TABLE"]');
      assert.match(await companies.textContent(), /Gesellschaft A/);
      assert.doesNotMatch(await companies.textContent(), /SYN-LIEFERANT/);
      await viewer.locator('[data-kpi="KA-Q-OUTPUT-COMPANY-AMOUNTS"]').evaluate(node => node.scrollIntoView({ block: 'center' }));
      await image(viewer, '02-Gesellschaften');
      await viewer.getByText('Latenzen je Kalenderwoche', { exact: true }).click();
      const trend = viewer.locator('[data-kpi="KA-Q-OUTPUT-LAG-WEEKS"]');
      const sort = trend.getByRole('button', { name: 'Median in Tagen' });
      await sort.click();
      assert.equal(await sort.locator('..').getAttribute('aria-sort'), 'ascending');
      await viewer.locator('#calendar-year').selectOption('2028');
      await viewer.getByRole('link', { name: 'Überfällige Abrechnungsaufträge', exact: true }).click();
      assert.equal(await viewer.locator('#calendar-year').inputValue(), '2028');
      await viewer.locator('#reset-filters').click();
      assert.equal(await viewer.locator('#calendar-year').inputValue(), '');
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
    } finally { await env.close(); }
  });

test('0.4.4 zeigt beobachtete Stände und trennt Buchungsstatus und Fehlerklassen',
  { skip: !process.env.EWD_P44_BROWSER || !loopback, timeout: 100000 }, async () => {
    const env = await environment();
    try {
      const context = await env.launch('de-DE');
      const admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      await seed(admin, 'source', await fromDisk('Wochenlauf/Erstimport'));
      for (const [folder, action, result] of [['data', 'data-folder', 'Datenordner geöffnet'],
        ['results', 'release-folder', 'Ergebnisordner geöffnet'], ['source', 'week-source', 'Eingangsordner verbunden']]) {
        await choose(admin, folder);
        await click(admin, action, result);
      }
      await panel(admin, 'wochenlauf');
      await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');

      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
      await choose(viewer, 'results');
      await click(viewer, 'folder', 'Freigaben geprüft');
      await viewer.locator('#boards a[href="#ka"]').click();
      await viewer.getByRole('link', { name: 'Überfällige Abrechnungsaufträge', exact: true }).click();
      await viewer.locator('#stock-compare').waitFor();
      await viewer.waitForFunction(() => document.querySelector('#stock-compare').options.length > 3);
      const choices = await viewer.locator('#stock-compare option').evaluateAll(options => options.map(node => node.value));
      assert.ok(choices.length > 3);
      await viewer.locator('#stock-compare').selectOption(choices[2]);
      assert.match(await viewer.locator('.stock-comparison').textContent(), /Veränderung/);
      assert.match(await viewer.locator('[data-kpi="KA-Q-BACKLOG-CONTRACTS"] .kpi-value').textContent(), /^\d/);
      await image(viewer, '01-Bestandsvergleich');
      const errors = viewer.locator('[data-kpi="KA-Q-BACKLOG-ERROR-MOVES"] table');
      assert.match(await errors.textContent(), /Wechsel hinein/);
      assert.doesNotMatch(await errors.textContent(), /SYN-/);
      await viewer.getByText('Planmonate und Planvergleich', { exact: true }).click();
      const periods = viewer.locator('[data-kpi="KA-Q-BACKLOG-PLAN-PERIODS"]');
      assert.match(await periods.textContent(), /Planversion vom/);
      await periods.evaluate(node => node.scrollIntoView({ block: 'center' }));
      await image(viewer, '03-Planmonate');
      await viewer.getByRole('link', { name: 'Buchungsdaten fehlerhaft', exact: true }).click();
      assert.equal(await viewer.locator('#stock-compare').inputValue(), choices[2]);
      const status = viewer.locator('[data-kpi="KA-Q-BOOKING-STATUS-MOVES"]');
      const rows = status.locator('tbody tr');
      await rows.first().waitFor();
      assert.equal(await rows.count(), 9);
      assert.match(await status.textContent(), /geprüft hat Fehler/);
      assert.match(await status.textContent(), /für Buchung/);
      await status.evaluate(node => node.scrollIntoView({ block: 'center' }));
      await image(viewer, '02-Statuswechsel');
      await viewer.locator('#reset-filters').click();
      assert.equal(await viewer.locator('#stock-compare').inputValue(), '');
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
    } finally { await env.close(); }
  });

test('0.4.5 friert eine Prognose ein und vergleicht sie nach neuer Lieferung ohne Neuberechnung',
  { skip: !process.env.EWD_P45_BROWSER || !loopback, timeout: 120000 }, async () => {
    const env = await environment();
    try {
      const context = await env.launch('de-DE');
      const admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      const original = await fromDisk('Wochenlauf/Erstimport');
      await seed(admin, 'source', original);
      for (const [folder, action, result] of [['data', 'data-folder', 'Datenordner geöffnet'],
        ['results', 'release-folder', 'Ergebnisordner geöffnet'], ['source', 'week-source', 'Eingangsordner verbunden']]) {
        await choose(admin, folder);
        await click(admin, action, result);
      }
      await panel(admin, 'wochenlauf');
      await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');
      await panel(admin, 'analysis');
      for (const [field, value] of Object.entries({
        month: '04.2028', cases: '240', minutes: '15', hoursPerFte: '120', availableFte: '0.25', arrivals: '2', departures: '3',
      })) await admin.locator('#staff-' + field).fill(value);
      await admin.locator('#staff-risk-weeks').fill('2');
      await admin.locator('#staff-risk-cases').fill('2');
      await admin.locator('#plan-choice').selectOption('current');
      await click(admin, 'staff-save', 'Szenario gespeichert');
      await click(admin, 'calculate', 'Stichtage ausgewertet');
      await click(admin, 'frist-audit', 'Private Fristprüfung');
      assert.match(await admin.locator('#frist-audit-table').textContent(), /Originalfrist/);
      await admin.locator('#freeze-title').fill('SYN-Nicht-veroeffentlichen');
      await click(admin, 'freeze-projection', 'Prognose eingefroren');
      await panel(admin, 'release');
      await click(admin, 'draft', 'Entwurf separat gespeichert');
      await click(admin, 'publish', 'Version 2 veröffentlicht');

      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
      await choose(viewer, 'results');
      await click(viewer, 'folder', 'Freigaben geprüft');
      await viewer.locator('#boards a[href="#ka"]').click();
      await viewer.getByRole('link', { name: 'Forecast', exact: true }).click();
      const chart = viewer.locator('[data-kpi="KA-Q-FORECAST-TREND"]');
      await chart.getByRole('button', { name: 'Zeitraum übernehmen' }).click();
      assert.match(await viewer.locator('#from').inputValue(), /^01\.\d{2}\.202[89]$/);
      await viewer.locator('#reset-filters').click();
      const terms = viewer.locator('[data-kpi="KA-Q-FORECAST-TERMS"]');
      await terms.waitFor();
      assert.match(await terms.textContent(), /ISO-Woche/);
      await terms.evaluate(node => node.scrollIntoView({ block: 'center' }));
      await image(viewer, '01-Terminplan');
      await viewer.getByRole('link', { name: 'Zur Bestandsprognose' }).click();
      const projection = viewer.locator('#stock-projection');
      await projection.locator('tbody tr').first().waitFor();
      const before = await projection.locator('tbody tr').first().locator('td').allTextContents();
      assert.equal(before[3], 'Keine Daten');
      assert.doesNotMatch(await projection.textContent(), /SYN-Nicht/);
      await viewer.getByText('Vergleichbare Wochen und beobachtete Abgänge', { exact: true }).click();
      const risk = viewer.locator('[data-kpi="KA-Q-FORECAST-RISK"]');
      assert.match(await risk.textContent(), /Mindestwochen je Gruppe/);

      await seed(admin, 'source', await fromDisk('Wochenlauf/Folgewoche'));
      await panel(admin, 'wochenlauf');
      await click(admin, 'week-run', 'Version 3 automatisch veröffentlicht');
      await details(viewer, '.version-tools summary');
      await click(viewer, 'refresh', 'Neue Freigabe verfügbar');
      await findOption(viewer, 'versions', /^Version 3/);
      await click(viewer, 'switch', 'Gewählte Version angezeigt');
      await viewer.locator('.version-tools summary').click();
      const after = await projection.locator('tbody tr').first().locator('td').allTextContents();
      assert.deepEqual(after.slice(0, 2), before.slice(0, 2));
      assert.equal(after[2], '03.04.2028');
      assert.notEqual(after[3], 'Keine Daten');
      await projection.evaluate(node => node.scrollIntoView({ block: 'start' }));
      await image(viewer, '02-Eingefrorener-Bestand');
      if (snapshots) {
        const boards = [['Übersicht', 'Uebersicht'], ['Rechnungsoutput', 'Rechnungsoutput'],
          ['Überfällige Abrechnungsaufträge', 'Rueckstand'], ['Buchungsdaten fehlerhaft', 'Buchungsdaten'],
          ['Forecast', 'Forecast']];
        for (const [label, file] of boards) {
          await viewer.getByRole('link', { name: label, exact: true }).click();
          await viewer.getByRole('heading', { name: label, exact: true, level: 1 }).waitFor();
          await viewer.evaluate(() => window.scrollTo(0, 0));
          await image(viewer, 'Sideboard-' + file);
          await viewer.evaluate(() => { document.documentElement.style.zoom = '1.25'; });
          await viewer.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
          await viewer.screenshot({ path: join(snapshots, 'Sideboard-' + file + '-Zoom125.png'), animations: 'disabled' });
          await viewer.evaluate(() => { document.documentElement.style.zoom = ''; });
        }
      }
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
    } finally { await env.close(); }
  });

test('0.4.6 veröffentlicht aus leerem Stammordner jeden Export eigenständig und behält bei gemischten Nachträgen gültige Quellen',
  { skip: !process.env.EWD_P46_BROWSER || !loopback, timeout: 150000 }, async () => {
    const { singles, mixed, malformed } = require('../scripts/fixtures-source-autonomy.cjs');
    const env = await environment();
    const names = { KA_001: ['output', 'Rechnungsoutput'], KA_003: ['backlog', 'Überfällige Abrechnungsaufträge'],
      KA_005: ['forecast', 'Forecast'], KA_006: ['booking', 'Buchungsdaten fehlerhaft'] };
    const prepare = (page, root, entries) => page.evaluate(async ({ root, entries }) => {
      const storage = await navigator.storage.getDirectory();
      const folder = await storage.getDirectoryHandle(root, { create: true });
      const directories = new Map();
      for (const name of ['01_ADMIN', '02_IMPORT', '03_DATA', '04_RELEASE', '05_UPDATE', '06_ARCHIV', '07_BACKUP', '08_DOKUMENTATION']) {
        directories.set(name, await folder.getDirectoryHandle(name, { create: true }));
      }
      const write = async (target, name, data) => {
        const writer = await (await directories.get(target).getFileHandle(name, { create: true })).createWritable();
        await writer.write(data);
        await writer.close();
      };
      for (const [dir, role] of [['03_DATA', 'workspace'], ['04_RELEASE', 'results']]) {
        await write(dir, 'ewd-p2-ordner.json', JSON.stringify({ format: 'ewd-p2-folder-1', role }));
      }
      for (const [name, bytes] of entries) await write('02_IMPORT', name, new Uint8Array(bytes));
    }, { root, entries: entries.map(([name, bytes]) => [name, Array.from(bytes)]) });

    try {
      const context = await env.launch('de-DE');
      let last;
      for (const [name, bytes] of singles) {
        const kind = name.slice(0, 6);
        const root = 'Stammordner-' + kind;
        const admin = await context.newPage();
        await admin.goto(env.url('01_ADMIN/Admin.html'));
        await prepare(admin, root, [[name, bytes]]);
        await choose(admin, root);
        await click(admin, 'dashboard-root', 'Stammordner verbunden');
        await panel(admin, 'wochenlauf');
        await admin.locator('#archive-exclusive').check();
        await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');
        assert.equal(await admin.evaluate(() => window.picked), 1);
        assert.match(await admin.locator('#archive-counts').textContent(), /1 archiviert/);
        const found = await admin.evaluate(async (root) => {
          const storage = await navigator.storage.getDirectory();
          const base = await storage.getDirectoryHandle(root);
          const entering = await base.getDirectoryHandle('02_IMPORT');
            for await (const _ of entering.values()) throw new Error('Eingang blieb gefüllt');
          async function visit(dir) {
            for await (const entry of dir.values()) {
              if (entry.kind === 'file') return Array.from(new Uint8Array(await (await entry.getFile()).arrayBuffer()));
              const result = await visit(entry);
              if (result) return result;
            }
          }
          return visit(await base.getDirectoryHandle('06_ARCHIV'));
        }, root);
        assert.deepEqual(found, Array.from(bytes));
        const viewer = await context.newPage();
        await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
        await choose(viewer, root + '/04_RELEASE');
        await click(viewer, 'folder', 'Freigaben geprüft');
        await viewer.locator('#boards a[href="#ka"]').click();
        await viewer.locator('#ka-nav a[href="#' + names[kind][0] + '"]').click();
        await viewer.getByRole('heading', { level: 1, name: names[kind][1], exact: true }).waitFor();
        await viewer.locator('#board .kpi-card').first().waitFor();
        assert.match(await viewer.locator('#board-context').textContent(), new RegExp(kind + '.*Historie'));
        if (kind === 'KA_006') {
          await image(viewer, '01-Einzelquelle-Buchung');
          last = { admin, viewer, root };
        } else {
          await viewer.locator('#ka-nav a[href="#booking"]').click();
          await viewer.getByText('Keine für diese Ansicht verfügbare Quelle im gewählten Stand.').waitFor();
          await viewer.close();
          await admin.close();
        }
      }
      const { admin, viewer, root } = last;
      await prepare(admin, root, [...singles.filter(([name]) => !name.startsWith('KA_006')), ...mixed, malformed]);
      await click(admin, 'week-run', 'Version 2 automatisch veröffentlicht');
      assert.match(await admin.locator('#week-notes').textContent(), /Prüfen Sie die Kopfzeile/);
      const incoming = await admin.evaluate(async root => {
        const storage = await navigator.storage.getDirectory();
        const base = await storage.getDirectoryHandle(root);
        const source = await base.getDirectoryHandle('02_IMPORT');
        const values = [];
        for await (const file of source.values()) values.push([file.name, Array.from(new Uint8Array(await (await file.getFile()).arrayBuffer()))]);
        return values;
      }, root);
      assert.deepEqual(incoming, [[malformed[0], Array.from(malformed[1])]]);
      await click(admin, 'week-run', 'Die aktuelle Freigabe ist bereits vorhanden');
      await details(viewer, '.version-tools summary');
      await click(viewer, 'refresh', 'Neue Freigabe verfügbar');
      await findOption(viewer, 'versions', /^Version 2/);
      await click(viewer, 'switch', 'Gewählte Version angezeigt');
      await viewer.locator('#ka-nav a[href="#backlog"]').click();
      await viewer.locator('#stock-grain').selectOption('week');
      assert.match(await viewer.locator('#filter-note').textContent(), /letzten erfassten Stand je Woche/);
      assert.match(await viewer.locator('#board-context').textContent(), /12\.01\.2028/);
      await image(viewer, '02-Gemischte-Quellen');
      await panel(admin, 'catalog');
      await admin.locator('#review-kind').selectOption('KA_003');
      await click(admin, 'review-source', 'Private Quellprüfung bereit');
      assert.match(await admin.locator('#review-fields').textContent(), /< 3 Monate/);
      assert.deepEqual(env.external, []);
      assert.deepEqual(env.errors, []);
    } finally { await env.close(); }
  });

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { generateMixed } = require('../scripts/fixtures-lw052-mixed.cjs');
const { fixtures } = require('../scripts/fixtures-lw051.cjs');
const { files: ka } = require('../scripts/fixtures-profile.cjs');
const { environment, prepare, choose, click, panel, seedFromFiles } = require('./browser-harness.cjs');

const mainWidget = { LW_002: 'LW2-K01', LW_005: 'LW5-K01', LW_006: 'LW6-K01', LW_007: 'LW7-K01' };
const rows = Number(process.env.EWD_LW052_MIXED_ROWS ?? 66_000);
const localized = value => new Intl.NumberFormat('de-DE').format(value);

test('Vier große LW-Quellen mit Antwortverläufen bleiben ohne und bei ungültigem LW_003 sichtbar', { timeout: 1200_000 }, async () => {
  const input = await fs.mkdtemp(join(tmpdir(), 'ewd052-mixed-input-'));
  const env = await environment();
  try {
    const expected = await generateMixed(input, rows);
    const context = await env.launch('de-DE'), admin = context.pages()[0], root = 'SYN-052-MIXED';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin, root, [...ka, ...Object.entries(fixtures()).filter(([name]) => name.startsWith('Prozess-Status'))]);
    const inputBytes = await seedFromFiles(admin, root, expected.files.map(name => join(input,name)));
    await choose(admin, root);
    await click(admin,'dashboard-root','Stammordner verbunden');
    await panel(admin,'wochenlauf');
    await admin.locator('#archive-exclusive').check();
    const started = performance.now();
    const waitVersion = async generation => {
      await admin.locator('#week-run').click();
      await admin.waitForFunction(generation => {
        const status = document.querySelector('#status')?.textContent ?? '';
        return status.includes('Version ' + generation + ' automatisch veröffentlicht.') ||
          status.includes('Die aktuelle Freigabe ist bereits vorhanden.');
      }, generation, { timeout: 420_000 }).catch(async error => {
        console.error(await admin.locator('#status').textContent(), await admin.locator('#week-notes').textContent());
        throw error;
      });
    };
    await waitVersion(1);
    const first = Math.round(performance.now()-started);
    const viewer = await context.newPage();
    const waitMetric = async (widget, value) => viewer.waitForFunction(({widget,value})=>
      document.querySelector(`[data-binding="${widget}"] .lw-kpi-value`)?.textContent === value,
      {widget,value:localized(value)}, {timeout:110_000});
    const checkGeneration = async (generation, checkFilter) => {
      await viewer.goto(env.url('04_RELEASE/Dashboard.html#wechsel'));
      await choose(viewer,root);
      await click(viewer,'dashboard-root-read','Freigaben geprüft');
      assert.match(await viewer.locator('#active').textContent(), new RegExp('Version ' + generation + '\\b'));
      for (const [source,widget] of Object.entries(mainWidget)) await waitMetric(widget,expected.rows[source].population);
      for (const [source,widget] of Object.entries(mainWidget)) {
        const route = 'lw-' + source.slice(-3);
        await viewer.locator('#board nav a[href="#' + route + '"]').click();
        await viewer.locator('#board nav a[href="#' + route + '"][aria-current="page"]').waitFor();
        await waitMetric(widget,expected.rows[source].population);
        if (source !== 'LW_005' || !checkFilter) continue;
        await viewer.getByText('Fachfilter öffnen',{exact:true}).click();
        await viewer.locator('summary').filter({hasText:/^Sparte ·/}).click();
        await viewer.getByLabel('Gas',{exact:true}).check();
        await waitMetric(widget,expected.rows[source].gas);
      }
    };
    await checkGeneration(1,true);
    await viewer.locator('#board nav a[href="#lw-003"]').click();
    await viewer.getByText('Für diesen Bereich fehlt noch eine freigegebene Quelle.', {exact:true}).waitFor();
    await prepare(admin,root,[['LW_003_VERSORGERWECHSEL_BASE_2026-12-07.csv','Kein gültiger Header\r\n']]);
    await waitVersion(2);
    assert.match(await admin.locator('#week-notes').textContent(), /LW_003.*Kopfzeile/);
    await checkGeneration(2,false);
    await admin.locator('.nav-links a[href="#sicherung"]').click();
    await choose(admin,'SYN-052-MIXED-BACKUP');
    await click(admin,'system-backup','Sicherungsteile geprüft');
    await click(admin,'restore-source','Sicherung gewählt');
    await choose(admin,'SYN-052-MIXED-DATA');
    await click(admin,'restore-data','Leerer Datenordner gewählt');
    await choose(admin,'SYN-052-MIXED-RESULTS');
    await click(admin,'restore-results','Leerer Ergebnisordner gewählt');
    admin.once('dialog',dialog=>dialog.accept());
    await click(admin,'system-restore','Teile wiederhergestellt');
    const restored = await context.newPage();
    await restored.goto(env.url('04_RELEASE/Dashboard.html#lw-007'));
    await choose(restored,'SYN-052-MIXED-RESULTS');
    await click(restored,'folder','Freigaben geprüft');
    await restored.waitForFunction(value => document.querySelector('[data-binding="LW7-K01"] tbody td:nth-child(2)')?.textContent === value,
      localized(expected.rows.LW_007.population), {timeout:110_000});
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
    console.log(JSON.stringify({inputBytes, initialReleaseMs:first, totalMs:Math.round(performance.now()-started), expected:expected.rows}));
  } finally { await env.close(); await fs.rm(input,{recursive:true,force:true}); }
});

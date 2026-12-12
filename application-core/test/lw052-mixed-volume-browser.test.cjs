'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { generateMixed } = require('../scripts/fixtures-lw052-mixed.cjs');
const { csv, fixtures, name, row } = require('../scripts/fixtures-lw051.cjs');
const { files: ka } = require('../scripts/fixtures-profile.cjs');
const { environment, prepare, choose, click, panel, seedFromFiles } = require('./browser-harness.cjs');

const mainWidget = { LW_002: 'LW2-K01', LW_005: 'LW5-K01', LW_006: 'LW6-K01', LW_007: 'LW7-K01' };
const rows = Number(process.env.EWD_LW052_MIXED_ROWS ?? 66_000);
const localized = value => new Intl.NumberFormat('de-DE').format(value);
const resumeRestore = process.env.EWD_LW052_RESUME_RESTORE === '1';

test('Vier große LW-Quellen mit Antwortverläufen bleiben ohne und bei ungültigem LW_003 sichtbar', { timeout:process.env.EWD_LW053_GATE==='1'?7200_000:1200_000, skip:resumeRestore }, async () => {
  const input = await fs.mkdtemp(join(tmpdir(), 'ewd052-mixed-input-'));
  const env = await environment();
  try {
    const expected = await generateMixed(input, rows, {heterogeneousLabels:true});
    const sourceBytes={};
    for(const filename of expected.files.filter(name=>name.includes('_BASE_'))){
      const kind=filename.slice(0,6);sourceBytes[kind]=(await fs.stat(join(input,filename))).size;
    }
    console.log(JSON.stringify({checkpoint:'Synthetische BASE-Dateien',rows,sourceBytes}));
    if(process.env.EWD_LW053_GATE==='1'){
      assert.ok(sourceBytes.LW_005>=150_000_000,'T03: LW005 BASE kleiner als 150 MB');
      assert.ok(sourceBytes.LW_006>=60_000_000,'T04: LW006 BASE kleiner als 60 MB');
    }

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
        return status.includes('Version ' + generation + ' automatisch veröffentlicht.');
      }, generation, { timeout: process.env.EWD_LW053_GATE==='1'?3600_000:600_000 }).catch(async error => {
        console.error(await admin.locator('#status').textContent(), await admin.locator('#week-notes').textContent());
        throw error;
      });
    };
    await waitVersion(1);
    const first = Math.round(performance.now()-started);
    console.log(JSON.stringify({checkpoint:'Vier LW-Quellen erstmals gemeinsam veröffentlicht',initialReleaseMs:first,inputBytes}));
    const output = await admin.evaluate(async root => {
      const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
      const results = await base.getDirectoryHandle('04_RELEASE');
      for await (const [name,handle] of results.entries()) {
        if (!/^ka-view-[a-f0-9]{32}\.json$/.test(name)) continue;
        const release=JSON.parse(await (await handle.getFile()).text());
        const measured={};
        for (const {source,slices} of release.slicedLw ?? []) {
          const stats={rawBytes:0,storedBytes:0,cohorts:0};
          for (const {hash,encoding} of slices) {
            const file=await (await results.getFileHandle('ka-lw-slice-' + hash + '.json')).getFile();
            const text=await file.text();
            const raw=encoding ? await new Response(new Blob([Uint8Array.from(atob(text),character=>character.charCodeAt(0))])
              .stream().pipeThrough(new DecompressionStream('gzip'))).text() : text;
            stats.storedBytes+=file.size;
            stats.rawBytes+=new TextEncoder().encode(raw).byteLength;
            stats.cohorts+=JSON.parse(raw).cohorts.length;
          }
          measured[source]=stats;
        }
        return measured;
      }
    },root);
    if (rows >= 66_000) {
      assert.deepEqual(Object.keys(output).sort(),Object.keys(mainWidget));
      assert.ok(Object.values(output).every(source=>source.cohorts === 0));
      assert.ok(Object.values(output).reduce((total,source)=>total+source.rawBytes,0) < 256*1024);
    }
    console.log(JSON.stringify({checkpoint:'Datenschutzbegrenzte öffentliche Projektionen geprüft',output}));
    const viewer = await context.newPage();
    const waitMetric = async (widget, value) => viewer.waitForFunction(({widget,value})=>
      document.querySelector(`[data-binding="${widget}"] .lw-kpi-value`)?.textContent === value,
      {widget,value:localized(value)}, {timeout:110_000});
    const checkGeneration = async (generation, checkFilter) => {
      const count = source=>expected.rows[source].population + (generation === 2 && source === 'LW_006' ? 1 : 0);
      await viewer.goto(env.url('04_RELEASE/Dashboard.html#wechsel'));
      await choose(viewer,root);
      await click(viewer,'dashboard-root-read','Freigaben geprüft');
      assert.match(await viewer.locator('#active').textContent(), new RegExp('Version ' + generation + '\\b'));
      for (const [source,widget] of Object.entries(mainWidget)) await waitMetric(widget,count(source));
      for (const [source,widget] of Object.entries(mainWidget)) {
        const route = 'lw-' + source.slice(-3);
        await viewer.locator('#board nav a[href="#' + route + '"]').click();
        await viewer.locator('#board nav a[href="#' + route + '"][aria-current="page"]').waitFor();
        await waitMetric(widget,count(source));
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
    const newOrder = { ...row('LW_006',0), CRMAUFTRAGSID:'SYN-ZUSATZ-AUFTRAG',
      DATUM:'29.11.2026', TAG:'29', MONAT:'11', JAHR:'2026', ANGELEGTAM:'29.11.2026 10:00:00' };
    await prepare(admin,root,[['LW_003_VERSORGERWECHSEL_BASE_2026-12-07.csv','Kein gültiger Header\r\n'],
      [name('LW_006','2026-11-30'),csv('LW_006',[newOrder])]]);
    await waitVersion(2);
    assert.match(await admin.locator('#week-notes').textContent(), /LW_003.*Kopfzeile/);
    await checkGeneration(2,false);
    await admin.locator('.nav-links a[href="#sicherung"]').click();
    await choose(admin,'SYN-052-MIXED-BACKUP');
    await admin.locator('#system-backup').click();
    await admin.getByText(/Sicherungsteile geprüft/).waitFor({timeout:360_000});
    await click(admin,'restore-source','Sicherung gewählt');
    await choose(admin,'SYN-052-MIXED-DATA');
    await click(admin,'restore-data','Leerer Datenordner gewählt');
    await choose(admin,'SYN-052-MIXED-RESULTS');
    await click(admin,'restore-results','Leerer Ergebnisordner gewählt');
    admin.once('dialog',dialog=>dialog.accept());
    await admin.locator('#system-restore').click();
    await admin.getByText(/Teile wiederhergestellt/).waitFor({timeout:420_000});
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

test('Unterbrochene Wiederherstellung aus geprüfter Vier-Quellen-Sicherung in neue Ordner wiederholen',
  {timeout:900_000,skip:!resumeRestore}, async () => {
    assert.ok(process.env.EWD_P31_RECOVERY_PROFILE);
    const env = await environment();
    try {
      const context=await env.launch('de-DE'), admin=context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      await choose(admin,'SYN-052-MIXED');
      await click(admin,'dashboard-root','Stammordner verbunden');
      await admin.locator('.nav-links a[href="#sicherung"]').click();
      await choose(admin,'SYN-052-MIXED-BACKUP');
      await click(admin,'restore-source','Sicherung gewählt');
      await choose(admin,'SYN-052-MIXED-DATA-RESTART');
      await click(admin,'restore-data','Leerer Datenordner gewählt');
      await choose(admin,'SYN-052-MIXED-RESULTS-RESTART');
      await click(admin,'restore-results','Leerer Ergebnisordner gewählt');
      admin.once('dialog',dialog=>dialog.accept());
      await admin.locator('#system-restore').click();
      await admin.getByText(/Teile wiederhergestellt/).waitFor({timeout:420_000});
      const viewer=await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html#wechsel'));
      await choose(viewer,'SYN-052-MIXED-RESULTS-RESTART');
      await viewer.getByText('Versionen und Paketdatei',{exact:true}).click();
      await click(viewer,'folder','Freigaben geprüft');
      assert.match(await viewer.locator('#active').innerText(),/Version 2\b/);
      for (const [source,widget] of Object.entries(mainWidget)) {
        const value=localized(source==='LW_006'?66_001:66_000);
        await viewer.waitForFunction(({widget,value})=>document.querySelector(`[data-binding="${widget}"] .lw-kpi-value`)?.textContent===value,
          {widget,value},{timeout:120_000});
      }
      assert.deepEqual(env.errors,[]);
      assert.deepEqual(env.external,[]);
    } finally { await env.close(); }
  });

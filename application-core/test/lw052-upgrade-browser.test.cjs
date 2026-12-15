'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment, prepare, choose, click, panel, saved } = require('./browser-harness.cjs');
const { files: ka } = require('../scripts/fixtures-profile.cjs');
const { fixtures } = require('../scripts/fixtures-lw051.cjs');

const installed051 = process.env.EWD_P4_PREVIOUS;
const migration=process.env.EWD_TEST_PROGRAM==='0.5.3'?'0.5.2 → 0.5.3':'0.5.1 → 0.5.2';
test(migration+' mit gespeichertem Bestand ohne Marker: Wiederanlauf, Sicherung und getrennte Wiederherstellung',
  { timeout: 240_000, skip: !installed051 }, async () => {
    const env = await environment();
    try {
      let context = await env.launch('de-DE'), admin = context.pages()[0];
      const root = 'SYN-052-UPGRADE';
      await admin.goto(env.url('previous/01_ADMIN/Admin.html'));
      await prepare(admin, root, ka);
      await choose(admin, root);
      await click(admin, 'dashboard-root', 'Stammordner verbunden');
      await panel(admin, 'wochenlauf');
      await admin.locator('#archive-exclusive').check();
      await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');
      await prepare(admin, root, Object.entries(fixtures()));
      await admin.evaluate(() => {
        const original = FileSystemFileHandle.prototype.createWritable;
        FileSystemFileHandle.prototype.createWritable = function(options) {
          if (this.name.startsWith('ka-view-0000002-') && this.name.endsWith('.ok.json')) {
            throw new DOMException('Synthetische Unterbrechung nach Create', 'NotAllowedError');
          }
          return original.call(this, options);
        };
      });
      await click(admin, 'week-run', 'Dateizugriff wurde unterbrochen oder verweigert');
      const old = await saved(admin, root);
      assert.ok(old.results.some(([name, text]) => name.startsWith('ka-view-0000002-') && name.endsWith('.ok.json') && text === ''));
      const originals = await admin.evaluate(async root => {
        const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
        const files = [];
        for await (const name of (await base.getDirectoryHandle('02_IMPORT')).keys()) files.push(name);
        return files;
      }, root);
      assert.deepEqual(originals, []);

      context = await env.restart('de-DE');
      admin = context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      await choose(admin, root);
      await click(admin, 'dashboard-root', 'Stammordner verbunden');
      await panel(admin, 'wochenlauf');
      await click(admin, 'week-resume', 'Version 3 automatisch veröffentlicht');
      await click(admin, 'week-resume', 'Die aktuelle Freigabe ist bereits vorhanden.');
      const current = await saved(admin, root);
      for (const [name,text] of old.data.filter(([name]) => /^ka-(?:part|index|freeze)-/.test(name))) {
        assert.equal(current.data.find(([key]) => key === name)?.[1], text, name);
      }
      for (const [name,text] of old.results) assert.equal(current.results.find(([key]) => key === name)?.[1], text, name);

      await admin.locator('.nav-links a[href="#sicherung"]').click();
      await choose(admin, 'SYN-052-BACKUP');
      await click(admin, 'system-backup', 'Sicherungsteile geprüft');
      await click(admin, 'restore-source', 'Sicherung gewählt');
      await choose(admin, 'SYN-052-RESTORED-DATA');
      await click(admin, 'restore-data', 'Leerer Datenordner gewählt');
      await choose(admin, 'SYN-052-RESTORED-RESULTS');
      await click(admin, 'restore-results', 'Leerer Ergebnisordner gewählt');
      admin.once('dialog', dialog => dialog.accept());
      await click(admin, 'system-restore', 'Teile wiederhergestellt');
      const reader = await context.newPage();
      await reader.goto(env.url('04_RELEASE/Dashboard.html#lw-003'));
      await choose(reader, 'SYN-052-RESTORED-RESULTS');
      await click(reader, 'folder', 'Freigaben geprüft');
      await reader.locator('#board [data-widget][data-source="LW_003"]').first().waitFor({ state: 'visible' });
      assert.match(await reader.locator('#active').textContent(), /Version 3/);
      assert.deepEqual(env.errors, []);
      assert.deepEqual(env.external, []);
    } finally { await env.close(); }
  });

for (const scenario of [
  { boundary:'beim Speichern eines Importabschnitts', file:'^ka-part-', stage:'Import und Speicherung', generation:2, inputRemains:true },
  { boundary:'beim Commit des privaten Importregisters', file:'^ka-index-\\d{7}-[a-f0-9]{32}\\.json$', registerCommit:true, stage:'Import und Speicherung', generation:2, inputRemains:true },
  { boundary:'beim Speichern des Archivbelegs', file:'^ka-archive-.*-prepared\\.json$', stage:'Archivprüfung', generation:2, inputRemains:true },
  { boundary:'bei der Worker-Berechnung', stage:'Historie und Kennzahlen', generation:2, inputRemains:false },
  { boundary:'beim Anlegen des Phasenbelegs vor dem Freigabeentwurf', file:'^ka-week-checkpoint-.*-4\\.json$', stage:'Historie und Kennzahlen', generation:2, inputRemains:false },
  { boundary:'vor dem Markerschreiben', file:'^ka-view-0000002-.*\\.ok\\.json$', stage:'Schreiben und Prüfen des Freigabemarkers', generation:3, inputRemains:false },
]) test('Browserneustart zeigt den privaten Phasenbeleg ' + scenario.boundary, {timeout:180_000}, async () => {
  const env = await environment();
  try {
    let context = await env.launch('de-DE'), admin = context.pages()[0];
    const root = 'SYN-052-CHECKPOINT';
    const connect = async () => {
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      await choose(admin,root);
      await click(admin,'dashboard-root','Stammordner verbunden');
      await panel(admin,'wochenlauf');
    };
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin,root,ka);
    await connect();
    await admin.locator('#archive-exclusive').check();
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    const prior = await saved(admin,root);
    const [input] = Object.entries(fixtures()).filter(([name])=>name.startsWith('LW_003'));
    await prepare(admin,root,[input]);
    await admin.evaluate(file => {
      if (!file) {
        const post = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function(task, ...args) {
          if (task.finish === true) {
            window.interruptedRelease = true;
            return;
          }
          return post.call(this,task,...args);
        };
        return;
      }
      const target = new RegExp(file);
      const create = FileSystemFileHandle.prototype.createWritable;
      FileSystemFileHandle.prototype.createWritable = function(options) {
        if (target.test(this.name)) {
          window.interruptedRelease = true;
          return new Promise(() => {});
        }
        return create.call(this,options);
      };
    },scenario.file);
    await admin.locator('#week-run').click();
    await admin.waitForFunction(()=>window.interruptedRelease === true);
    const originals = await admin.evaluate(async root => {
      const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
      const inbox = await base.getDirectoryHandle('02_IMPORT');
      return Array.fromAsync(inbox.values(),async file=>[file.name,await (await file.getFile()).text()]);
    },root);
    assert.deepEqual(originals,scenario.inputRemains ? [input] : []);
    context = await env.restart('de-DE');
    admin = context.pages()[0];
    await connect();
    const checkpoint = await admin.locator('#week-interrupted').innerText();
    assert.match(checkpoint,/Unterbrochener Lauf/);
    assert.ok(checkpoint.includes(scenario.stage),checkpoint);
    if (scenario.inputRemains) await admin.locator('#archive-exclusive').check();
    await click(admin,scenario.inputRemains?'week-run':'week-resume',`Version ${scenario.generation} automatisch veröffentlicht`);
    assert.equal(await admin.locator('#week-interrupted').innerText(),'');
    await click(admin,'week-resume','Die aktuelle Freigabe ist bereits vorhanden.');
    const after = await saved(admin,root);
    for (const [name,text] of prior.results) assert.equal(after.results.find(([item])=>item===name)?.[1],text);
    assert.equal(after.results.filter(([name,text])=>name.endsWith('.ok.json')&&text).length,2);
    if (scenario.registerCommit) {
      const previousFiles = new Set(prior.data.map(([name])=>name));
      const history = after.data.filter(([name])=>name.startsWith('ka-index-')&&!previousFiles.has(name));
      assert.equal(history.length,2);
      assert.equal(history[0][1],history[1][1]);
      assert.match(history[0][1],/LW_003/);
    }
    if (scenario.stage === 'Archivprüfung') {
      const archive = after.data.filter(([name])=>name.startsWith('ka-archive-'));
      assert.ok(archive.some(([name,text])=>name.endsWith('-prepared.json')&&text===''));
      assert.ok(archive.some(([name,text])=>name.endsWith('-removed.json')&&text.includes(input[0])));
      await admin.locator('.nav-links a[href="#sicherung"]').click();
      await choose(admin,'SYN-052-RECOVERED-ARCHIVE-BACKUP');
      await click(admin,'system-backup','Sicherungsteile geprüft');
    }
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
  } finally { await env.close(); }
});

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { generate, companionSources } = require('../scripts/fixtures-lw052-volume.cjs');
const { environment, prepare, choose, click, panel, seedFromFiles } = require('./browser-harness.cjs');

const supplied = process.env.EWD_LW052_VOLUME;
const combined = process.env.EWD_LW052_COMBINED === '1';
const mixed = process.env.EWD_LW052_MIXED_DIR;
const backup = process.env.EWD_LW052_BACKUP === '1';
const quarantine = process.env.EWD_LW052_QUARANTINE === '1';
const rollback = process.env.EWD_LW052_ROLLBACK === '1';
const stale = process.env.EWD_LW052_STALE === '1';
const interruptSlice = process.env.EWD_LW052_INTERRUPT_SLICE === '1';
const auditCohorts = process.env.EWD_LW052_AUDIT_COHORTS === '1';
const multipart = process.env.EWD_LW052_PARTS_DIR;
const resume = process.env.EWD_LW052_RESUME;
const combinedGenerations = process.env.EWD_LW052_COMBINED_GENERATIONS === '1';
const t05 = process.env.EWD_LW053_T05 === '1';
const t06 = process.env.EWD_LW053_T06 === '1';
const largeRun = Boolean(supplied) || t05 || t06;
const rows = Number(process.env.EWD_LW052_ROWS ?? (largeRun ? 3_000_000 : 66_000));
const gas = Number(process.env.EWD_LW052_GAS ?? 1_000_062);
const name = 'LW_003_VERSORGERWECHSEL_BASE_2026-12-07.csv';

test('Dateibasierter BASE bis zum abschnittsweise gelesenen Browser-Widget', { timeout: largeRun ? 7_200_000 : 360_000, skip:combinedGenerations }, async () => {
  const temp = await fs.mkdtemp(join(tmpdir(), 'ewd052-browser-fixture-'));
  const env = await environment();
  let tick;
  let peakRss = 0, peakRenderer = 0;
  try {
    const file = supplied ?? join(temp, name);
    const expected = supplied ? { rows, population: { Gas: gas } } : await generate(file, rows, 385052, { matchedReference: combined, largeRows:t05 });
    if (t05) {
      assert.equal(multipart, undefined, 'T05 benötigt eine einzelne, ungeteilte BASE-Datei.');
      assert.ok(rows >= 3_000_000, 'T05 benötigt mindestens drei Millionen Datensätze.');
      assert.ok((await fs.stat(file)).size >= 2_500_000_000, 'T05 benötigt mindestens 2,5 GB in einer Datei.');
    }
    let context = await env.launch('de-DE'), admin = context.pages()[0];
    const root = 'SYN-052-LARGE';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    let companions = combined ? companionSources() : [];
    if(t06){
      const fixturePath=process.env.EWD_KA053_FIXTURE;
      assert.ok(fixturePath,'T06 benötigt den Generatorbeleg für KA001.');
      const fixture=JSON.parse(await fs.readFile(fixturePath,'utf8'));
      const stat=await fs.stat(fixture.path);
      assert.ok(stat.size>=150_000_000 && stat.size===fixture.bytes,'KA001 benötigt mindestens 150 MB und einen passenden Beleg.');
      const hash=createHash('sha256');
      for await(const chunk of createReadStream(fixture.path))hash.update(chunk);
      assert.equal(hash.digest('hex'),fixture.sha256,'KA001-Datei widerspricht dem Generatorbeleg.');
      assert.ok(Number.isSafeInteger(fixture.rows) && fixture.rows>0);
      companions=companions.filter(([filename])=>!/^KA_001_/i.test(filename));
      await seedFromFiles(admin,root,[fixture.path]);
      console.log(JSON.stringify({checkpoint:'T06 KA001 geprüft',bytes:stat.size,rows:fixture.rows,sha256:fixture.sha256}));
    }
    if (!resume) await prepare(admin, root, mixed ? companions.filter(([filename]) => !filename.startsWith('LW_')) : companions);
    let companionBytes=0;
    if (mixed && !resume) {
      const otherFiles = (await fs.readdir(mixed)).filter(filename => /^LW_(002|005|006|007)_.*\.csv$/i.test(filename));
      assert.ok(otherFiles.length >= 4);
      companionBytes=await seedFromFiles(admin, root, otherFiles.map(filename=>join(mixed,filename)));
    }
    let bytes;
    const partFiles = multipart ? [1,2,3].map(part=>join(multipart,name.replace('.csv','_PART0' + part + '_OF03.csv'))) : [];
    if (resume) {
      assert.ok(['stored','inbox','released'].includes(resume));
      assert.ok(supplied && process.env.EWD_P31_RECOVERY_PROFILE);
      bytes = 0;
      for (const original of partFiles.length ? partFiles : [file]) bytes += (await fs.stat(original)).size;
      const state = await admin.evaluate(async root => {
        const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
        const collect = async (name, pattern) => [...await Array.fromAsync((await base.getDirectoryHandle(name)).keys())].filter(key=>pattern.test(key)).length;
        const inbox = await base.getDirectoryHandle('02_IMPORT');
        let incoming = 0, inboxBytes = 0;
        for await (const [name, handle] of inbox.entries()) if (handle.kind === 'file' && /\.csv$/i.test(name)) {
          incoming++;
          inboxBytes += (await handle.getFile()).size;
        }
        return {ledgers:await collect('03_DATA',/^ka-index-/), incoming, inboxBytes, markers:await collect('04_RELEASE',/\.ok\.json$/)};
      },root);
      assert.equal(state.markers,resume === 'released' ? 1 : 0);
      assert.ok(resume === 'inbox' ? state.incoming > 0 : state.ledgers > 0);
      console.log(JSON.stringify({checkpoint:'Synthetischen Browserbestand nach Prozessende wieder geöffnet',mode:resume,...state}));
    } else if (multipart) {
      assert.ok(!combined && !mixed);
      bytes = await seedFromFiles(admin, root, [partFiles[2],partFiles[0]]);
      await choose(admin, root);
      await click(admin,'dashboard-root','Stammordner verbunden');
      await panel(admin,'wochenlauf');
      await admin.locator('#week-run').click();
      await admin.getByText('Vollständige Gruppe erforderlich.',{exact:false}).first().waitFor({timeout:1_500_000});
      const markers = await admin.evaluate(async root => {
        const base=await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
        const results=await base.getDirectoryHandle('04_RELEASE');
        return (await Array.fromAsync(results.keys())).filter(name=>name.endsWith('.ok.json'));
      },root);
      assert.deepEqual(markers,[]);
      context=await env.restart('de-DE');
      admin=context.pages()[0];
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      bytes += await seedFromFiles(admin,root,[partFiles[1]]);
      console.log(JSON.stringify({checkpoint:'Unvollständige BASE-Gruppe bis zum Browserverlassen ohne Marker',inputBytes:bytes}));
    } else bytes = await seedFromFiles(admin, root, [file]);
    if (rows >= 3_000_000) assert.ok(bytes >= 1024 ** 3);
    if(t06){
      assert.ok(combined && mixed && supplied && !resume && !multipart,'T06 benötigt einen vollständigen, kombinierten Erstimport.');
      assert.ok(bytes+companionBytes>=3_000_000_000,'T06 benötigt mindestens 3 GB im Eingang.');
      console.log(JSON.stringify({checkpoint:'T06 kombinierter Browser-Eingang',baseBytes:bytes,companionBytes,totalBytes:bytes+companionBytes}));
    }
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
      if (largeRun) admin.locator('#week-progress-label').textContent({timeout:1500})
        .then(phase => console.log(JSON.stringify({ elapsedMs: Math.round(performance.now()-start), phase, peakRenderer, peakRss }))).catch(()=>{});
    }, largeRun ? 15_000 : 2_000);
    let releasedMs = null;
    if (resume !== 'released') {
      let interruptedBlock;
      if (interruptSlice) {
        assert.ok(!resume && !multipart && !mixed);
        await admin.locator('#archive-exclusive').check();
        await admin.evaluate(() => {
          const create = FileSystemFileHandle.prototype.createWritable;
          FileSystemFileHandle.prototype.createWritable = function(options) {
            if (this.name.startsWith('ka-lw-slice-')) {
              window.interruptedBlock = this.name;
              return new Promise(() => {});
            }
            return create.call(this,options);
          };
        });
        await admin.locator('#week-run').click();
        await admin.waitForFunction(()=>window.interruptedBlock);
        interruptedBlock = await admin.evaluate(()=>window.interruptedBlock);
        const before = await admin.evaluate(async ({root,interruptedBlock}) => {
          const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
          const inbox = await base.getDirectoryHandle('02_IMPORT');
          const data = await base.getDirectoryHandle('03_DATA');
          const results = await base.getDirectoryHandle('04_RELEASE');
          const part = await (await data.getFileHandle(interruptedBlock)).getFile();
          return {bytes:part.size,incoming:await Array.fromAsync(inbox.keys()),markers:(await Array.fromAsync(results.keys())).filter(name=>name.endsWith('.ok.json'))};
        }, {root,interruptedBlock});
        assert.deepEqual(before,{bytes:0,incoming:[],markers:[]});
        context = await env.restart('de-DE');
        admin = context.pages()[0];
        await admin.goto(env.url('01_ADMIN/Admin.html'));
        await choose(admin,root);
        await click(admin,'dashboard-root','Stammordner verbunden');
        await panel(admin,'wochenlauf');
        assert.match(await admin.locator('#week-interrupted').innerText(),/Historie und Kennzahlen/);
      }
      await admin.locator(resume === 'stored' || interruptSlice ? '#week-resume' : '#week-run').click();
      try {
        await admin.waitForFunction(() => /Version 1 automatisch veröffentlicht|Import angehalten/.test(document.querySelector('#status').textContent),
          undefined, { timeout: largeRun ? 3_900_000 : 240_000 });
      } catch (error) {
        console.error(await admin.locator('#status').textContent());
        console.error(await admin.locator('#week-progress-label').textContent());
        console.error(await admin.locator('#week-notes').textContent());
        throw error;
      }
      assert.match(await admin.locator('#status').textContent(), /Version 1 automatisch veröffentlicht/);
      if (interruptedBlock) {
        const bytes = await admin.evaluate(async ({root,interruptedBlock}) => {
          const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
          const data = await base.getDirectoryHandle('03_DATA');
          return (await (await data.getFileHandle(interruptedBlock)).getFile()).size;
        }, {root,interruptedBlock});
        assert.ok(bytes > 0);
        await click(admin,'week-resume','Die aktuelle Freigabe ist bereits vorhanden.');
      }
      releasedMs = Math.round(performance.now() - start);
    }
    const index = await admin.evaluate(async root => {
      const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
      const results = await base.getDirectoryHandle('04_RELEASE');
      const markerName = (await Array.fromAsync(results.keys())).find(name=>/^ka-view-0000001-[a-f0-9]{32}\.ok\.json$/.test(name));
      if (!markerName) throw new Error('Der bestätigte Marker der ersten Freigabe fehlt.');
      const marker = JSON.parse(await (await (await results.getFileHandle(markerName)).getFile()).text());
      const file = await (await results.getFileHandle('ka-view-' + marker.id + '.json')).getFile();
      const release = JSON.parse(await file.text());
      const indexes = release.slicedLw ?? [];
      return { generation: release.generation, manifestBytes: file.size, indexes,
        index: indexes.find(index => index.source === 'LW_003'), sources: Object.keys(release.weekly.sources) };
    }, root);
    assert.equal(index.generation, 1);
    console.log(JSON.stringify({checkpoint:'Marker geprüft',releaseMs:releasedMs,manifestBytes:index.manifestBytes,sources:index.sources}));
    if (combined) assert.ok(['REF_001','LW_002','LW_003','LW_005','LW_006','LW_007','KA_001','KA_003','KA_005','KA_006'].every(source=>index.sources.includes(source)));
    assert.equal(index.index.metadata.rows, expected.rows);
    assert.equal(index.index.projection,'lw-fixed-kpi-1');assert.equal(index.index.slices.length,1);
    assert.ok(index.index.slices.every(block => block.bytes <= 8 * 1024 ** 2));
    const stored = await admin.evaluate(async ({root, indexes, auditCohorts}) => {
      const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
      const results = await base.getDirectoryHandle('04_RELEASE');
      const data = await base.getDirectoryHandle('03_DATA');
      let rawSliceBytes = 0, privateBytes = 0, storedSliceBytes = 0;
      let totalCohorts = 0, singletonCohorts = 0;
      const countCohorts = raw => {
        const {cohorts} = JSON.parse(raw);
        totalCohorts += cohorts.length;
        singletonCohorts += cohorts.filter(cohort=>cohort.count===1).length;
      };
      const seen = new Set();
      const fixtureIds = /SYN-WECHSEL-\d{12}|SYN-LW_(?:002|005|006|007)-\d{10}/;
      for (const {slices} of indexes) for (const {hash, encoding} of slices) {
        if (seen.has(hash)) continue;
        seen.add(hash);
        const file = await (await results.getFileHandle(`ka-lw-slice-${hash}.json`)).getFile();
        storedSliceBytes += file.size;
        if (!encoding) {
          const text = await file.text();
          if (fixtureIds.test(text)) throw new Error('Ein öffentlicher Testblock enthält einen synthetischen Hauptschlüssel.');
          if (auditCohorts) countCohorts(text);
          rawSliceBytes += file.size;
          continue;
        }
        const compressed = Uint8Array.from(atob(await file.text()), char => char.charCodeAt(0));
        const reader = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
        const decoder = new TextDecoder();
        let boundary = '';
        const decoded = [];
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          rawSliceBytes += part.value.byteLength;
          const current = decoder.decode(part.value,{stream:true});
          if (auditCohorts) decoded.push(current);
          const text = boundary + current;
          if (fixtureIds.test(text)) throw new Error('Ein öffentlicher Testblock enthält einen synthetischen Hauptschlüssel.');
          boundary = text.slice(-32);
        }
        if (auditCohorts) countCohorts(decoded.join('') + decoder.decode());
      }
      for await (const item of data.values()) if (item.kind === 'file') privateBytes += (await item.getFile()).size;
      return {rawSliceBytes, storedSliceBytes, privateBytes, uniqueSlices:seen.size,
        ...(auditCohorts ? {totalCohorts,singletonCohorts} : {})};
    }, {root, indexes:index.indexes, auditCohorts});
    console.log(JSON.stringify({checkpoint:'Blockgrößen geprüft', ...stored}));
    if (mixed && rows >= 3_000_000) {
      assert.equal(index.indexes.length,5);
      assert.ok(stored.rawSliceBytes < 256 * 1024); // Fine private results no longer cross the release boundary.
      assert.ok(stored.privateBytes > 192 * 1024 ** 2);
    }

    const viewer = await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#lw-003'));
    await choose(viewer, root);
    await click(viewer, 'dashboard-root-read', 'Freigaben geprüft');
    const metric = viewer.locator('[data-binding="LW3-K01"] tbody td').nth(1);
    const localized = n => new Intl.NumberFormat('de-DE').format(n);
    await viewer.waitForFunction(expected => document.querySelectorAll('[data-binding="LW3-K01"] tbody td')[1]?.textContent === expected,
      localized(expected.rows), { timeout: largeRun ? 950_000 : 90_000 });
    const viewerMs = Math.round(performance.now() - start - (releasedMs ?? 0));
    console.log(JSON.stringify({checkpoint:'Gesamtmenge im Viewer sichtbar',viewerMs,rows:expected.rows}));
    assert.equal(await viewer.locator('#board [data-widget]').count(), 14);
    await viewer.getByText('Fachfilter öffnen', { exact: true }).click();
    await viewer.locator('summary').filter({ hasText: /^Sparte ·/ }).click();
    await viewer.getByLabel('Gas', { exact: true }).check();
    await viewer.waitForFunction(expected => document.querySelectorAll('[data-binding="LW3-K01"] tbody td')[1]?.textContent === expected,
      localized(expected.population.Gas), { timeout: largeRun ? 950_000 : 90_000 });
    assert.equal(await metric.textContent(), localized(expected.population.Gas));
    console.log(JSON.stringify({checkpoint:'Gasfilter im Viewer geprüft',gas:expected.population.Gas}));
    if (stale) {
      assert.ok(!rollback && !quarantine && !backup && !multipart);
      const { csv, name, row } = require('../scripts/fixtures-lw051.cjs');
      await prepare(admin,root,[
        [name('LW_003','2026-12-14'),csv('LW_003',[{...row('LW_003',0),TAG:'10.12.2026',GPKUWECHSELID:'SYN-SPAETER'}])],
        [name('LW_002','2026-12-14',true),csv('LW_002',[{...row('LW_002',0),TAG:'10.12.2026',GPKUWECHSELID:'SYN-UNABHAENGIG'}])],
      ]);
      await admin.evaluate(() => {
        const get = FileSystemDirectoryHandle.prototype.getFileHandle;
        FileSystemDirectoryHandle.prototype.getFileHandle = function(name,options) {
          if (window.denyResultWrite && this.name === '04_RELEASE' && options?.create && name.startsWith('ka-lw-slice-')) {
            throw new DOMException('Synthetische Schreibsperre des Ergebnisblocks','NotAllowedError');
          }
          return get.call(this,name,options);
        };
        window.denyResultWrite = true;
      });
      await admin.locator('#week-run').click();
      await admin.getByText('Version 2 automatisch veröffentlicht.', {exact:false}).first().waitFor({timeout:180_000});
      assert.match(await admin.locator('#week-notes').innerText(),/LW_003.*Letzter geprüfter Quellstand/);
      await viewer.goto(env.url('04_RELEASE/Dashboard.html#lw-003'));
      await choose(viewer,root);
      await click(viewer,'dashboard-root-read','Freigaben geprüft');
      assert.match(await viewer.locator('#active').innerText(),/Version 2\b/);
      await viewer.getByText(/LW_003 · Letzter geprüfter Quellstand/).waitFor();
      await viewer.waitForFunction(value=>document.querySelector('[data-binding="LW3-K01"] .lw-kpi-value')?.textContent===value,
        localized(expected.rows));
      await viewer.locator('#board nav a[href="#lw-002"]').click();
      const independent = viewer.locator('[data-widget="LW2-W01"] .lw-kpi-value');
      await independent.waitFor();
      assert.equal(await independent.innerText(),'1');
      await viewer.locator('#board nav a[href="#lw-003"]').click();
      await admin.evaluate(()=>{window.denyResultWrite = false;});
      await admin.locator('#week-resume').click();
      await admin.getByText('Version 3 automatisch veröffentlicht.', {exact:false}).first().waitFor({timeout:180_000});
      await choose(viewer,root);
      await click(viewer,'dashboard-root-read','Freigaben geprüft');
      assert.match(await viewer.locator('#active').innerText(),/Version 3\b/);
      await viewer.waitForFunction(value=>document.querySelector('[data-binding="LW3-K01"] .lw-kpi-value')?.textContent===value,
        localized(expected.rows + 1));
    }
    if (rollback) {
      assert.ok(!quarantine && !backup && !multipart);
      const { csv, name, row } = require('../scripts/fixtures-lw051.cjs');
      const extra = { ...row('LW_003',0), TAG:'10.12.2026', GPKUWECHSELID:'SYN-RUECKFALL-ZUSATZ' };
      await prepare(admin,root,[[name('LW_003','2026-12-14'),csv('LW_003',[extra])]]);
      await admin.locator('#week-run').click();
      await admin.getByText('Version 2 automatisch veröffentlicht.', {exact:false}).first().waitFor({timeout:180_000});
      await panel(admin,'release');
      await click(admin,'refresh','Versionsliste geprüft');
      const earlier=await admin.locator('#versions option').filter({hasText:/^Version 1\b/}).getAttribute('value');
      await admin.locator('#versions').selectOption(earlier);
      await admin.locator('#rollback-reason').fill('Synthetische Prüfung der älteren Ergebnisblöcke');
      await admin.locator('#rollback-confirm').check();
      await click(admin,'rollback','Rückfall als Version 3 veröffentlicht');
      await viewer.goto(env.url('04_RELEASE/Dashboard.html#lw-003'));
      await choose(viewer,root);
      await click(viewer,'dashboard-root-read','Freigaben geprüft');
      assert.match(await viewer.locator('#active').innerText(),/Version 3\b/);
      await viewer.waitForFunction(value=>document.querySelector('[data-binding="LW3-K01"] .lw-kpi-value')?.textContent===value,
        localized(expected.rows));
      await panel(admin,'wochenlauf');
      await click(admin,'week-resume','Nach einem Rückfall bleibt die automatische Veröffentlichung gesperrt.');
      assert.match(await admin.locator('#week-notes').innerText(),/Rückfall.*gesperrt/);
    }
    if (quarantine) {
      const damaged = `ka-lw-slice-${index.index.slices[0].hash}.json`;
      const edit = async (target, mutation) => target.evaluate(async ({root, damaged, mutation}) => {
        const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
        const dir = await base.getDirectoryHandle('04_RELEASE');
        const handle = await dir.getFileHandle(damaged);
        if (mutation) {
          const writer = await handle.createWritable();
          await writer.write('Synthetischer defekter Ergebnisabschnitt');
          await writer.close();
        }
        return (await handle.getFile()).text();
      }, {root, damaged, mutation});
      const damagedText = await edit(admin, true);
      await panel(admin,'release');
      await click(admin,'refresh','Versionsliste geprüft');
      await admin.getByText('Fehlerhaften Freigabemarker kennzeichnen', { exact:true }).click();
      assert.equal(await admin.locator('#rejected-version option').count(),1);
      await admin.locator('#quarantine-reason').fill('Synthetischer unterbrochener Blocktest');
      await admin.locator('#quarantine-confirm').check();
      await click(admin,'release-quarantine','Fehlerhafte Freigabe gekennzeichnet');
      await panel(admin,'wochenlauf');
      await click(admin,'week-resume','Version 2 automatisch veröffentlicht');
      assert.equal(await edit(admin, false),damagedText);
      await viewer.getByText('Versionen und Paketdatei',{exact:true}).click();
      await click(viewer,'refresh','Neue Freigabe verfügbar');
      const selected = await viewer.locator('#versions option').filter({ hasText:/^V2\b|^Version 2\b/ }).getAttribute('value');
      await viewer.locator('#versions').selectOption(selected);
      await click(viewer,'switch','Gewählte Version angezeigt');
      await viewer.waitForFunction(value => document.querySelectorAll('[data-binding="LW3-K01"] tbody td')[1]?.textContent===value,
        localized(expected.rows));
    }
    if (backup) {
      const suffix = resume === 'released' ? '-RESTART' : '';
      await admin.locator('.nav-links a[href="#sicherung"]').click();
      await choose(admin,'SYN-052-LARGE-BACKUP' + suffix);
      const backupStart = performance.now();
      await admin.locator('#system-backup').click();
      await admin.getByText(/Sicherungsteile geprüft/).waitFor({timeout:largeRun ? 900_000 : 360_000});
      console.log(JSON.stringify({checkpoint:'Sicherungsmanifest bestätigt',backupMs:Math.round(performance.now()-backupStart)}));
      await click(admin,'restore-source','Sicherung gewählt');
      await choose(admin,'SYN-052-LARGE-DATA' + suffix);
      await click(admin,'restore-data','Leerer Datenordner gewählt');
      await choose(admin,'SYN-052-LARGE-RESULTS' + suffix);
      await click(admin,'restore-results','Leerer Ergebnisordner gewählt');
      admin.once('dialog',dialog=>dialog.accept());
      const restoreStart = performance.now();
      await admin.locator('#system-restore').click();
      await admin.getByText(/Teile wiederhergestellt/).waitFor({timeout:largeRun ? 900_000 : 400_000});
      console.log(JSON.stringify({checkpoint:'Wiederherstellung bestätigt',restoreMs:Math.round(performance.now()-restoreStart)}));
      const restored = await context.newPage();
      await restored.goto(env.url('04_RELEASE/Dashboard.html#lw-003'));
      await choose(restored,'SYN-052-LARGE-RESULTS' + suffix);
      await click(restored,'folder','Freigaben geprüft');
      await restored.waitForFunction(value => document.querySelectorAll('[data-binding="LW3-K01"] tbody td')[1]?.textContent===value,
        localized(expected.rows), {timeout:950_000});
      console.log(JSON.stringify({checkpoint:'Wiederhergestellte Kennzahl sichtbar',rows:expected.rows}));
    }
    // Read the application's sealed phase metrics for reproducible future profiles.
    const phaseMetrics=await admin.evaluate(async root=>{const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root),data=await base.getDirectoryHandle('03_DATA'),runs=[];for await(const[name,handle]of data.entries())if(/^ka-performance-.*-end\.json$/.test(name)){const envelope=JSON.parse(await(await handle.getFile()).text()),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(envelope.payload))),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==envelope.sha256)throw Error('Phasenmessung verändert');runs.push({sha256:hash,metric:JSON.parse(envelope.payload)});}return runs;},root);
    console.log(JSON.stringify({checkpoint:'Persistierte Anwendungsphasen',phaseMetrics}));
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
    console.log(JSON.stringify({ rows, inputBytes: bytes, releaseMs: releasedMs, viewerMs, manifestBytes: index.manifestBytes,
      blocks: index.index.slices.length, maxBlockBytes: Math.max(...index.index.slices.map(block => block.bytes)),
      all: expected.rows, gas: expected.population.Gas, peakRss, peakRenderer, ...stored }));
  } finally { clearInterval(tick); await env.close(); await fs.rm(temp, { recursive: true, force: true }); }
});

test('Kombinierter Großbestand erhält alte und neue Freigabe mit exakten Fachmengen',
  {timeout:1_800_000,skip:!combinedGenerations}, async () => {
    assert.ok(process.env.EWD_P31_RECOVERY_PROFILE);
    const env = await environment();
    try {
      const { csv, name, row } = require('../scripts/fixtures-lw051.cjs');
      const context = await env.launch('de-DE'), admin = context.pages()[0], root = 'SYN-052-LARGE';
      await admin.goto(env.url('01_ADMIN/Admin.html'));
      await choose(admin,root);
      await click(admin,'dashboard-root','Stammordner verbunden');
      const readRelease = generation => admin.evaluate(async ({root,generation}) => {
        const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
        const results = await base.getDirectoryHandle('04_RELEASE');
        const prefix = 'ka-view-' + String(generation).padStart(7,'0') + '-';
        const names = (await Array.fromAsync(results.keys())).filter(name=>name.startsWith(prefix)&&name.endsWith('.ok.json'));
        if (names.length !== 1) throw new Error('Der eindeutige Testmarker fehlt.');
        const marker = await (await (await results.getFileHandle(names[0])).getFile()).text();
        const manifest = await (await (await results.getFileHandle('ka-view-' + JSON.parse(marker).id + '.json')).getFile()).text();
        return {marker,manifest};
      }, {root,generation});
      const old = await readRelease(1);
      const initial = JSON.parse(old.manifest);
      assert.equal(initial.slicedLw.find(source=>source.source==='LW_003').metadata.rows,3_000_000);
      const delta = { ...row('LW_006',0), CRMAUFTRAGSID:'SYN-ZUSATZ-GROSSBESTAND',
        DATUM:'29.11.2026', TAG:'29', MONAT:'11', JAHR:'2026', ANGELEGTAM:'29.11.2026 10:00:00' };
      await prepare(admin,root,[[name('LW_006','2026-12-14'),csv('LW_006',[delta])]]);
      await panel(admin,'wochenlauf');
      await admin.locator('#week-run').click();
      await admin.getByText('Version 2 automatisch veröffentlicht.',{exact:false}).first().waitFor({timeout:950_000});
      assert.deepEqual(await readRelease(1),old);
      const next = JSON.parse((await readRelease(2)).manifest);
      for (const prior of initial.slicedLw.filter(source=>source.source!=='LW_006')) {
        assert.deepEqual(next.slicedLw.find(source=>source.source===prior.source)?.slices,prior.slices,prior.source);
      }
      await admin.locator('#week-resume').click();
      await admin.getByText('Die aktuelle Freigabe ist bereits vorhanden.',{exact:false}).first().waitFor({timeout:950_000});

      const viewer = await context.newPage();
      await viewer.goto(env.url('04_RELEASE/Dashboard.html#lw-006'));
      await choose(viewer,root);
      await click(viewer,'dashboard-root-read','Freigaben geprüft');
      const count = expected => viewer.waitForFunction(value=>document.querySelector('[data-binding="LW6-K01"] .lw-kpi-value')?.textContent===value,
        new Intl.NumberFormat('de-DE').format(expected),{timeout:150_000});
      assert.match(await viewer.locator('#active').innerText(),/Version 2\b/);
      await count(66_001);
      await viewer.getByText('Versionen und Paketdatei',{exact:true}).click();
      const selected = await viewer.locator('#versions option').filter({hasText:/^V1\b|^Version 1\b/}).getAttribute('value');
      await viewer.locator('#versions').selectOption(selected);
      await click(viewer,'switch','Gewählte Version angezeigt');
      assert.match(await viewer.locator('#active').innerText(),/Version 1\b/);
      await count(66_000);
      assert.deepEqual(env.errors,[]);
      assert.deepEqual(env.external,[]);
      console.log(JSON.stringify({checkpoint:'Zwei kombinierte Generationen geprüft',visibleLW006:{prior:66000,current:66001},
        sources:next.slicedLw.map(({source,slices})=>({source,blocks:slices.length,maxBlockBytes:Math.max(...slices.map(block=>block.bytes))}))}));
    } finally { await env.close(); }
  });

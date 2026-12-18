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
const reportPrefix = process.env.EWD_REPORT_PREFIX ?? 'P47';
const snapshots = process.env.EWD_P31_SCREENSHOTS;
const fixtureRoot = join(__dirname, '../fixtures/ka');
const loopback = process.env.EWD_P31_MODE === 'loopback';

async function environment(previousBuild=previous) {
  const profile = await fs.mkdtemp(join(os.tmpdir(), 'ewd-031-browser-'));
  const programs = new Map([
    ['START_HIER.html', join(dist, 'START_HIER.html')], ['01_ADMIN/Admin.html', join(dist, '01_ADMIN/Admin.html')],
    ['04_RELEASE/Dashboard.html', join(dist, '04_RELEASE/Dashboard.html')],
    ['01_ADMIN/P2-Admin.html', join(dist, '01_ADMIN/P2-Admin.html')],
    ['04_RELEASE/P2-Dashboard.html', join(dist, '04_RELEASE/P2-Dashboard.html')],
    ['08_DOKUMENTATION/UPDATE.html', join(dist, '08_DOKUMENTATION/UPDATE.html')],
    ['08_DOKUMENTATION/047_ANWENDERPRUEFUNG.html', join(dist, '08_DOKUMENTATION/047_ANWENDERPRUEFUNG.html')],
    ['08_DOKUMENTATION/0410_BETRIEBSPRUEFUNG.html',join(dist,'08_DOKUMENTATION/0410_BETRIEBSPRUEFUNG.html')],
    ['08_DOKUMENTATION/049_ANWENDERPRUEFUNG.html', join(dist, '08_DOKUMENTATION/049_ANWENDERPRUEFUNG.html')],
    ['08_DOKUMENTATION/048_ANWENDERPRUEFUNG.html', join(dist, '08_DOKUMENTATION/048_ANWENDERPRUEFUNG.html')],
  ]);
  if (old) programs.set('old/01_ADMIN/Admin.html', join(old, '01_ADMIN/Admin.html'));
  if (previousBuild) programs.set('previous/01_ADMIN/Admin.html', join(previousBuild, '01_ADMIN/Admin.html'));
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
      }
      if(loopback || process.env.EWD_TEST_PICKER==='opfs'){
        // Simulate only directory selection. file:// stays offline and sandboxed.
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
  const target = page.locator('.nav-links a[href="#' + id + '"], nav:not(#admin-nav) a[href="#' + id + '"]');
  if(await target.count()) await target.first().click();
  else if(id==='wochenlauf') await page.locator('.nav-links a[href="#import"]').click();
  else if(id==='release'){await page.locator('.nav-links a[href="#data"]').click();await page.locator('#release').evaluate(node=>node.parentElement.open=true);}
  else throw Error('Navigation fehlt: '+id);
  await page.locator('#' + id + (id === 'release' ? ' :is(h1,h2)' : ' h1')).first().waitFor();
};

const status = async (page, value) => {
  try {
    await page.waitForFunction(text => document.querySelector('#status').textContent.includes(text), value, { timeout: process.env.EWD_LW_ADMIN_ROWS ? 3600000 : 50000 });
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

const prepare=async(page,root,files)=>page.evaluate(async({root,files})=>{
 const store=await navigator.storage.getDirectory(),base=await store.getDirectoryHandle(root,{create:true});
 for(const dir of ['01_ADMIN','02_IMPORT','03_DATA','04_RELEASE','05_UPDATE','06_ARCHIV','07_BACKUP','08_DOKUMENTATION'])await base.getDirectoryHandle(dir,{create:true});
 for(const [dir,role]of [['03_DATA','workspace'],['04_RELEASE','results']]){
  const h=await (await base.getDirectoryHandle(dir)).getFileHandle('ewd-p2-ordner.json',{create:true});const w=await h.createWritable();await w.write(JSON.stringify({format:'ewd-p2-folder-1',role}));await w.close();
 }
 const folder=await base.getDirectoryHandle('02_IMPORT');for(const[name,text]of files){const w=await(await folder.getFileHandle(name,{create:true})).createWritable();await w.write(text);await w.close();}
},{root,files});
const saved=async(page,root)=>page.evaluate(async root=>{
 let base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root),data=await base.getDirectoryHandle('03_DATA'),results=await base.getDirectoryHandle('04_RELEASE');
 const dump=async dir=>{const out=[];for await(const[name,entry]of dir.entries())if(entry.kind==='file')out.push([name,await(await entry.getFile()).text()]);return out.sort(([a],[b])=>a.localeCompare(b));};
 return{data:await dump(data),results:await dump(results)};
},root);
const {lwProfiles}=require('../dist/ka/test/export-contract.cjs');
const {files:profileFiles}=require('../scripts/fixtures-profile.cjs');
function lwFixture(p,id='01',day='2026-12-01'){
 const cols=p.revisions.at(-1).columns;
 const row=cols.map(c=>c===p.key?id:c===p.creationField?(p.dateFormat==='ISO'?'2026-01-01':'01.01.2026 10:00:00'):c==='SPARTE'?'Strom':c==='CRM_KATEGORIE'?'E02':c==='IST_KUENDIGUNG'?'1':'');
 return {name:p.exportName+'_BASE_'+day+'.csv',mimeType:'text/csv',buffer:Buffer.from(cols.join(';')+'\r\n'+row.join(';')+'\r\n')};
}
// Replace the old separate LW file-picker test with the actual shared inbox path.
const inbox=async(page,root,files)=>page.evaluate(async({root,files})=>{
 const dir=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('02_IMPORT');
 const names=[];for await(const[name,entry]of dir.entries())names.push([name,entry.kind]);for(const[name,kind]of names)await dir.removeEntry(name,{recursive:kind==='directory'});
 for(const[name,text]of files){const w=await(await dir.getFileHandle(name,{create:true})).createWritable();await w.write(text);await w.close();}
},{root,files});
const entries=files=>files.map(f=>[f.name,f.buffer.toString('utf8')]);
const intake=async(page,root)=>page.evaluate(async root=>{const dir=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('02_IMPORT');const out=[];for await(const[name,entry]of dir.entries())if(entry.kind==='file')out.push(name);return out.sort();},root);
const receipts=s=>s.data.filter(([n])=>n.startsWith('ka-lw-stage-receipt-'));
const {previewLw}=require('../dist/ka/test/lw-preview.cjs');
const {stageLw}=require('../dist/ka/test/lw-stage.cjs');
const {lwBaseManifestPattern}=require('../dist/ka/test/lw-base.cjs');
const normalized=s=>s.data.filter(([n])=>lwBaseManifestPattern.test(n));
const archiveNames=async(page,root)=>page.evaluate(async root=>{
 const dir=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('06_ARCHIV'),names=[];
 async function walk(d,prefix=''){for await(const[n,e]of d.entries())if(e.kind==='directory')await walk(e,prefix+n+'/');else names.push(prefix+n);}
 await walk(dir);return names.sort();
},root);
const four=()=>lwProfiles.filter(p=>p.id!=='LW_003').map(p=>lwFixture(p));
async function seedOldReceipts(page,root,files){
 // The old stage schema is retained by Alpha.2; generate original-only receipts,
 // without any activation marker or normalized partition.
 const data=new Map(),writer={async names(){return [...data.keys()]},async read(n){if(!data.has(n))throw Error('missing');return data.get(n)},async create(n,v){if(data.has(n))throw Error('exists');data.set(n,v)}};
 for(const f of files){const file=new File([f.buffer],f.name);await stageLw(writer,file,await previewLw(file));}
 await page.evaluate(async({root,values})=>{const dir=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('03_DATA');for(const[n,v]of values){const w=await(await dir.getFileHandle(n,{create:true})).createWritable();await w.write(v);await w.close();}},{root,values:[...data]});
}

test('alpha.2: activate existing Alpha.1 receipts without inbox files, reopen and protect prior KA release',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwAlpha2Migration';page.setDefaultTimeout(20000);
 await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,profileFiles);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');
 await click(page,'week-run','KA-Version 1 automatisch veröffentlicht');const before=await saved(page,root),beforeArchives=await archiveNames(page,root);
 assert.ok(beforeArchives.length>0,'KA fixture must contain existing archive files');
 await inbox(page,root,[]);await seedOldReceipts(page,root,four());
 await page.goto(env.url('01_ADMIN/Admin.html'));await panel(page,'cockpit');await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');
 assert.equal(await page.locator('#lw-stage-history tbody tr').count(),4);assert.match(await page.locator('#lw-stage-history').textContent(),/4 gespeicherte Bereitstellungen/);await click(page,'week-run','Datenstände: 4 neu übernommen');await status(page,'Keine KA-Freigabe ausgelöst');
 const after=await saved(page,root);assert.equal(receipts(after).length,4);assert.equal(normalized(after).length,4);assert.deepEqual(after.results,before.results);assert.deepEqual(await archiveNames(page,root),beforeArchives);
 await panel(page,'data');assert.equal(await page.locator('#lw-base-inventory tbody tr').count(),5);assert.match(await page.locator('#lw-base-inventory').textContent(),/4 Quellen mit bestätigter Übernahme/);assert.equal(await page.locator('#lw-base-inventory tbody tr').filter({hasText:'Neueste Beobachtung'}).count(),4);assert.match(await page.locator('#lw-base-inventory tbody tr').filter({hasText:'LW_003'}).textContent(),/Keine Bereitstellung/);
 await page.goto(env.url('01_ADMIN/Admin.html'));await panel(page,'cockpit');await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'data');assert.equal(await page.locator('#lw-base-inventory tbody tr').count(),5);assert.deepEqual((await saved(page,root)).results,before.results);
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);await image(page,'alpha2-migration');
 }finally{await env.close()}
});
test('alpha.2: shared inbox, copy-only then exclusive archive, duplicate activation, LW003 included',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwAlpha2Archive';page.setDefaultTimeout(20000);
 const files=four(),year=lwFixture(lwProfiles.find(p=>p.id==='LW_003'));
 await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,[...entries(files),...entries([year]),['REF_001.csv','synthetisch']]);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');
 assert.equal(await page.locator('#week-run').count(),1);assert.equal(await page.locator('#lw-preview-run,#lw-preview-files').count(),0);
 const before=await saved(page,root);await click(page,'week-run','Datenstände: 5 neu übernommen');await status(page,'5 nur Kopie');await status(page,'Keine KA-Freigabe ausgelöst');
 const first=await saved(page,root);assert.equal(receipts(first).length,5);assert.equal(normalized(first).length,5);assert.equal((await archiveNames(page,root)).length,5);assert.equal((await intake(page,root)).length,6);assert.deepEqual(first.results,before.results);
 await page.locator('#archive-exclusive').check();await click(page,'week-run','Datenstände: 0 neu übernommen, 5 bereits übernommen');await status(page,'5 entfernt nach Prüfung');
 const second=await saved(page,root);assert.deepEqual(normalized(second),normalized(first));assert.deepEqual(await intake(page,root),['REF_001.csv']);assert.equal((await archiveNames(page,root)).length,5);assert.deepEqual(second.results,before.results);
 await page.goto(env.url('01_ADMIN/Admin.html'));await panel(page,'cockpit');await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'data');assert.match(await page.locator('#lw-base-inventory').textContent(),/Entfernung belegt/);assert.match(await page.locator('#lw-history-inventory').textContent(),/Register ohne Löschung/);
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);await image(page,'alpha2-archive');
 }finally{await env.close()}
});
test('alpha.2: mixed KA and LW run, conflict retains original and previous activation',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwAlpha2Mixed';page.setDefaultTimeout(20000);
 const f=lwFixture(lwProfiles[0]);await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,[...profileFiles,...entries([f])]);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');await page.locator('#archive-exclusive').check();
 await click(page,'week-run','KA-Version 1 automatisch veröffentlicht');await status(page,'Datenstände: 1 neu übernommen');const first=await saved(page,root);assert.equal(normalized(first).length,1);assert.ok(first.results.some(([n])=>n.startsWith('ka-view-')));assert.ok(!(await intake(page,root)).includes(f.name));
 const conflict=lwFixture(lwProfiles[0],'999');await inbox(page,root,entries([conflict]));await click(page,'week-run','1 zurückgestellt');await status(page,'Keine KA-Freigabe ausgelöst');const after=await saved(page,root);assert.deepEqual(normalized(after),normalized(first));assert.deepEqual(after.results,first.results);assert.ok((await intake(page,root)).includes(conflict.name));assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close()}
});
test('alpha.2 offline file startup without external requests',async()=>{
 const env=await environment();try{const ctx=await env.launch('de-DE'),page=ctx.pages()[0];await ctx.setOffline(true);await page.goto(pathToFileURL(join(dist,'START_HIER.html')).href);assert.ok((await page.title()).includes('0.6.0-beta.3'));await page.goto(pathToFileURL(join(dist,'01_ADMIN/Admin.html')).href);await panel(page,'wochenlauf');assert.equal(await page.locator('#lw-preview-card').count(),1);await panel(page,'data');assert.equal(await page.locator('#lw-base-inventory').count(),1);await page.goto(pathToFileURL(join(dist,'04_RELEASE/Dashboard.html')).href);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);}finally{await env.close()}
});

test('alpha.3: migrate normalized Alpha.2 delivery; yearly and overlapping regular observations through the worker',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwAlpha3History';page.setDefaultTimeout(20000);
 const p=lwProfiles.find(p=>p.id==='LW_003'),{activateLwBase}=require('../dist/ka/test/lw-base.cjs');
 const prior=lwFixture(lwProfiles.find(p=>p.id==='LW_002'),'001'),data=new Map(),writer={async names(){return [...data.keys()]},async read(n){if(!data.has(n))throw Error('missing');return data.get(n)},async create(n,v){if(data.has(n))throw Error('exists');data.set(n,v)}};
 const oldFile=new File([prior.buffer],prior.name),oldReceipt=(await stageLw(writer,oldFile,await previewLw(oldFile))).receipt;await activateLwBase(writer,oldReceipt);
 await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,[]);
 await page.evaluate(async({root,values})=>{const dir=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('03_DATA');for(const[n,v]of values){const w=await(await dir.getFileHandle(n,{create:true})).createWritable();await w.write(v);await w.close();}},{root,values:[...data]});
 await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');const initial=await saved(page,root);await panel(page,'wochenlauf');await click(page,'week-run','Datenstände: 0 neu übernommen');await status(page,'Keine KA-Freigabe ausgelöst');const migrated=await saved(page,root);assert.deepEqual(normalized(migrated),normalized(initial));assert.deepEqual(migrated.results,initial.results);assert.equal(migrated.data.filter(([n])=>n.startsWith('ka-lw-history-LW_002-')).length,1);
 function obs(ids,day,base){const cols=p.revisions[0].columns,lines=ids.map(([id,status])=>cols.map(c=>c===p.key?id:c===p.creationField?'2026-01-01':c==='FXPROZESSSTATUSID'?status:c==='SPARTE'?'Strom':'').join(';'));return [p.exportName+(base?'_BASE_':'_')+day+'.csv',cols.join(';')+'\r\n'+lines.join('\r\n')+'\r\n'];}
 await inbox(page,root,[obs([['001','101'],['002','101']],'2026-12-01',true)]);await click(page,'week-run','Datenstände: 1 neu übernommen');await status(page,'1 nur Kopie');
 await inbox(page,root,[obs([['001','102'],['003','101']],'2026-12-08',false)]);await page.locator('#archive-exclusive').check();await click(page,'week-run','Datenstände: 1 neu übernommen');await status(page,'1 entfernt nach Prüfung');
 await panel(page,'data');const hrow=page.locator('#lw-history-inventory tbody tr').filter({hasText:'LW_003'});assert.deepEqual((await hrow.locator('td').allTextContents()).slice(3,9),['1 / 1','3','3','4','0','1 / 0 / 0']);await image(page,'alpha3-history');const after=await saved(page,root);assert.equal(normalized(after).length,3);assert.deepEqual(after.results,initial.results);assert.deepEqual(await intake(page,root),[]);
 await page.goto(env.url('01_ADMIN/Admin.html'));await panel(page,'cockpit');await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'data');assert.deepEqual((await page.locator('#lw-history-inventory tbody tr').filter({hasText:'LW_003'}).locator('td').allTextContents()).slice(3,9),['1 / 1','3','3','4','0','1 / 0 / 0']);
 const scratch=await page.evaluate(async root=>{const d=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('03_DATA');const result=[];for await(const[n,e]of d.entries())if(e.kind==='directory'&&n.startsWith('lw-scratch-'))result.push(n);return result;},root);assert.deepEqual(scratch,[]);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close()}
});

test('beta.1: private graphical mapping and widget instance draft, collision and reopen',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwBeta1Editor';page.setDefaultTimeout(20000);
 await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,[]);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'catalog');
 await click(page,'lw-settings-load','Regelstand gelesen');
 await page.locator('#lw-editor-alias-source').evaluate(e=>e.closest('details').open=true);
 await page.locator('#lw-editor-alias-source').selectOption('LW_005');await page.locator('#lw-editor-alias-dimension').selectOption('product');await page.locator('#lw-editor-alias-field').selectOption('TARIF');
 await page.locator('#lw-editor-alias-raw').fill('Testtarif');await page.locator('#lw-editor-alias-code').fill('T1');await page.locator('#lw-editor-alias-label').fill('Testprodukt');await click(page,'lw-editor-alias-set');
 assert.match(await page.locator('#lw-editor-alias-count').textContent(),/1 Regeln/);
 await page.locator('#lw-editor-alias-existing').selectOption('0');await page.locator('#lw-editor-alias-search').fill('KeinTreffer');
 assert.equal(await page.locator('#lw-editor-alias-existing').inputValue(),'0');assert.match(await page.locator('#lw-editor-alias-count').textContent(),/außerhalb der Suche/);
 await page.locator('#lw-editor-alias-code').fill('T2');await click(page,'lw-editor-alias-set');await page.locator('#lw-editor-alias-search').fill('');
 assert.match(await page.locator('#lw-editor-alias-count').textContent(),/1 Regeln/);
 await page.locator('#lw-editor-board').evaluate(e=>e.closest('details').open=true);
 await page.locator('#lw-editor-board').selectOption('clarification');await page.locator('#lw-editor-widget').selectOption('LW-W001');await click(page,'lw-editor-add');await click(page,'lw-editor-duplicate');
 assert.equal(await page.locator('#lw-editor-grid [data-instance]').count(),2);assert.equal(await page.locator('#lw-editor-widget option[value="LW-W031"]').count(),0);
 await page.locator('#lw-editor-x').fill('0');await click(page,'lw-editor-position');assert.match(await page.locator('#lw-editor-notice').textContent(),/überlappendes/);
 await page.locator('#lw-editor-x').fill('4');await page.locator('#lw-editor-y').fill('4');await page.locator('#lw-editor-w').fill('6');await click(page,'lw-editor-position');assert.match(await page.locator('#lw-editor-notice').textContent(),/Layout im Arbeitsentwurf/);
 const initial=await saved(page,root);assert.equal(initial.data.filter(([n])=>n.startsWith('ka-lw-settings-')).length,0);
 await click(page,'lw-editor-save','Grafischer LW-Entwurf gespeichert');const draft=await saved(page,root);assert.equal(draft.data.filter(([n])=>n.startsWith('ka-lw-settings-')).length,1);assert.deepEqual(draft.results,initial.results);
 await page.locator('#lw-settings-confirm').check();await click(page,'lw-settings-approve','Geprüfter privater LW-Regelstand aktiv');
 await page.goto(env.url('01_ADMIN/Admin.html'));await panel(page,'cockpit');await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'catalog');await click(page,'lw-settings-load','Regelstand gelesen');
 await page.locator('#lw-editor-board').evaluate(e=>e.closest('details').open=true);await page.locator('#lw-editor-board').selectOption('clarification');assert.equal(await page.locator('#lw-editor-grid [data-instance]').count(),2);assert.match(await page.locator('#lw-editor-alias-count').textContent(),/1 Regeln/);
 assert.deepEqual((await saved(page,root)).results,initial.results);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);await image(page,'beta1-editor');
 }finally{await env.close()}
});

test('beta.1: confirmed LW007 information rule reaches common KPI UI and changing rule clears stale results',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwBeta1Query';page.setDefaultTimeout(20000);
 const p=lwProfiles.find(p=>p.id==='LW_007'),cols=p.revisions[0].columns;
 const row=(id,reason)=>cols.map(c=>c===p.key?id:c===p.creationField?'01.01.2026 10:00:00':c==='PRUEFIDENT_EINGANG'?'12345':c==='NATRANSAKTIONSGRUND'?reason:c==='SPARTE'?'Strom':c==='IST_KUENDIGUNG'?'0':'').join(';');
 await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,[[p.exportName+'_BASE_2026-12-01.csv',cols.join(';')+'\r\n'+row('01','Z01')+'\r\n'+row('02','Z02')+'\r\n']]);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');
 await panel(page,'wochenlauf');await click(page,'week-run','Datenstände: 1 neu übernommen');await panel(page,'catalog');
 const kpi=()=>page.locator('#lw-kpi-result tbody tr').filter({hasText:'LW-M025'}).locator('td').nth(3);
 await page.locator('#lw-info-pairs').fill('12345:Z01');await click(page,'lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet');assert.notEqual(await kpi().textContent(),'1');
 await page.locator('#lw-info-confirm').check();await click(page,'lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet');assert.equal(await kpi().textContent(),'1');
 await page.locator('#lw-info-pairs').fill('12345:Z99');await page.locator('#lw-info-pairs').press('Tab');assert.equal(await page.locator('#lw-info-confirm').isChecked(),false);assert.equal(await page.locator('#lw-kpi-result tbody tr').count(),0);
 await page.locator('#lw-info-confirm').check();await click(page,'lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet');assert.equal(await kpi().textContent(),'0');assert.equal(await page.locator('#lw-kpi-cancel').isDisabled(),true);
 const proofs=(await saved(page,root)).data.filter(([name])=>name.startsWith('ka-lw-confirmation-'));
 assert.equal(proofs.length,2);
 await page.locator('#lw-cohort-sector').selectOption('Strom');
 assert.equal(await page.locator('#lw-info-confirm').isChecked(),false);
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);await image(page,'beta1-info-query');
 }finally{await env.close()}
});

// Opt-in because the full fixture writes several GiB to a temporary browser profile.
if(process.env.EWD_LW_ADMIN_ROWS)test('LW003 Admin: one file, overlap, reopen and repeated filter changes',async()=>{
 const rows=Number(process.env.EWD_LW_ADMIN_ROWS);
 assert.ok(Number.isSafeInteger(rows)&&rows>=22&&rows<=1060000);
 const parents=rows-Math.floor(rows/22);
 const p=lwProfiles.find(p=>p.id==='LW_003'),row=require('../scripts/lw003-fixture.cjs')(p);
 const env=await environment(),root='LwAnnual';
 try{
  const ctx=await env.launch('de-DE'),page=ctx.pages()[0];
  const open=async()=>{
   await page.goto(env.url('01_ADMIN/Admin.html'));
   await choose(page,root);
   await click(page,'dashboard-root','Stammordner verbunden');
  };
  await page.goto(env.url('01_ADMIN/Admin.html'));
  await prepare(page,root,[...profileFiles,...entries([lwFixture(lwProfiles.find(x=>x.id==='LW_002'))])]);
  await open();
  await panel(page,'wochenlauf');
  await page.locator('#archive-exclusive').check();
  await click(page,'week-run','KA-Version 1 automatisch veröffentlicht');
  assert.deepEqual(await intake(page,root),[]);
  await panel(page,'statusgruppen');
  const header='ProzessStatus_ID;Prozess-Status_FS;Kurzbezeichnung;Identkey;Prozess_ID;Prozess;ProzessGruppen_ID;Prozess-Gruppe;Tabellen-ID;Tabelle;Anfangsstatus;freigegeben;wartet_auf_extern;wartet_auf_intern;kritisch;Klärfall;verworfen;beendet_positiv;beendet_negativ;beendet;Beschreibung';
 const first='101;SYN-A;Kurz;A;11;Test;10;Team;12;Tabelle;False;False;True;False;True;True;False;False;False;False;"A;B\nC"';

  await page.locator('#psref-file').setInputFiles({name:'REF_001.csv',mimeType:'text/csv',buffer:Buffer.from(header+'\r\n'+first)});
  await click(page,'psref-preview','Referenz geprüft');
  await click(page,'psref-save','Prozessstatus gespeichert');
  // Compare only durable markers and KA output. Never materialize the yearly partitions in Playwright.
  const snapshot=()=>page.evaluate(async root=>{
   const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root);
   async function read(dir,pattern){
    const files=[];
    for await(const [name,h] of (await base.getDirectoryHandle(dir)).entries()){
     if(h.kind==='file'&&pattern.test(name))files.push([name,await(await h.getFile()).text()]);
    }
    return files.sort(([a],[b])=>a.localeCompare(b));
   }
   return {ka:await read('04_RELEASE',/^ka-/),lw:await read('03_DATA',/^ka-lw-(history-LW_|stage-receipt-|base-[a-f0-9]{32}\.json$)/)};
  },root);
  const prior=await snapshot();
  assert.ok(prior.ka.some(([n])=>n.startsWith('ka-view-')));
  assert.ok(prior.lw.length);
  const archiveBefore=await archiveNames(page,root);
  const write=async(base,conflict=false)=>{
   const name=p.exportName+(base?'_BASE_2026-12-31':'_2027-01-07')+'.csv';
   const stream=await page.evaluateHandle(async({root,name})=>{
    const folder=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('02_IMPORT');
    return (await folder.getFileHandle(name,{create:true})).createWritable();
   },{root,name});
   let bytes=0;
   const flush=async text=>{
    bytes+=Buffer.byteLength(text,'latin1');
    await stream.evaluate((w,data)=>w.write(Uint8Array.from(atob(data),c=>c.charCodeAt(0))),Buffer.from(text,'latin1').toString('base64'));
   };
   let batch=p.revisions[0].columns.join(';')+'\r\n';
   if(base){
    for(let i=1;i<=rows;i++){
     const id=i-Math.floor(i/22);
     // 102 has no REF row. Key 3 has a known status but a conflicting process.
     batch+=row(id,undefined,id===3?'12':'11');
     if(i%2048===0){await flush(batch);batch='';}
    }
   }else batch+=row(1,conflict?'101':'102')+row(parents+1);
   if(batch)await flush(batch);
   await stream.evaluate(w=>w.close());
   await stream.dispose();
   if(base&&rows===1060000)assert.equal(bytes,632820264);
   console.log({base,bytes,rows:base?rows:2});
  };
  const measure=async(id,message,phase=id)=>{
   const stat=()=>fs.statfs(os.tmpdir()).then(s=>s.bavail*s.bsize);
   const free=await stat();
   let peakDisk=0,peakRss=0;
   const sample=async()=>{
    peakDisk=Math.max(peakDisk,free-await stat());
    const list=require('node:child_process').execFileSync('ps',['-e','-o','comm=,rss='],{encoding:'utf8'});
    peakRss=Math.max(peakRss,list.split('\n').reduce((n,line)=>n+Number(line.match(/^chrom(?:ium|e)\s+(\d+)/)?.[1]??0),0));
   };
   await sample();
   const timer=setInterval(sample,1000);
   try{
   const start=Date.now();
   await page.evaluate(()=>{
    let last=performance.now();
    window.maxPause=0;
    window.tick=setInterval(()=>{const now=performance.now();window.maxPause=Math.max(window.maxPause,now-last);last=now;},100);
   });
   await click(page,id);
   await page.waitForFunction(text=>document.querySelector('#status').textContent.includes(text),message,{timeout:3600000});
   const maxTickMs=await page.evaluate(()=>{clearInterval(window.tick);return window.maxPause;});
   await sample();
   console.log(JSON.stringify({phase,ms:Date.now()-start,maxTickMs,peakDisk,systemChromiumRssKiB:peakRss}));
   }finally{clearInterval(timer);}
  };
  const check=async expected=>{
   await panel(page,'data');
   const cells=page.locator('#lw-history-inventory tbody tr').filter({hasText:'LW_003'}).locator('td');
   assert.equal(await cells.nth(4).textContent(),expected.toLocaleString('de-DE'));
  };
  for(const base of [true,false]){
   await write(base);
   await open();
   await panel(page,'wochenlauf');
   await page.locator('#archive-exclusive').check();
   if(base){
    const original=async()=>page.evaluate(async root=>{
     const dir=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('02_IMPORT');
     const files=[];
     for await(const [name,h] of dir.entries()){
      if(!name.endsWith('.csv'))continue;
      const file=await h.getFile(),hashes=[];
      for(let i=0;i<file.size;i+=8388608)
       hashes.push([...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.slice(i,i+8388608).arrayBuffer()))]);
      files.push({name,size:file.size,hashes});
     }
     return files;
    },root);
    const source=await original();
    assert.equal(source.length,1);
    for(const fault of ['cancel','quota']){
     await page.evaluate(fault=>{
      const proto=FileSystemFileHandle.prototype,create=proto.createWritable;
      window.triggered=false;
      proto.createWritable=async function(...args){
       if(!this.name.startsWith('ka-lw-stage-part-'))return create.apply(this,args);
       proto.createWritable=create;
       window.triggered=true;
       if(fault==='quota')throw new DOMException('Testquota','QuotaExceededError');
       document.querySelector('#week-cancel').click();
       return create.apply(this,args);
      };
     },fault);
     await measure('week-run',fault==='cancel'?'Abbruch bestätigt':'1 zurückgestellt',fault);
     assert.equal(await page.evaluate(()=>window.triggered),true);
     await open();
     assert.deepEqual(await snapshot(),prior);
     assert.deepEqual(await original(),source);
     assert.deepEqual(await archiveNames(page,root),archiveBefore);
     await panel(page,'wochenlauf');
     await page.locator('#archive-exclusive').check();
    }
   }
   await measure('week-run','Datenstände: 1 neu übernommen',base?'BASE':'overlap');
   const after=await snapshot();
   assert.deepEqual(after.ka,prior.ka);
   assert.equal(receipts({data:after.lw}).length,base?2:3);
   assert.equal(normalized({data:after.lw}).length,base?2:3);
   assert.deepEqual(await intake(page,root),[]);
   await status(page,'1 entfernt nach Prüfung');
   await check(base?parents:parents+1);
  }
  const stable=await snapshot(),archives=await archiveNames(page,root);
  for(const conflict of [false,true]){
   await write(false,conflict);
   await open();
   await panel(page,'wochenlauf');
   await page.locator('#archive-exclusive').check();
   await measure('week-run',conflict?'1 zurückgestellt':'Datenstände: 0 neu übernommen, 1 bereits übernommen',conflict?'conflict':'duplicate');
   assert.deepEqual(await snapshot(),stable);
   assert.deepEqual(await archiveNames(page,root),archives);
   assert.deepEqual(await intake(page,root),conflict?[p.exportName+'_2027-01-07.csv']:[]);
  }
  await open();
  await check(parents+1);
  await panel(page,'catalog');
  await page.locator('#lw-cohort-sector').selectOption('Strom');
  await click(page,'lw-settings-load','Regelstand gelesen');
  await page.locator('#lw-editor-status-source').evaluate(e=>e.closest('details').open=true);
  await page.locator('#lw-editor-status-source').selectOption('LW_003');
  await page.locator('#lw-editor-status-field').selectOption('FXPROZESSSTATUSID');
  await page.locator('#lw-editor-status-id').fill('101');
  await page.locator('#lw-editor-status-class').selectOption('operative');
  await page.locator('#lw-editor-status-priority').selectOption('A');
  await page.locator('#lw-editor-status-queue').fill('Test');
  await page.locator('#lw-editor-status-error').fill('Prüffall');
  await click(page,'lw-editor-status-set');
  await click(page,'lw-editor-save','Grafischer LW-Entwurf gespeichert');
  const m13=page.locator('#lw-kpi-result tbody tr').filter({hasText:'LW-M013'}).locator('td');
  await measure('lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet','draft');
  assert.equal(await m13.nth(3).textContent(),'Keine Daten');
  await page.locator('#lw-settings-confirm').check();
  await click(page,'lw-settings-approve','Geprüfter privater LW-Regelstand aktiv');
  for(const feb of [false,true,false]){
   await page.locator('#lw-cohort-from').fill(feb?'2026-02-01':'2026-01-01');
   await page.locator('#lw-cohort-to').fill(feb?'2026-02-28':'2026-12-31');
   await measure('lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet');
   const expected=feb?Math.floor(parents/12)+1:parents+1;
   // All February IDs are odd. ID 1 was corrected to 102, ID 3 conflicts outside February.
   const errors=feb?expected-1:Math.ceil((parents+1)/2)-2;
   assert.equal(await m13.nth(3).textContent(),errors.toLocaleString('de-DE'));
   assert.ok((await m13.nth(6).textContent()).includes('Prüffall: '+errors.toLocaleString('de-DE')));
   console.log({feb,expected,errors});
   for(const id of ['LW-M011','LW-M012','LW-M014']){
    const cells=page.locator('#lw-kpi-result tbody tr').filter({hasText:id}).locator('td');
    assert.equal(await cells.nth(3).textContent(),expected.toLocaleString('de-DE'),id);
    const groups=await cells.nth(6).textContent();
    if(id==='LW-M014')for(const role of ['SENDER','EMPFAENGER']){
     assert.ok(groups.includes(role+' · TEST-WERT-000000 · TEST-WERT-000000: '+expected.toLocaleString('de-DE')),role);
    }
    if(id==='LW-M012'){
     const odd=feb?expected-1:Math.ceil((parents+1)/2)-1;
     assert.ok(groups.includes('101: '+odd.toLocaleString('de-DE')));
     assert.ok(groups.includes('102: '+(expected-odd).toLocaleString('de-DE')));
    }
   }
  }
  assert.deepEqual(env.errors,[]);
  assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('beta.1: process chart, keyboard minimum, filter invalidation and layout rollback',async()=>{
 const env=await environment();
 try{
  const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwChart';
  const p=lwProfiles.find(x=>x.id==='LW_003'),row=require('../scripts/lw003-fixture.cjs')(p);
  const csv=p.revisions[0].columns.join(';')+'\r\n'+row(1)+row(12)+row(13);
  await page.goto(env.url('01_ADMIN/Admin.html'));
  await prepare(page,root,[[p.exportName+'_BASE_2026-12-31.csv',csv]]);
  await choose(page,root);
  await click(page,'dashboard-root','Stammordner verbunden');
  await panel(page,'wochenlauf');
  await click(page,'week-run','Datenstände: 1 neu übernommen');
  await panel(page,'catalog');
  await click(page,'lw-settings-load','Regelstand gelesen');
  const board=async()=>{
   await page.locator('#lw-editor-board').evaluate(e=>e.closest('details').open=true);
   await page.locator('#lw-editor-board').selectOption('process');
  };
  const approve=async()=>{
   await click(page,'lw-editor-save','Grafischer LW-Entwurf gespeichert');
   await page.locator('#lw-settings-confirm').check();
   await click(page,'lw-settings-approve','Geprüfter privater LW-Regelstand aktiv');
   await board();
  };
  await board();
  await page.locator('#lw-editor-widget').selectOption('LW-W009');
  await click(page,'lw-editor-add');
  const tile=page.locator('#lw-editor-grid [data-instance]');
  await tile.press('Shift+ArrowLeft');
  assert.match(await page.locator('#lw-editor-notice').textContent(),/Mindestgröße/);
  await tile.press('ArrowRight');
  assert.equal(await page.locator('#lw-editor-x').inputValue(),'1');
  await tile.press('Shift+ArrowRight');
  assert.equal(await page.locator('#lw-editor-w').inputValue(),'7');
  const grid=page.locator('#lw-editor-grid');
  await tile.dragTo(grid,{targetPosition:{x:10,y:15}});
  assert.equal(await page.locator('#lw-editor-x').inputValue(),'0');
  const box=await grid.boundingBox();
  await tile.locator('span').dragTo(grid,{targetPosition:{x:Math.floor(box.width*7.5/12),y:145}});
  assert.equal(await page.locator('#lw-editor-w').inputValue(),'8');
  assert.equal(await page.locator('#lw-editor-h').inputValue(),'5');
  assert.doesNotMatch(await page.locator('#lw-kpi-registry').innerText(),/EBD|LW-M046/);
  assert.doesNotMatch(await page.locator('#lw-widget-registry').innerText(),/EBD|LW-W031/);
  const change=async type=>{
   await page.locator('#lw-editor-renderer').selectOption(type);
   await click(page,'lw-editor-position');
  };
  await change('line');
  await approve();
  const card=page.locator('#lw-editor-preview [data-widget="LW-W009"]');
  const calculate=()=>click(page,'lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet');
  await calculate();
  assert.equal(await card.locator('circle').count(),2);
  assert.deepEqual(await card.locator('td').allTextContents(),['1','2']);
  if(snapshots){
   await fs.mkdir(snapshots,{recursive:true});
   await card.screenshot({path:join(snapshots,'lw-w009.png')});
  }
  await page.locator('#lw-cohort-from').fill('2026-02-01');
  await page.locator('#lw-cohort-from').press('Tab');
  assert.equal(await card.locator('table').count(),0);
  await calculate();
  assert.deepEqual(await card.locator('td').allTextContents(),['2']);
  await change('bar');
  assert.equal(await card.locator('td div').count(),1);
  await change('table');
  assert.equal(await card.locator('td div').count(),0);
  assert.equal(await card.locator('td').textContent(),'2');
  await approve();
  await page.locator('#lw-settings-confirm').check();
  await click(page,'lw-settings-rollback','Frühere private LW-Regelversion');
  await board();
  await calculate();
  assert.equal(await card.locator('circle').count(),1);
  assert.deepEqual(env.errors,[]);
  assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('beta.1: load all 57 default slots once, preserve draft and private settings',async()=>{
 const env=await environment();
 try{
  const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwLayouts';
  await page.goto(env.url('01_ADMIN/Admin.html'));
  await prepare(page,root,[]);await choose(page,root);
  await click(page,'dashboard-root','Stammordner verbunden');
  await panel(page,'catalog');
  await click(page,'lw-settings-load','Regelstand gelesen');
  await page.locator('#lw-editor-board').evaluate(e=>e.closest('details').open=true);
  const initial=await saved(page,root);
  for(const [board,n] of Object.entries({management:12,clarification:9,process:9,acquisition:8,cancellation:8,geo:5,staffing:6,geo:5})){
   await page.locator('#lw-editor-board').selectOption(board);
   await click(page,'lw-editor-default');
   const tiles=page.locator('#lw-editor-grid [data-instance]');
   assert.equal(await tiles.count(),n,board);
   assert.equal(await page.locator('#lw-editor-preview [data-widget]').count(),n);
   const ids=await tiles.evaluateAll(nodes=>nodes.map(e=>e.dataset.instance));
   await click(page,'lw-editor-default');
   assert.match(await page.locator('#lw-editor-notice').innerText(),/bleiben erhalten/);
   assert.deepEqual(await tiles.evaluateAll(nodes=>nodes.map(e=>e.dataset.instance)),ids);
  }
  assert.deepEqual(await saved(page,root),initial);
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

async function loadSyntheticRef(page){
  await panel(page,'statusgruppen');
  const header='ProzessStatus_ID;Prozess-Status_FS;Kurzbezeichnung;Identkey;Prozess_ID;Prozess;ProzessGruppen_ID;Prozess-Gruppe;Tabellen-ID;Tabelle;Anfangsstatus;freigegeben;wartet_auf_extern;wartet_auf_intern;kritisch;Klärfall;verworfen;beendet_positiv;beendet_negativ;beendet;Beschreibung';
 const first='101;SYN-A;Kurz;A;11;Test;10;Team;12;Tabelle;False;False;True;False;True;True;False;False;False;False;"A;B\nC"';

  await page.locator('#psref-file').setInputFiles({name:'REF_001.csv',mimeType:'text/csv',buffer:Buffer.from(header+'\r\n'+first)});
  await click(page,'psref-preview','Referenz geprüft');
  await click(page,'psref-save','Prozessstatus gespeichert');
}
async function configureGeoTest(page){
  await page.locator('#lw-editor-status-source').evaluate(e=>e.closest('details').open=true);
  await page.locator('#lw-editor-status-source').selectOption('LW_002');
  await page.locator('#lw-editor-status-field').selectOption('FXPROZESSSTATUSID');
  await page.locator('#lw-editor-status-id').fill('101');
  await page.locator('#lw-editor-status-class').selectOption('operative');
  await click(page,'lw-editor-status-set');
  await click(page,'lw-editor-save','Grafischer LW-Entwurf gespeichert');
  await page.locator('#lw-settings-confirm').check();
  await click(page,'lw-settings-approve','Geprüfter privater LW-Regelstand aktiv');
  await panel(page,'geo');
  await click(page,'geo-load','Quellenregister geprüft');
  await page.locator('#geo-form summary').click();
  await page.locator('#geo-day').fill('2026-01-01');
  await page.locator('#geo-license').fill('TEST');
  await page.locator('#geo-credit').fill('Synthetische Orte');
  const geo=['01234\tTestort','01235\tTestdorf'].map((v,i)=>'DE\t'+v+'\t\t\t\t\t\t\t51\t'+(10+i)+'\t4').join('\n');
  await page.locator('#geo-file').setInputFiles({name:'DE.txt',mimeType:'text/plain',buffer:Buffer.from(geo)});
  await click(page,'geo-check','Referenz geprüft');
  assert.match(await page.locator('#geo-preview').innerText(),/2 DE-Punkte/);
  await page.locator('#geo-confirm').check();
  await click(page,'geo-save','GEO-Version aktiviert');
  await page.locator('#geo-studio a[href="#catalog"]').click();
  await page.locator('#catalog h1').waitFor();
  await page.locator('#geo-base').selectOption({index:1});
  await page.locator('#geo-min').fill('2');
  await page.locator('#geo-policy').fill('TEST-2');
  await page.locator('#lw-cohort-from').fill('2026-01-01');
  await page.locator('#lw-cohort-to').fill('2026-12-31');
  await page.locator('#geo-allow').check();
}
test('beta.3: publish approved aggregates, navigate seven boards, inspect and return, protect private data',async()=>{
 const env=await environment(),root='LwBoards';
 try{
  const ctx=await env.launch('de-DE'),page=ctx.pages()[0];
  const p=lwProfiles.find(x=>x.id==='LW_003'),row=require('../scripts/lw003-fixture.cjs')(p);
  const csv=p.revisions[0].columns.join(';')+'\r\n'+row(1)+row(12)+row(13);
  await page.goto(env.url('01_ADMIN/Admin.html'));
  const stock=lwProfiles.find(x=>x.id==='LW_002');
  const cols=stock.revisions[0].columns;
  const entry=(id,status)=>cols.map(c=>({GPKUWECHSELID:id,FXPROZESSSTATUSID:status,FXPROZESSID:'11',FXPROZESSGRUPPENID:'10',TAG:'2026-01-01',SPARTE:'Strom'})[c]??'').join(';');
  const cases=[cols.join(';'),entry('1','101'),entry('2','11002361')].join('\r\n')+'\r\n';
  const deliveries=['LW_005','LW_006','LW_007'].map(id=>{
   const profile=lwProfiles.find(x=>x.id===id),fields=profile.revisions[0].columns;
   const body=Array.from({length:6},(_,i)=>{
    const data={[profile.key]:String(i+1),[profile.creationField]:profile.dateFormat==='ISO'?'2026-01-01':'01.01.2026 12:34:56',
     LIEFERSTELLE_PLZ:i<4?'01234':'01235',LIEFERSTELLE_ORT:i<4?'Testort':'Testdorf',SPARTE:'Strom',
     ANMELDUNG_ID:String(100+i),ANMELDUNG_ANTWORT_ID:String(200+i),AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:'02.01.2026',
     KATEGORIE_CODE:'E03',CRM_KATEGORIE:i===3?'E01':'E02',CRM_GRUND:'Z01',IST_KUENDIGUNG:'1',NATRANSAKTIONSGRUND:'Z01'};
    return fields.map(c=>data[c]??'').join(';');
   });
   return [profile.exportName+'_BASE_2026-12-31.csv',[fields.join(';'),...body].join('\r\n')+'\r\n'];
  });
  await prepare(page,root,[...profileFiles,...deliveries,[p.exportName+'_BASE_2026-12-31.csv',csv],[stock.exportName+'_BASE_2026-12-31.csv',cases]]);
  await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');
  await loadSyntheticRef(page);
  await panel(page,'wochenlauf');await click(page,'week-run','KA-Version 1 automatisch veröffentlicht');
  await panel(page,'catalog');
  await click(page,'lw-settings-load','Regelstand gelesen');
  await configureGeoTest(page);
  const ka=(await saved(page,root)).results;
  await click(page,'lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet');
  await click(page,'lw-share','ausdrücklich bestätigen');
  assert.deepEqual((await saved(page,root)).results,ka);
  const share=async()=>{
   await page.locator('#lw-share-confirm').check();
   await click(page,'lw-share','LW-Aggregate veröffentlicht');
  };
  await share();
  await page.locator('#lw-cohort-from').fill('2026-02-01');
  await page.locator('#lw-cohort-from').press('Tab');
  await click(page,'lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet');
  await share();
  const out=(await saved(page,root)).results;
  assert.deepEqual(out.filter(([n])=>!n.startsWith('ka-lw-view-')),ka);
  const publicFiles=out.filter(([n])=>n.startsWith('ka-lw-view-'));
  assert.equal(publicFiles.length,4);
  assert.doesNotMatch(JSON.stringify(publicFiles),/TEST-WERT|000000000001|ka-lw-settings-|FXPROZESS|EBD/);
  const viewer=await ctx.newPage();
  await viewer.goto(env.url('04_RELEASE/Dashboard.html#wechsel'));
  await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
  const chart=viewer.locator('#board [data-widget="LW-W009"]');
  await chart.waitFor();
  assert.deepEqual(await chart.locator('td').allTextContents(),['2']);
  await viewer.locator('#lw-view-selection').selectOption('1');
  assert.deepEqual(await chart.locator('td').allTextContents(),['1','2']);
  await viewer.locator('#lw-view-compare').selectOption('0');
  assert.match(await chart.innerText(),/Vergleich: 2 · Differenz: 1/);
  await chart.getByRole('button',{name:'Details'}).click();
  assert.match(await chart.innerText(),/LW-M011/);
  await viewer.getByRole('button',{name:'Zurück zur Übersicht'}).click();
  const expectedCards=[
  "",
  "gesamt · 2",
  "gesamt · 2",
  "Hinzugekommene IDs · Nicht verfügbar",
  "91–365 2",
  "101 1 11002361 1",
  "Nur bei vorhandenem aktiven Fristfeld",
  "Arbeitsbestand · 1",
  "Massenklärfallbestand 1",
  "01.2026 1 02.2026 2",
  "Mo 1 Di 1 Sa 1",
  "101 2 102 1",
  "Nicht verfügbar",
  "Nicht verfügbar",
  "Nicht verfügbar",
  "Neukundenaufträge · 6",
  "CRM-Neukundenaufträge 6",
  "Anmeldequote · 100 %",
  "Nicht zugeordnet 6",
  "01.2026 · Nicht zugeordnet 6",
  "Abgelehnte Anmeldeversuche · Keine Daten",
  "01.2026 5",
  "Z01 5",
  "Informationsmeldungen · Nicht verfügbar",
  "Z01 6",
  "LW_006 ohne Enddatum",
  "Als vollständiger Versorgungssaldo nicht",
  "01.2026 · 1 02.2026 · 2",
  "Monat 1 0",
  "0 VZÄ",
  "Operative Fälle: 1",
  "",
  "LW_002 1 LW_003 1 LW_005 1 LW_006 1 LW_007 1",
  "bestätigtem Termin 6",
  "2 sichtbare Positionen",
  "Nicht verfügbar",
  "Testort · 1",
  "M039 100 % von 6",
  "Nicht verfügbar",
  "Nicht verfügbar",
  "Nicht verfügbar ohne echte Abschlussereignisse",
  "Nicht verfügbar ohne Status-seit-Zeitpunkt",
  "Anmeldeversuche 6",
  "E03 / Flag unbekannt / keine ID beobachtet 6",
  "SENDER · Unbekannt 3",
  "Antwortpflicht, aktive Frist",
  "Keine belegte Verteilung",
  "Nicht verfügbar ohne vergleichbaren tatsächlichen Anfangsbestand",
  "Testort · 4",
  "240 Stück 120 produktive Stunden"
];
  const evidence=[];
  for(const [key,n] of Object.entries({management:12,clarification:9,process:9,acquisition:8,cancellation:8,geo:5,staffing:6})){
   await viewer.locator('[data-lw-board="'+key+'"]').click();
   assert.equal(await viewer.locator('#board [data-widget]').count(),n);
   if(key==='management'){
    const periods=viewer.locator('[data-widget="LW-W027"]');
    assert.equal(await periods.locator('select').count(),4);
    for(const [unit,expected] of [['0','KW 01 / 2026'],['2','2026 · 3'],['1','02.2026 · 2']]){
     for(const select of await periods.locator('select').all())await select.selectOption(unit);
     assert.ok((await periods.innerText()).includes(expected),expected);
    }
   }
   if(key==='geo'){
    const map=viewer.locator('[data-widget="LW-W034"]'),moves=viewer.locator('[data-widget="LW-W036"]');
    assert.match(await viewer.locator('[data-widget="LW-W037"]').innerText(),/100 % von 6.*exakt 6/);
    const search=map.getByLabel('Kartensuche');
    await search.fill('Test');assert.match(await map.innerText(),/2 Treffer/);
    await map.getByRole('button',{name:'01234 Testort · 4'}).click();
    for(const mode of ['heat','cluster','point'])await map.getByLabel('Kartenmodus').selectOption(mode);
    await map.locator('canvas').press('ArrowLeft');
    await map.getByRole('button',{name:'Vergrößern'}).click();
    assert.match(await map.innerText(),/Zoom 32/);
    await map.getByRole('button',{name:'Karte zurücksetzen'}).click();
    assert.equal(await search.inputValue(),'');
    const layer=moves.getByLabel('Kartenebene');
    assert.equal(await layer.locator('option').count(),3);
    for(const [index,n] of [4,3,1].entries()){
     await layer.selectOption({index});await moves.getByLabel('Kartensuche').fill('01234');
     assert.ok((await moves.innerText()).includes('Testort · '+n));
    }
    if(snapshots)await map.screenshot({path:join(snapshots,'lw-geo.png')});
   }
   if(key==='acquisition')assert.match(await viewer.locator('[data-widget="LW-W015"]').innerText(),/· 6/);
   if(key==='cancellation')assert.match(await viewer.locator('[data-widget="LW-W022"]').innerText(),/Z01[ⓘ\s]+5/);
   for(const card of await viewer.locator('#board [data-widget]').all()){
    const content=await card.innerText();
    assert.doesNotMatch(content,/NaN|undefined|Infinity|EBD/);
    const id=await card.getAttribute('data-widget');
    assert.ok(content.trim().split('\n').length>=2,id);
    const expected=expectedCards[Number(id.slice(-3))];
    assert.ok(expected&&content.replaceAll('ⓘ',' ').replace(/\s+/g,' ').includes(expected),key+' '+id+' '+expected);
    evidence.push([key,id,content]);
   }
   const instances=await viewer.locator('#board [data-slot]').evaluateAll(nodes=>nodes.map(e=>e.dataset.slot));
   for(const slot of instances){
    const detail=viewer.locator('[data-slot="'+slot+'"]').getByRole('button',{name:'Details'});
    if(!await detail.count())continue;
    await detail.click();
    assert.equal(await viewer.locator('#board [data-widget]').count(),1);
    await viewer.getByRole('button',{name:'Zurück zur Übersicht'}).click();
    assert.equal(await viewer.locator('#board [data-widget]').count(),n);
   }
   for(const width of [1366,740]){
    await viewer.setViewportSize({width,height:900});
    assert.ok(await viewer.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),key);
   }
   if(snapshots&&key==='process'){
    await fs.mkdir(snapshots,{recursive:true});
    await viewer.setViewportSize({width:1366,height:900});
    await viewer.locator('.lw-boards').screenshot({path:join(snapshots,'lw-process.png')});
   }
  }
  assert.equal(evidence.length,57);
  if(snapshots)await fs.writeFile(join(snapshots,'lw-evidence.json'),JSON.stringify(evidence));
  const plan=viewer.locator('[data-widget="LW-W030"]');
  assert.match(await plan.innerText(),/Operative Fälle: 1/);
  await plan.getByLabel('Zufluss pro Monat').fill('241');
  await plan.getByLabel('Zielabbau insgesamt').fill('1');
  for(const months of [3,6,12]){
   await viewer.locator('#lw-months').selectOption(String(months));
   assert.equal(await plan.locator('tr').count(),months+1);
   assert.equal(await plan.locator('tr').last().locator('td').nth(3).textContent(),String(months+1));
  }
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

const dumpTree=async(page,root)=>page.evaluate(async root=>{
 const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root),out={};
 async function walk(d,prefix=''){
  for await(const [n,e] of d.entries()){
   if(e.kind==='directory')await walk(e,prefix+n+'/');
   else{
    const b=new Uint8Array(await(await e.getFile()).arrayBuffer());
    let t='';for(let i=0;i<b.length;i+=16000)t+=String.fromCharCode(...b.subarray(i,i+16000));
    out[prefix+n]=btoa(t);
   }
  }
 }
 await walk(base);return out;
},root);
if(process.env.EWD_LW_UPGRADE)for(const [version,ref] of [['0.4.12','3c0f211'],['0.6.0-alpha.3','32c30f0']])test('Beta3 update '+version,async()=>{
 const env=await environment(join(process.env.EWD_LW_UPGRADE,ref)),root='R'+ref;
 try{
  const ctx=await env.launch('de-DE'),page=ctx.pages()[0];
  const connect=async()=>{await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');};
  const go=async path=>{await page.goto(env.url(path+'01_ADMIN/Admin.html'));await connect();};
  const pick=async(dir,id,msg)=>{await choose(page,dir);await click(page,id,msg);};
  await page.goto(env.url('previous/01_ADMIN/Admin.html'));
  await prepare(page,root,[...profileFiles,...(ref==='32c30f0'?entries(lwProfiles.map(p=>lwFixture(p))):[])]);
  await connect();
  await loadSyntheticRef(page);
  await panel(page,'wochenlauf');
  await click(page,'week-save-policy','Lieferregel gespeichert');
  await page.locator('#archive-exclusive').check();
  await click(page,'week-run','Version 1 automatisch veröffentlicht');
  await panel(page,'data');
  await pick(root+'/07_BACKUP/pre','system-backup','Sicherungsteile geprüft');
  const before=await dumpTree(page,root),original=await saved(page,root);
  assert.ok(original.results.some(([n])=>n.startsWith('ka-view-')));
  assert.equal(normalized(original).length,ref==='32c30f0'?5:0);
  assert.ok(Object.keys(before).some(n=>n.startsWith('06_ARCHIV/')));
  if(process.env.EWD_LW_CAPTURE)for(const [name,b64] of Object.entries(before)){
   const dir=join(process.env.EWD_LW_CAPTURE,ref)+'/';
   assert.ok(!name.includes('..')&&!name.startsWith('/'));
   await fs.mkdir(require('node:path').dirname(dir+name),{recursive:true});
   await fs.writeFile(dir+name,Buffer.from(b64,'base64'),{flag:'wx'});
  }
  await go('');
  await panel(page,'catalog');await click(page,'lw-settings-load','Regelstand gelesen');
  if(ref==='32c30f0'){
  await configureGeoTest(page);
   await click(page,'lw-kpi-calculate','LW-Kennzahlen aus bestätigten Beobachtungen berechnet');
   await page.locator('#lw-share-confirm').check();await click(page,'lw-share','LW-Aggregate veröffentlicht');
  }
  const upgraded=await dumpTree(page,root);
  for(const [name,bytes] of Object.entries(before))assert.ok(upgraded[name]===bytes,name);
  await panel(page,'data');
  const backup=root+'/07_BACKUP/post';
  await pick(backup,'system-backup','Sicherungsteile geprüft');
  await pick(backup,'restore-source','Sicherung gewählt');
  await pick(root+'Copy/03_DATA','restore-data','Leerer Datenordner gewählt');
  await pick(root+'Copy/04_RELEASE','restore-results','Leerer Ergebnisordner gewählt');
  page.once('dialog',d=>d.accept());
  await click(page,'system-restore','Teile wiederhergestellt');
  const restored=await dumpTree(page,root+'Copy');
  assert.ok(Object.keys(restored).length>5);
  for(const [name,bytes] of Object.entries(upgraded))if(/^(03_DATA|04_RELEASE)\/ka-/.test(name))assert.ok(restored[name]===bytes,'restore '+name);
  const copy=root+'Prior';
  await page.evaluate(async({copy,before})=>{
   const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(copy,{create:true});
   for(const dir of ['01_ADMIN','02_IMPORT','03_DATA','04_RELEASE','05_UPDATE','06_ARCHIV','07_BACKUP','08_DOKUMENTATION'])await base.getDirectoryHandle(dir,{create:true});
   for(const [name,b64] of Object.entries(before)){
    const parts=name.split('/'),file=parts.pop();let dir=base;
    for(const part of parts)dir=await dir.getDirectoryHandle(part,{create:true});
    const w=await(await dir.getFileHandle(file,{create:true})).createWritable();
    await w.write(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));await w.close();
   }
  },{copy,before});
  await page.goto(env.url('previous/01_ADMIN/Admin.html'));await pick(copy,'dashboard-root','Stammordner verbunden');
  const fallback=await dumpTree(page,copy);
  for(const [name,bytes] of Object.entries(before))assert.ok(fallback[name]===bytes,'fallback '+name);
  assert.deepEqual(env.external,[]);assert.deepEqual(env.errors,[]);
  console.log({version,preserved:Object.keys(before).length,restore:Object.keys(restored).length,archive:Object.keys(before).filter(n=>n.startsWith('06_ARCHIV/')).length});
 }finally{await env.close();}
});

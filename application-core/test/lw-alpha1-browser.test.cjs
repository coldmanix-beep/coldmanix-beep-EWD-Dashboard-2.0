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

async function environment() {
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
test('alpha.1 correction: one inbox, LW-only, duplicate, conflict, reopen; KA release remains identical',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwAlpha1';page.setDefaultTimeout(15000);
 await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,profileFiles);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');
 assert.equal(await page.locator('#week-run').count(),1);assert.equal(await page.locator('#lw-preview-run,#lw-preview-files,#lw-stage-confirm').count(),0);
 assert.equal(await page.locator('#wochenlauf h1').textContent(),'Import Center');assert.equal(await page.locator('#wochenlauf .page-head .eyebrow').count(),0);
 await click(page,'week-run','Version 1 automatisch veröffentlicht');
 const before=await saved(page,root);
 const files=lwProfiles.map(p=>lwFixture(p));
 async function run(fs,message){await inbox(page,root,entries(fs));await click(page,'week-run',message);}
 await inbox(page,root,entries(files));await click(page,'week-preview','Posteingang geprüft');
 for(const p of lwProfiles)assert.match(await page.locator('#week-intake').textContent(),new RegExp(p.id));
 await click(page,'week-run','5 privat bereitgestellt');assert.equal(await page.locator('#lw-stage-history tbody tr').count(),5);
 const after=await saved(page,root);assert.deepEqual(after.results,before.results);assert.equal(receipts(after).length,5);
 assert.deepEqual(await intake(page,root),files.map(f=>f.name).sort());
 await run(files,'5 bereits vorhanden');assert.equal(receipts(await saved(page,root)).length,5);
 await run([lwFixture(lwProfiles[0],'02')],'1 zurückgestellt');
 const f=lwFixture(lwProfiles[0],'03','2026-12-02'),g=lwFixture(lwProfiles[0],'04','2026-12-02');g.name=g.name.replace('.csv',' (1).csv');
 await run([f,g],'2 zurückgestellt');assert.equal(receipts(await saved(page,root)).length,5);
 await page.goto(env.url('01_ADMIN/Admin.html'));await panel(page,'cockpit');await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');assert.equal(await page.locator('#lw-stage-history tbody tr').count(),5);
 const reopened=await saved(page,root);assert.deepEqual(reopened.results,before.results);assert.deepEqual(reopened.data.filter(([n])=>n.startsWith('ka-index-')),before.data.filter(([n])=>n.startsWith('ka-index-')));
 await image(page,'alpha1-unified');assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close()}
});
test('alpha.1 correction: fresh LW-only/REF/invalid/oversize input never publishes KA; mixed run routes both',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='LwMixed';page.setDefaultTimeout(20000);
 const f=lwFixture(lwProfiles[0]);
 await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,[...entries([f]),['REF_001.csv','synthetisch'],['LW_UNKNOWN.csv','a;b']]);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');
 const before=await saved(page,root);await click(page,'week-run','1 privat bereitgestellt');await status(page,'Keine KA-Freigabe ausgelöst');
 const first=await saved(page,root);assert.deepEqual(first.results,before.results);assert.equal(receipts(first).length,1);assert.match(await page.locator('#week-intake').textContent(),/REF_001.*Prozessstatus/);assert.match(await page.locator('#week-intake').textContent(),/LW_UNKNOWN.csv.*LW nicht geprüft/);
 // Sparse file: check size before any read or stage, not a 691 MB fixture.
 const big=lwFixture(lwProfiles[1]).name;
 await page.evaluate(async({root,big})=>{const dir=await(await(await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('02_IMPORT');const w=await(await dir.getFileHandle(big,{create:true})).createWritable();await w.truncate(64*1024*1024+1);await w.close();},{root,big});
 await click(page,'week-preview','Posteingang geprüft');assert.match(await page.locator('#week-intake').textContent(),/Größenlimit: 64 MiB/);
 await click(page,'week-run','Keine KA-Freigabe ausgelöst');assert.match(await page.locator('#lw-preview-results').textContent(),/Profilgrenze von 64 MiB/);assert.equal(receipts(await saved(page,root)).length,1);
 const next=lwFixture(lwProfiles[2]);await inbox(page,root,[...profileFiles,...entries([f,next]),['REF_001.csv','synthetisch']]);
 await page.locator('#archive-exclusive').check();await click(page,'week-run','Version 1 automatisch veröffentlicht');await status(page,'1 privat bereitgestellt');await status(page,'1 bereits vorhanden');
 const mixed=await saved(page,root);assert.equal(receipts(mixed).length,2);assert.notDeepEqual(mixed.results,before.results);assert.ok((await intake(page,root)).includes(f.name));assert.ok((await intake(page,root)).includes(next.name));assert.ok((await intake(page,root)).includes('REF_001.csv'));
 assert.match(await page.locator('#week-intake').textContent(),/LW privat bereitgestellt/);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);await image(page,'alpha1-mixed');
 }finally{await env.close()}
});

test('alpha.1 offline file startup without external requests',async()=>{
 const env=await environment();try{const ctx=await env.launch('de-DE'),page=ctx.pages()[0];await ctx.setOffline(true);await page.goto(pathToFileURL(join(dist,'START_HIER.html')).href);assert.ok((await page.title()).includes('0.6.0-alpha.1'));await page.goto(pathToFileURL(join(dist,'01_ADMIN/Admin.html')).href);await panel(page,'wochenlauf');assert.equal(await page.locator('#lw-preview-card').count(),1);await page.goto(pathToFileURL(join(dist,'04_RELEASE/Dashboard.html')).href);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);}finally{await env.close()}
});

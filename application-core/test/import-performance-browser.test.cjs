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
const baselineVersion=process.env.EWD_BASELINE_VERSION??'0.4.9',currentVersion=process.env.EWD_TEST_PROGRAM??'0.4.10';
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
const {files:profileFiles}=require('../scripts/fixtures-profile.cjs');
const orderFiles=profileFiles.map(([n,s])=>[n,s]);

test('Gleiche synthetische Ausgangsbedingungen: konfigurierte Versionen, normale und künstlich verzögerte I/O',{timeout:240000},async()=>{
 const files=['2028-01-03','2028-01-10'].map((day,index)=>[name('KA_003',day),csv('KA_003',Array.from({length:6500},(_,i)=>values.order('SYN-PERF-A'+(i+index*100),'SYN-PERF-V'+(i%1000),{Gesellschaft:'Synthetische Gesellschaft '+(i%23),Sparte:i%2?'Gas':'Strom',VertragVersion:'Version '+(i%8),Rechnungsart:i%2?'JVA':'SR',Fehlergrund:i%2?'TK: Messwerte fehlen':'','Überfällig Am':'02.01.2028',Abrechnungsdatum:'01.01.2028'})))]);
 const runs=[];
 for(const delay of [0,5])for(const version of [baselineVersion,currentVersion]){
  const env=await environment();try{
   const context=await env.launch('de-DE'),page=context.pages()[0],root='Perf'+version.replaceAll('.','')+'Delay'+delay;await page.goto(env.url(version===baselineVersion?'previous/01_ADMIN/Admin.html':'01_ADMIN/Admin.html'));await prepare(page,root,files);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');
   await page.evaluate(delay=>{window.ioStats={operations:0,awaitMs:0,maxAwaitMs:0,readBytes:0,writtenBytes:0,heartbeatMaxDelayMs:0};const stats=window.ioStats,pause=()=>delay?new Promise(r=>setTimeout(r,delay)):Promise.resolve();const wrap=(object,key,byteMode)=>{const original=object[key];object[key]=async function(...args){const start=performance.now();stats.operations++;await pause();try{const result=await original.apply(this,args);if(byteMode==='read')stats.readBytes+=result.byteLength;if(byteMode==='write')stats.writtenBytes+=typeof args[0]==='string'?new TextEncoder().encode(args[0]).byteLength:args[0]?.size??0;return result;}finally{const ms=performance.now()-start;stats.awaitMs+=ms;stats.maxAwaitMs=Math.max(stats.maxAwaitMs,ms);}};};wrap(FileSystemDirectoryHandle.prototype,'getFileHandle');wrap(FileSystemFileHandle.prototype,'getFile');wrap(File.prototype,'arrayBuffer','read');const original=FileSystemFileHandle.prototype.createWritable;FileSystemFileHandle.prototype.createWritable=async function(...args){const stream=await original.apply(this,args);wrap(stream,'write','write');wrap(stream,'close');return stream;};let last=performance.now();window.beat=setInterval(()=>{const now=performance.now();stats.heartbeatMaxDelayMs=Math.max(stats.heartbeatMaxDelayMs,now-last-25);last=now;},25);},delay);
   const start=performance.now();await click(page,'week-run','Version 1 automatisch veröffentlicht');const wallMs=performance.now()-start;const metrics=await page.evaluate(()=>{clearInterval(window.beat);return window.ioStats;});const data=await saved(page,root);const receipts=data.data.filter(([n])=>/^ka-performance-.*-end\.json$/.test(n)).map(([,s])=>JSON.parse(JSON.parse(s).payload));const current=receipts[0];runs.push({version,artificialDelayPerParentOperationMs:delay,wallMs,parentOperationProbe:metrics,applicationRun:current?{status:current.status,ms:current.ms,files:current.files,processed:current.processed,heartbeatMaxMs:current.heartbeatMaxMs,phases:current.phases.map(({file,...phase})=>phase)}:null,validReleases:data.results.filter(([n])=>n.endsWith('.ok.json')).length});assert.equal(runs.at(-1).validReleases,1);if(version===currentVersion){assert.ok(current.phases.some(p=>p.phase==='Öffentlichen Cube erstellen'));assert.ok(current.phases.some(p=>p.phase==='Forecast und Kapazitätsplanung'));}assert.deepEqual(env.errors,[]);
  }finally{await env.close();}
 }
 await fs.writeFile(join(__dirname,'../../docs/'+reportPrefix+'_IMPORT_PERFORMANCE.synthetic.json'),JSON.stringify({synthetic:true,realNetworkDrive:false,browser:'Chromium Linux mit Sandbox',rowsPerRun:13000,sourceBytes:files.reduce((n,[,t])=>n+Buffer.byteLength(t),0),sourceSha256:files.map(([name,t])=>({name,sha256:require('node:crypto').createHash('sha256').update(t).digest('hex')})),conditions:'Separate leere OPFS-Teststämme, gleicher Browser und gleiche CSV-Bytes, kein SMB. Eltern-Probe zählt nur instrumentierte Methoden im Hauptfenster, Worker-/Iteratorzugriffe nicht vollständig. Produktionstrace erfasst zusätzlich Worker-Lesen und Phasen. Überlappende Summenzeiten sind keine Wandzeit. Verarbeitungs- und Netzwerkzeit nicht gleichsetzen.',runs},null,2)+'\n');
});

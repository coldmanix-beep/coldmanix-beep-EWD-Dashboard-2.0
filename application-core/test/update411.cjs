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
const {files:profileFiles}=require('../scripts/fixtures-profile.cjs');
const orderFiles=profileFiles.map(([n,s])=>[n,s]);
test('0.4.10 → 0.4.11 Import, Viewer, Sortierung',async()=>{
const env=await environment();try{
const context=await env.launch('de-DE'),admin=context.pages()[0],root='Update411';
admin.setDefaultTimeout(7500);
const build=(day,ext)=>{let b=csv('KA_003',['JVA','JVA','JVA','SR'].map((a,i)=>values.order('SYN'+i,'SYNV'+i,{Rechnungsart:a}))).trim().split('\n');if(ext)b=b.map((r,i)=>{let v=r.split(';');v.splice(4,0,['Endrechnungsfrist/Turnus','zum Monatsende','FIX zum 31.12.','unendlich','zum Monatsende'][i]);return v.join(';')});return [name('KA_003',day),b.join('\n')+'\n']};
for(const [i,day] of ['2026-12-07','2026-12-14'].entries()){
await admin.goto(env.url((i?'':'previous/')+'01_ADMIN/Admin.html'));await prepare(admin,root,[build(day,i)]);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();await click(admin,'week-run','Version '+(i+1)+' automatisch veröffentlicht');}
for(const key of ['statusgruppen','geo','layout','performance']){await panel(admin,key);await admin.locator('#'+key+' h1').waitFor()}
const box=admin.locator('[data-run]').first();await box.waitFor();const btn=box.locator('th button');assert.equal(await btn.count(),16);
for(let i=0;i<16;i++){await btn.nth(i).click();await btn.nth(i).click();assert.equal(await box.locator('th').nth(i).getAttribute('aria-sort'),'descending')}
let nums=await box.locator('tbody tr td:nth-child(4)').evaluateAll(c=>c.map(x=>+x.dataset.sort));assert.ok(nums.length>3);
await btn.nth(3).click();nums=await box.locator('tbody tr td:nth-child(4)').evaluateAll(c=>c.map(x=>+x.dataset.sort));assert.deepEqual(nums,[...nums].sort((a,b)=>a-b));
const search=admin.locator('#import-performance input[type=search]').first();await search.fill('zzzzTest');assert.equal(await box.locator('tbody tr:visible').count(),0);await search.fill('');assert.equal(await box.locator('tbody tr:visible').count(),nums.length);assert.equal(await admin.locator('#performance-run-0').inputValue()===await admin.locator('#performance-run-1').inputValue(),false);await box.evaluate(el=>el.scrollLeft=0);
await admin.screenshot({path:'perf.png'});
const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#ka'));await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');await viewer.locator('#ka-nav a[href="#backlog"]').click();
await viewer.waitForTimeout(300);const text=await viewer.locator('#board').innerText();console.log(text.slice(0,800),env.errors);for(const term of ['Monatliche JVR','Jährliche JVR','Schlussrechnung','Turnus unendlich'])assert.ok(text.includes(term),term);
await viewer.getByText('Aufträge nach Abrechnungsturnus',{exact:true}).first().evaluate(n=>n.scrollIntoView({block:'center'}));
await viewer.screenshot({path:'kpi.png'});await details(viewer,'#ka-filter-panel>summary');await viewer.locator('#ka-group-1').selectOption('turnus');assert.equal(await viewer.locator('.multi-filter[data-dimension=turnus]').count(),1);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[])
const turn=viewer.locator('.multi-filter[data-dimension=turnus]');await turn.locator('summary').click();await turn.getByRole('checkbox',{name:'Monatliche JVR',exact:true}).check();assert.equal(await viewer.locator('[data-measure=count] strong').first().textContent(),'1');assert.ok((await viewer.locator('#board').innerText()).includes('Kein Turnusvergleich'));
}finally{await env.close()}
})

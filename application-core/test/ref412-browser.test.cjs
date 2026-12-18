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
test('0.4.12 REF_001 Vorschau, Versionen, Suche, Wiederöffnung',async()=>{
 const env=await environment();try{
 const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='Ref412';page.setDefaultTimeout(10000);
 const header='ProzessStatus_ID;Prozess-Status_FS;Kurzbezeichnung;Identkey;Prozess_ID;Prozess;ProzessGruppen_ID;Prozess-Gruppe;Tabellen-ID;Tabelle;Anfangsstatus;freigegeben;wartet_auf_extern;wartet_auf_intern;kritisch;Klärfall;verworfen;beendet_positiv;beendet_negativ;beendet;Beschreibung';
 const first='101;SYN-A;Kurz;A;11;Test;10;Team;12;Tabelle;False;False;True;False;True;True;False;False;False;False;"A;B\nC"';
 const second=first.replace('101','102').replace('SYN-A','SYN-B');
 async function open(){await page.goto(env.url('01_ADMIN/Admin.html'));await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'statusgruppen')}
 await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,[]);await open();
 async function preview(rows){await page.locator('#psref-file').setInputFiles({name:'REF_001.csv',mimeType:'text/csv',buffer:Buffer.from([header,...rows].join('\r\n'))});await click(page,'psref-preview','Referenz geprüft')}
 await preview([first]);await click(page,'psref-save','Prozessstatus gespeichert');await preview([first]);await click(page,'psref-save','Identischer Referenzstand');
 await preview([first,second]);await click(page,'psref-save','Prozessstatus gespeichert');await open();
 assert.equal(await page.locator('#psref-version option').count(),2);assert.equal(await page.locator('#psref-grid tbody tr').count(),2);
 await page.locator('#psref-search').fill('SYN-B');assert.equal(await page.locator('#psref-grid tbody tr').count(),1);
 await page.locator('#psref-flag').selectOption('Klärfall');await page.screenshot({path:'ref412.png'});
 await page.locator('#psref-version').selectOption({index:1});await click(page,'psref-load','Referenzstand angezeigt');assert.equal(await page.locator('#psref-grid tbody tr').count(),1);
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close()}
});

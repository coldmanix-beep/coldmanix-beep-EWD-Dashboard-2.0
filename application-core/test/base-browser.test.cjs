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
const{folders}=require('../scripts/fixtures-base.cjs');
test('0.4.8 BASE und laufende Quellen: ein Ordner, Late BASE, Versionen, Konflikte, Archiv und neue Abdeckung', {timeout:180000},async()=>{
 const env=await environment();try{
  const context=await env.launch('de-DE'),admin=context.pages()[0],root='Base048';await admin.goto(env.url('01_ADMIN/Admin.html'));
  await prepare(admin,root,folders.Laufend);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();
  await click(admin,'week-preview','Posteingang geprüft');assert.match(await admin.locator('#week-intake').textContent(),/Rechnungsregister|Bestandsstand|Planstand/);
  await click(admin,'week-run','Version 1 automatisch veröffentlicht');
  const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html'));await choose(viewer,root+'/04_RELEASE');await click(viewer,'folder','Freigaben geprüft');
  const go=async area=>{await viewer.evaluate(area=>location.hash=area,area);await viewer.locator('[data-measure="count"] strong').first().waitFor();};
  await go('output');assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'2');assert.match(await viewer.locator('[data-measure="volume"] strong').textContent(),/150,00/);
  assert.match(await viewer.locator('#board').textContent(),/Kein bestätigter BASE/);
  await prepare(admin,root,folders.BASE);await click(admin,'week-run','Version 2 automatisch veröffentlicht');
  await details(viewer,'.version-tools summary');await click(viewer,'refresh','Neue Freigabe verfügbar');await findOption(viewer,'versions',/^Version 2/);await click(viewer,'switch','Gewählte Version angezeigt');
  await go('output');assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'3');assert.match(await viewer.locator('[data-measure="volume"] strong').textContent(),/200,00/);assert.match(await viewer.locator('#board').textContent(),/BASE-Stichtag: 03.01.2028/);
  await prepare(admin,root,folders.Weiterer_Stand);await click(admin,'week-run','Version 3 automatisch veröffentlicht');
  await prepare(admin,root,folders.Spaeter_BASE);await click(admin,'week-run','Version 4 automatisch veröffentlicht');
  await prepare(admin,root,folders.Verspaetet_BASE);await click(admin,'week-run','Version 5 automatisch veröffentlicht');await click(admin,'week-run','Die aktuelle Freigabe ist bereits vorhanden');
  await prepare(admin,root,folders.Fehler);await click(admin,'week-run','Die aktuelle Freigabe ist bereits vorhanden');assert.match(await admin.locator('#week-notes').textContent(),/BASE|Dateiname/);
  await details(viewer,'.version-tools summary');await click(viewer,'refresh','Neue Freigabe verfügbar');await findOption(viewer,'versions',/^Version 5/);await click(viewer,'switch','Gewählte Version angezeigt');await go('output');
  assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'4');assert.match(await viewer.locator('[data-measure="volume"] strong').textContent(),/230,00/);assert.match(await viewer.locator('[data-measure="receivable"] strong').textContent(),/62,00/);
  for(const area of['backlog','booking','forecast']){await go(area);assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),area==='forecast'?'120':'2');assert.match(await viewer.locator('#board').textContent(),/BASE-Stichtag: 03.01.2028/);}
  await go('backlog');await viewer.locator('#ka-filter-panel').evaluate(el=>el.open=true);assert.equal(await viewer.locator('#ka-day option').count(),4);await viewer.locator('#ka-reset').click();
  await panel(admin,'data');assert.match(await admin.locator('#history').textContent(),/ewd-export|BASE-Ausgangsstand/);
  const files=await saved(admin,root);const latest=files.results.filter(([n])=>/^ka-view-[a-f0-9]{32}.json$/.test(n)).map(([,s])=>JSON.parse(s)).sort((a,b)=>b.generation-a.generation)[0];
  assert.equal(latest.kpi.cube.version,process.env.EWD_TEST_PROGRAM==='0.4.8'?3:4);assert.equal(latest.kpi.cube.sources.KA_001.coverage.completeness,'NOT_PROVEN');assert.doesNotMatch(JSON.stringify(latest),/\.csv|SYN-R1|SYN-V1|originalName/);
  if(snapshots){await fs.mkdir(snapshots,{recursive:true});await admin.screenshot({path:join(snapshots,'BASE-Data-Manager.png')});await viewer.screenshot({path:join(snapshots,'BASE-Abdeckung.png')});}
  const archived=await admin.evaluate(async root=>{const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root);const incoming=[];for await(const[n]of(await base.getDirectoryHandle('02_IMPORT')).entries())incoming.push(n);const archive=await base.getDirectoryHandle('06_ARCHIV');const names=[];const walk=async d=>{for await(const[n,h]of d.entries())if(h.kind==='directory')await walk(h);else names.push(n);};await walk(archive);return{incoming,names};},root);
  assert.equal(archived.incoming.length,2);assert.ok(archived.names.some(n=>n.includes('_BASE_')));
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});
test('Update 0.4.7 ohne Original-CSV erhält historische Releases, Regeln, Freeze und alle sechs KA-Bereiche',{timeout:150000,skip:!previous},async()=>{
 const env=await environment();try{
  const context=await env.launch('de-DE'),admin=context.pages()[0],root='Update048';await admin.goto(env.url('previous/01_ADMIN/Admin.html'));await prepare(admin,root,require('../scripts/fixtures-profile.cjs').files);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();await click(admin,'week-run','Version 1 automatisch veröffentlicht');
  await panel(admin,'analysis');await admin.locator('#plan-choice').selectOption('current');await click(admin,'calculate','Stichtage ausgewertet');await admin.locator('#freeze-title').fill('SYN-alt-047');await click(admin,'freeze-projection','Prognose eingefroren');await panel(admin,'release');await click(admin,'draft','Entwurf separat gespeichert');await click(admin,'publish','Version 2 veröffentlicht');
  const before=await saved(admin,root);
  await admin.goto(env.url('01_ADMIN/Admin.html'));await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await click(admin,'week-run','Version 3 automatisch veröffentlicht');await click(admin,'week-run','Die aktuelle Freigabe ist bereits vorhanden');
  const after=await saved(admin,root);for(const[name,text]of before.data)assert.deepEqual(after.data.find(([n])=>n===name),[name,text]);for(const[name,text]of before.results)assert.deepEqual(after.results.find(([n])=>n===name),[name,text]);
  const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html'));await choose(viewer,root+'/04_RELEASE');await click(viewer,'folder','Freigaben geprüft');
  for(const area of['overview','output','backlog','booking','forecast','projection']){await viewer.evaluate(area=>location.hash=area,area);await viewer.waitForTimeout(70);assert.ok((await viewer.locator('#board').textContent()).length>40);}
  assert.equal(await viewer.locator('#frozen-projection option').count(),1);
  await details(viewer,'.version-tools summary');await findOption(viewer,'versions',/^Version 2/);await click(viewer,'switch','Gewählte Version angezeigt');await viewer.evaluate(()=>location.hash='output');await viewer.locator('[data-measure="volume"] strong').waitFor();assert.match(await viewer.locator('[data-measure="volume"] strong').textContent(),/1\.800,00/);
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('0.4.8 Offline-Anleitung und schmale Kacheln: vollständige Werte und Beschriftungen bei Schriftvergrößerung',{timeout:60000},async()=>{
 const env=await environment();try{
  const context=await env.launch('de-DE'),page=context.pages()[0];await page.goto(env.url('START_HIER.html'));
  await page.getByRole('link',{name:'Anwenderprüfung 0.4.8 öffnen'}).click();assert.equal(await page.locator('ol>li').count(),8);
  await page.goto(env.url('04_RELEASE/Dashboard.html'));
  for(const size of [100,125,200]){
   await page.evaluate(size=>{
    document.documentElement.style.fontSize=size+'%';document.querySelector('#typography-stress')?.remove();
    const host=document.createElement('section');host.id='typography-stress';host.setAttribute('aria-label','Synthetische Schriftprüfung');
    host.innerHTML='<div class="ka-metric"><span>Sehr lange fachliche Kennzahlbeschriftung Kundenabrechnung</span><strong>123.456.789.012,34 €</strong></div><div class="bi-tile"><h2>Registriertes Widget mit ausführlicher Kennzahlbeschriftung</h2><div class="kpi-value">123.456.789.012,34 €</div></div><div class="metric"><span class="metric-label">Lange Administrationskennzahl</span><strong>123.456.789.012,34 €</strong></div>';
    for(const card of host.children){card.style.width='140px';card.style.boxSizing='border-box';card.style.height='auto';}
    document.body.append(host);
   },size);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const overflow=await page.locator('#typography-stress').evaluate(host=>[...host.children].flatMap(card=>{
    const box=card.getBoundingClientRect();return [...card.querySelectorAll('span,strong,h2,.kpi-value')].filter(n=>{
     const r=n.getBoundingClientRect();return r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1||n.scrollWidth>n.clientWidth+1;
    }).map(n=>n.textContent);
   }));assert.deepEqual(overflow,[],String(size)+'% Schrift: kein Überlauf');
   for(const text of await page.locator('#typography-stress strong,#typography-stress .kpi-value').allTextContents())assert.equal(text,'123.456.789.012,34 €');
  }
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

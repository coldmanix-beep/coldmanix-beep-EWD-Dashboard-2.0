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
test('0.4.10 ein Import Center, Admin→Viewer, Root nur 04_RELEASE, alle sechs Boards und echte Mehrfachauswahl',{timeout:240000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),admin=context.pages()[0],root='Usability049';await admin.goto(env.url('START_HIER.html'));await admin.getByRole('link',{name:'Anwenderprüfung 0.4.10 öffnen'}).click();assert.equal(await admin.locator('ol>li').count(),10);await admin.goto(env.url('01_ADMIN/Admin.html'));await prepare(admin,root,orderFiles);await choose(admin,root);
 await click(admin,'dashboard-root','Stammordner verbunden');assert.equal(await admin.locator('.nav-links a[href="#wochenlauf"]').count(),0);assert.equal(await admin.locator('.nav-links a[href="#import"]').count(),1);
 await panel(admin,'wochenlauf');assert.match(await admin.locator('#wochenlauf h1').textContent(),/Import Center/);await admin.locator('#archive-exclusive').check();await click(admin,'week-run','Version 1 automatisch veröffentlicht');await click(admin,'week-run','Die aktuelle KA-Freigabe ist bereits vorhanden');await details(admin,'#import-history-area>summary');assert.ok(await admin.locator('#batch-history option').count()>0);assert.equal(await admin.locator('#queue tbody tr').count(),profileFiles.length);await admin.locator('#file-status').selectOption('Übernommen');assert.ok(await admin.locator('#queue tbody tr').count()>0);
 const link=admin.getByRole('link',{name:'Anwenderdashboard öffnen'});assert.match(await link.getAttribute('href'),/Dashboard.html#ka$/);
 const popup=context.waitForEvent('page');await link.click();const viewer=await popup;await viewer.waitForLoadState();
 // The viewer must never enumerate or open private directories, including while validating a wrong root.
 await viewer.evaluate(()=>{window.privateAccess=[];const proto=FileSystemDirectoryHandle.prototype,original=proto.getDirectoryHandle;proto.getDirectoryHandle=function(name,...args){if(['03_DATA','02_IMPORT','06_ARCHIV','07_BACKUP'].includes(name)){window.privateAccess.push(name);throw Error('Privater Zugriff verboten');}return original.call(this,name,...args);};});
 await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');assert.match(await viewer.locator('#title').textContent(),/KA-Übersicht/);
 const nav=await viewer.locator('#ka-nav a').allTextContents();assert.deepEqual(nav.slice(0,6),['KA-Übersicht','Rechnungsoutput','Buchungsdaten fehlerhaft','Überfällige Abrechnungsaufträge','Abrechnungsforecast','Bestandsprognose']);
 const definitions=[];const captureDefinitions=async area=>{await viewer.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));definitions.push({area,items:await viewer.locator('#board .definition-help').evaluateAll(nodes=>nodes.map(node=>({title:node.querySelector('button').getAttribute('aria-label')?.replace(/^Erklärung: /,''),type:node.closest('th')?'Tabellenspalte':node.closest('.ka-metric')?'Kachel':'Widget',revision:'ka-definitions-0.4.10.1'}))) });};
 const go=async area=>{await viewer.locator('#ka-nav a[href="#'+area+'"]').click();await viewer.waitForTimeout(100);};
 await go('output');await details(viewer,'#ka-filter-panel>summary');
 const company=viewer.locator('.multi-filter[data-dimension=company]');await company.locator('summary').click();await company.getByRole('searchbox').fill('Beispielgesellschaft 1');
 await company.getByRole('checkbox',{name:'Beispielgesellschaft 1',exact:true}).check();
 assert.equal(await viewer.locator('[data-measure=count] strong').textContent(),'3');
 await viewer.locator('#ka-reset').click();await details(viewer,'#ka-filter-panel>summary');await viewer.locator('#ka-measure').selectOption('average');await viewer.locator('#ka-group-2').selectOption('version');
 assert.ok(await viewer.getByRole('heading',{name:/Ø Rechnungsbetrag nach Gesellschaft und Vertragsversion/}).count());
 for(const area of['overview','output','booking','backlog','forecast','projection']){
  await go(area);
  if(['booking','backlog','forecast'].includes(area))assert.ok(await viewer.getByRole('heading',{name:'Operativer Vergleich',exact:false}).count());
  await captureDefinitions(area);
  for(const size of[{width:1366,height:768},{width:1920,height:1080},{width:2560,height:1080},{width:3440,height:1440},{width:740,height:900}])for(const zoom of[100,125]){
   await viewer.setViewportSize(size);await viewer.evaluate(z=>document.body.style.zoom=String(z/100),zoom);await viewer.waitForTimeout(80);
   assert.ok(await viewer.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),area+' ohne Seitenüberbreite');
   const overflow=await viewer.locator('.ka-metric').evaluateAll(cards=>cards.flatMap(card=>{const box=card.getBoundingClientRect();return [...card.querySelectorAll(':scope>span,:scope>strong')].filter(n=>{const r=n.getBoundingClientRect();return r.right>box.right+1||r.left<box.left-1||n.scrollWidth>n.clientWidth+1;}).map(n=>n.textContent);}));assert.deepEqual(overflow,[],area+' Kacheln');
   if(snapshots&&size.width!==740){for(const plot of await viewer.locator('.bi-plot:visible').all()){await plot.scrollIntoViewIfNeeded();await plot.locator('canvas').first().waitFor();} await fs.mkdir(snapshots,{recursive:true});await viewer.screenshot({path:join(snapshots,area+'-'+size.width+'x'+size.height+'-'+zoom+'.png'),fullPage:true,animations:'disabled'});}
  }
 }
 await viewer.setViewportSize({width:1366,height:768});await viewer.evaluate(()=>document.body.style.zoom='1');await go('output');
 const explanation=viewer.locator('.ka-metric').filter({has:viewer.locator('[data-measure=p90]')});
 const firstHelp=viewer.locator('.ka-metric .definition-help button').first();const bounds=await firstHelp.locator('..').locator('..').boundingBox();await firstHelp.hover();await viewer.waitForTimeout(200);assert.equal(await viewer.locator('.definition-popover').count(),0);await viewer.waitForTimeout(350);assert.equal(await viewer.locator('.definition-popover').count(),1);const afterHover=await firstHelp.locator('..').locator('..').boundingBox();assert.equal(afterHover.width,bounds.width);assert.equal(afterHover.height,bounds.height);await viewer.mouse.move(0,0);await viewer.waitForTimeout(180);assert.equal(await viewer.locator('.definition-popover').count(),0);await firstHelp.focus();await viewer.keyboard.press('Enter');assert.equal(await firstHelp.getAttribute('aria-expanded'),'true');await viewer.keyboard.press('Escape');assert.equal(await viewer.locator('.definition-popover').count(),0);
 assert.equal(await viewer.locator('.ka-metric:not([data-help-ready=yes])').count(),0);
 await viewer.locator('.bi-plot').first().scrollIntoViewIfNeeded();await viewer.locator('.bi-plot').first().locator('canvas').first().waitFor();const hasCanvas=await viewer.locator('canvas').count();assert.ok(hasCanvas>0);await viewer.locator('.chart-inspector').first().locator('summary').click();assert.ok(await viewer.locator('.chart-inspector select').first().locator('option').count()>0);
 for(const area of ['overview','output','booking','backlog','forecast']){await viewer.evaluate(area=>location.hash='registry-'+area,area);await viewer.waitForTimeout(100);assert.ok(await viewer.locator('#board h2').count());await captureDefinitions('registry-'+area);}
 if(snapshots){await fs.writeFile(join(__dirname,'../../docs/P410_GERENDERTE_DEFINITIONEN.json'),JSON.stringify({program:'0.4.10',synthetic:true,areas:definitions},null,2)+'\n');}
 await go('output');assert.deepEqual(await viewer.evaluate(()=>window.privateAccess),[]);
 // Switching root must not leave the old same-profile data visible, even if the new folder is empty/wrong.
 await choose(viewer,'WrongRoot049');await click(viewer,'dashboard-root-read','04_RELEASE nicht lesbar');assert.match(await viewer.locator('#active').textContent(),/Noch keine Freigabe/);assert.equal(await viewer.locator('[data-measure=count]').count(),0);
 await viewer.evaluate(async()=>{const store=await navigator.storage.getDirectory(),root=await store.getDirectoryHandle('WrongRole049',{create:true}),folder=await root.getDirectoryHandle('04_RELEASE',{create:true}),w=await(await folder.getFileHandle('ewd-p2-ordner.json',{create:true})).createWritable();await w.write(JSON.stringify({format:'ewd-p2-folder-1',role:'workspace'}));await w.close();window.wrongRoleActive=true;const original=FileSystemDirectoryHandle.prototype.entries;FileSystemDirectoryHandle.prototype.entries=function(){if(window.wrongRoleActive&&this.name==='04_RELEASE'){window.privateAccess.push('wrong-role-enumerated');throw Error('Falscher Rollenordner darf nicht aufgelistet werden');}return original.call(this);};});
 await choose(viewer,'WrongRole049');await click(viewer,'dashboard-root-read','Wählen Sie den freigegebenen Ergebnisordner');assert.deepEqual(await viewer.evaluate(()=>window.privateAccess),[]);await viewer.evaluate(()=>window.wrongRoleActive=false);
 await choose(viewer,root+'/04_RELEASE');await click(viewer,'folder','Freigaben geprüft');assert.ok(await viewer.locator('[data-measure=count]').count()>0);
 await admin.evaluate(()=>location.hash='catalog');await admin.locator('#catalog h1').waitFor();await click(admin,'error-audit','Lokale Fehlerprüfung abgeschlossen');assert.match(await admin.locator('#error-catalog-version').textContent(),/2026-12-05/);const catalog=await admin.locator('#kpi-catalog tbody tr td:first-child').allTextContents();assert.ok(catalog.indexOf('KA-W040')<catalog.indexOf('KA-W020'));
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('0.4.10 gezielte Korrektur, Hashbindung, Archiv, Rückfallsperre und leere Regel-Neuberechnung',{timeout:150000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),admin=context.pages()[0],root='Correction049';await admin.goto(env.url('01_ADMIN/Admin.html'));const{groups}=require('../scripts/fixtures-usability.cjs');await prepare(admin,root,groups[0]);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();await click(admin,'week-run','Version 1 automatisch veröffentlicht');
 const initial=await saved(admin,root);let changed=groups[0][1];changed=[changed[0],changed[1].replace('fehlende Messwerte','Sonstige')];await prepare(admin,root,[changed]);await click(admin,'week-run','Die aktuelle KA-Freigabe ist bereits vorhanden');
 await click(admin,'week-conflicts','Konfliktvorschau geprüft');assert.match(await admin.locator('#week-correction-proof').textContent(),/Original-SHA-256.*Vorgänger/);await click(admin,'week-correction-run','Bestätigen Sie');
 await admin.locator('#week-correction-confirm').check();await click(admin,'week-correction-run','Version 2 automatisch veröffentlicht');
 const after=await saved(admin,root);for(const[name,text]of initial.data.filter(([n])=>/^ka-index-|^ka-part-/.test(n)))assert.deepEqual(after.data.find(([n])=>n===name),[name,text]);
 await panel(admin,'data');await click(admin,'refresh','Versionsliste geprüft');await admin.locator('#release').evaluate(node=>node.parentElement.open=true);await findOption(admin,'versions',/^Version 1/);
 await admin.locator('#rollback-reason').fill('SYN Prüfung eines früheren Stands');await admin.locator('#rollback-confirm').check();await click(admin,'rollback','Rückfall als Version 3');
 await panel(admin,'wochenlauf');await click(admin,'week-run','Nach einem Rückfall');
 await panel(admin,'data');await admin.locator('#release').evaluate(node=>node.parentElement.open=true);await admin.locator('#rollback-resolution').fill('SYN korrigierte Quelle und Ursache geprüft');await admin.locator('#rollback-resolved').check();await panel(admin,'wochenlauf');await click(admin,'week-run','Version 4 automatisch veröffentlicht');await click(admin,'week-run','Die aktuelle KA-Freigabe ist bereits vorhanden');
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});
test('0.4.10 Fehlergruppen-Union, endliche Vertragsenden, Mehrjahressortierung, Vergleich und Diagramm-Drilldown',{timeout:150000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),admin=context.pages()[0],root='Analysis049';const fixture=require('../scripts/fixtures-usability.cjs');await admin.goto(env.url('01_ADMIN/Admin.html'));await prepare(admin,root,fixture.files);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await click(admin,'week-run','Version 1 automatisch veröffentlicht');
 const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#booking'));await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');await details(viewer,'#ka-filter-panel>summary');
 const errors=viewer.locator('.multi-filter[data-dimension=error]');await errors.locator('summary').click();await errors.getByRole('checkbox',{name:/Stromsteuer fehlt/}).check();await errors.getByRole('checkbox',{name:/Wirkarbeit fehlt/}).check();assert.equal(await viewer.locator('[data-measure=count] strong').first().textContent(),'2');assert.match(await viewer.locator('#board').textContent(),/Fehlergruppen überlappen/);
 await viewer.locator('#ka-reset').click();await viewer.locator('#ka-nav a[href="#forecast"]').click();assert.equal(await viewer.locator('[data-measure=termination] strong').first().textContent(),'5');assert.equal(await viewer.locator('[data-measure=activeWeight] strong').textContent(),'19');await details(viewer,'#ka-filter-panel>summary');await viewer.locator('#ka-month').selectOption('2028-02');assert.equal(await viewer.locator('[data-measure=activeWeight] strong').textContent(),'19');await viewer.locator('#ka-month').selectOption('');await viewer.locator('#ka-compare-mode').selectOption('week');assert.match(await viewer.locator('#board').textContent(),/gleicher Zielzeitraum/);
 await viewer.locator('#ka-nav a[href="#backlog"]').click();await details(viewer,'#ka-filter-panel>summary');await viewer.locator('#ka-group-1').selectOption('plan');const grouping=viewer.getByRole('heading',{name:/Überfällige Abrechnungsaufträge nach Planmonat/}).locator('..');const options=await grouping.locator('.chart-inspector select').locator('option').allTextContents();assert.ok(options.indexOf('Dezember 2027')<options.indexOf('Januar 2028'));
 await viewer.locator('#ka-compare-mode').selectOption('month');assert.match(await viewer.locator('#board').textContent(),/27.12.2027/);
 const inspector=viewer.getByRole('heading',{name:/Überfällige Abrechnungsaufträge nach Planmonat/}).locator('..').locator('.chart-inspector');await inspector.locator('summary').click();await inspector.locator('select').selectOption({label:'Dezember 2027'});await inspector.getByRole('button',{name:'Sichtbare Kategorie übernehmen'}).click();assert.match(await viewer.locator('.ka-selection').textContent(),/Dezember 2027/);
 if(snapshots){await viewer.evaluate(()=>location.hash='output');await viewer.waitForTimeout(100);for(const [pattern,file] of [[/Forderungs- und Guthabenvolumen je Gesellschaft/,'Finanzvergleich-lange-Namen.png'],[/Latenztrend je KW/,'Latenztrend.png']]){const card=viewer.getByRole('heading',{name:pattern}).locator('..');await card.scrollIntoViewIfNeeded();await card.locator('canvas').first().waitFor();await card.screenshot({path:join(snapshots,file),animations:'disabled'});}}
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('0.4.9→0.4.10: unveränderte Altdateien, Freeze, leere Veröffentlichung und bewusste alte Freigabe ohne Original-CSV',{timeout:150000,skip:!previous},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),admin=context.pages()[0],root='Update049';await admin.goto(env.url('previous/01_ADMIN/Admin.html'));await prepare(admin,root,profileFiles);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();await click(admin,'week-run','Version 1 automatisch veröffentlicht');
 await panel(admin,'analysis');await admin.locator('#plan-choice').selectOption('current');await click(admin,'calculate','Stichtage ausgewertet');await admin.locator('#freeze-title').fill('SYN Freeze vor Update');await click(admin,'freeze-projection','Prognose eingefroren');await panel(admin,'wochenlauf');await click(admin,'week-run','Version 2 automatisch veröffentlicht');const before=await saved(admin,root);
 await admin.goto(env.url('01_ADMIN/Admin.html'));await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await click(admin,'week-run','Version 3 automatisch veröffentlicht');await click(admin,'week-run','Die aktuelle KA-Freigabe ist bereits vorhanden');const after=await saved(admin,root);
 for(const[n,text]of before.data)assert.deepEqual(after.data.find(([name])=>name===n),[n,text]);for(const[n,text]of before.results)assert.deepEqual(after.results.find(([name])=>name===n),[n,text]);
 const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#ka'));await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');await details(viewer,'.version-tools>summary');await findOption(viewer,'versions',/^Version 2/);await click(viewer,'switch','Gewählte Version angezeigt');await viewer.locator('#ka-nav a[href="#output"]').click();assert.match(await viewer.locator('[data-measure=volume] strong').textContent(),/1\.800,00/);await viewer.locator('#ka-nav a[href="#projection"]').click();await viewer.locator('#frozen-projection').waitFor();assert.equal(await viewer.locator('#frozen-projection option').count(),1);
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});
test('Synthetischer Dateiausnahmeweg nutzt dieselbe Engine ohne Ordnerzugriff und liefert ein geprüftes Viewerpaket',{timeout:90000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),admin=context.pages()[0];await admin.goto(env.url('01_ADMIN/Admin.html'));await click(admin,'memory','Test im Fenster geöffnet');await panel(admin,'wochenlauf');const input=admin.locator('#files');await input.evaluate(node=>{for(let p=node.closest('details');p;p=p.parentElement?.closest('details'))p.open=true;});
 const{groups}=require('../scripts/fixtures-usability.cjs');await input.setInputFiles(groups[0].map(([name,text])=>({name,mimeType:'text/csv',buffer:Buffer.from(text)})));await click(admin,'week-file-run','Version 1 automatisch veröffentlicht');await panel(admin,'data');const downloaded=await download(admin,'manual');const path=await downloaded.path();const raw=JSON.parse(await fs.readFile(path,'utf8'));assert.equal(raw.format,'ewd-ka-view-package-1');
 const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html'));await viewer.locator('#package').evaluate(node=>node.closest('details').open=true);await viewer.locator('#package').setInputFiles(path);await status(viewer,'Geprüftes Ergebnispaket geöffnet');assert.ok(await viewer.locator('[data-measure=count]').count()>0);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('Worker-Abbruch im gemeinsamen Lauf erhält letzte Freigabe und Original, Wiederanlauf übernimmt exakt einmal',{timeout:150000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),admin=context.pages()[0],root='Abort049';await admin.goto(env.url('01_ADMIN/Admin.html'));await prepare(admin,root,[require('../scripts/fixtures-usability.cjs').groups[0][0]]);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();await click(admin,'week-run','Version 1 automatisch veröffentlicht');
 const large=csv('KA_003',Array.from({length:65000},(_,i)=>values.order('SYN-A'+i,'SYN-V'+i,{Fehlergrund:'fehlende Messwerte'})));await prepare(admin,root,[[name('KA_003','2028-01-03'),large]]);
 await admin.locator('#week-run').click();await admin.waitForFunction(()=>!document.querySelector('#week-cancel').disabled);await admin.locator('#week-cancel').click();await status(admin,'Abbruch bestätigt');
 let state=await saved(admin,root);assert.equal(state.results.filter(([n])=>n.endsWith('.ok.json')).length,1);
 assert.equal(await admin.evaluate(async root=>{const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root);return(await(await base.getDirectoryHandle('02_IMPORT')).getFileHandle('KA_003_UEBERFAELLIGE_ABRECHNUNGSAUFTRAEGE_2028-01-03.csv').then(h=>h.getFile())).size;},root),Buffer.byteLength(large));
 await click(admin,'week-run','Version 2 automatisch veröffentlicht');await click(admin,'week-run','Die aktuelle KA-Freigabe ist bereits vorhanden');state=await saved(admin,root);assert.equal(state.results.filter(([n])=>n.endsWith('.ok.json')).length,2);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('Langsame echte Browser-Dateioperationen mit künstlicher Pause: Navigation, Abbruch, dauerhafte Messungen und Wiederanlauf',{timeout:180000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),admin=context.pages()[0],root='SlowIO0410';await admin.goto(env.url('01_ADMIN/Admin.html'));await prepare(admin,root,require('../scripts/fixtures-usability.cjs').groups[0]);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');
 await admin.evaluate(()=>{window.delayed=false;window.pauseMetadata=true;const original=FileSystemFileHandle.prototype.getFile;FileSystemFileHandle.prototype.getFile=async function(){if(window.pauseMetadata&&this.name.startsWith('KA_')){window.delayed=true;await new Promise(resolve=>window.releaseMetadata=resolve);}return original.call(this);};});
 await panel(admin,'wochenlauf');await admin.locator('#week-run').click();await admin.waitForFunction(()=>window.delayed);await panel(admin,'cockpit');assert.equal(await admin.locator('#week-run').isDisabled(),true);await panel(admin,'performance');await admin.waitForFunction(()=>document.querySelector('#global-import').textContent.includes('Warte auf Dateizugriff'));assert.ok(await admin.locator('#performance-run-0 option').count()>1);assert.ok(await admin.locator('#import-performance').textContent().then(t=>t.includes('läuft')));
 await admin.getByRole('button',{name:'Import bewusst abbrechen'}).click();await admin.waitForFunction(()=>document.querySelector('#global-import').textContent.includes('Abbruch angefordert'));await admin.evaluate(()=>{window.pauseMetadata=false;window.releaseMetadata();});await status(admin,'Abbruch bestätigt');
 const afterAbort=await saved(admin,root);assert.equal(afterAbort.results.filter(([n])=>n.endsWith('.ok.json')).length,0);let proofs=afterAbort.data.filter(([n])=>/^ka-performance-.*-end\.json$/.test(n)).map(([,s])=>JSON.parse(JSON.parse(s).payload));assert.equal(proofs.length,1);assert.equal(proofs[0].status,'Abgebrochen');assert.ok(proofs[0].phases.some(p=>p.maxIoMs>100));assert.ok(proofs[0].phases.some(p=>p.operations>0));
 await panel(admin,'wochenlauf');await click(admin,'week-run','Version 1 automatisch veröffentlicht');assert.ok(await admin.locator('#week-intake').textContent().then(t=>!t.includes('In der Warteschlange')));const state=await saved(admin,root);proofs=state.data.filter(([n])=>/^ka-performance-.*-end\.json$/.test(n)).map(([,s])=>JSON.parse(JSON.parse(s).payload));assert.equal(proofs.length,2);const success=proofs.find(p=>p.status==='PASS'||p.status==='WARN');assert.ok(success);assert.ok(success.phases.reduce((n,p)=>n+p.readBytes,0)>0);assert.ok(success.phases.reduce((n,p)=>n+p.writtenBytes,0)>0);assert.ok(success.phases.some(p=>p.workerMs>0));
 await admin.reload();await panel(admin,'cockpit');await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'performance');assert.equal(await admin.locator('#performance-run-0 option').count(),3);await admin.locator('#performance-run-0').selectOption(success.id);await admin.locator('#performance-run-1').selectOption(proofs.find(p=>p.status==='Abgebrochen').id);assert.match(await admin.locator('#import-performance').textContent(),/Differenz B − A/);
 await panel(admin,'wochenlauf');await click(admin,'week-run','Die aktuelle KA-Freigabe ist bereits vorhanden');assert.equal((await saved(admin,root)).results.filter(([n])=>n.endsWith('.ok.json')).length,1);assert.deepEqual(env.errors,[]);
 }finally{await env.close();}
});

test('Nicht sofort abbrechbares Lesen, Schreiben, Close und Archiv-Close: sichere Bestätigung, Originalerhalt und Wiederanlauf',{timeout:240000},async()=>{
 for(const boundary of ['read','write','close','archive-close']){
 const env=await environment();try{
 const context=await env.launch('de-DE'),page=context.pages()[0],root='Boundary0410-'+boundary;await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,[require('../scripts/fixtures-usability.cjs').groups[0][0]]);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');await page.locator('#archive-exclusive').check();await click(page,'week-run','Version 1 automatisch veröffentlicht');
 const filename=name('KA_003','2028-01-10'),text=csv('KA_003',[values.order('SYN-BOUNDARY-A','SYN-BOUNDARY-V',{Fehlergrund:'TK: Messwerte fehlen'})]);await prepare(page,root,[[filename,text]]);
 await page.evaluate(({boundary,filename})=>{window.paused=false;const pause=async key=>{if(key===boundary&&!window.paused){window.paused=true;await new Promise(r=>window.releaseBoundary=r);}};const read=File.prototype.arrayBuffer;File.prototype.arrayBuffer=async function(){if(this.name===filename)await pause('read');return read.call(this);};const create=FileSystemFileHandle.prototype.createWritable;FileSystemFileHandle.prototype.createWritable=async function(...args){const stream=await create.apply(this,args),name=this.name,write=stream.write.bind(stream),close=stream.close.bind(stream);stream.write=async(...values)=>{if(name.startsWith('ka-part-'))await pause('write');return write(...values);};stream.close=async()=>{if(name.startsWith('ka-part-'))await pause('close');if(name===filename)await pause('archive-close');return close();};return stream;};},{boundary,filename});
 await page.locator('#week-run').click();await page.waitForFunction(()=>window.paused);await page.locator('#week-cancel').click();await page.waitForFunction(()=>document.querySelector('#week-progress-label').textContent.includes('Abbruch angefordert'));await page.evaluate(()=>window.releaseBoundary());await status(page,'Abbruch bestätigt');const stopped=await saved(page,root);assert.equal(stopped.results.filter(([n])=>n.endsWith('.ok.json')).length,1,boundary+' last release preserved');
 const sourceSize=await page.evaluate(async({root,filename})=>{const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root),source=await base.getDirectoryHandle('02_IMPORT');return(await(await source.getFileHandle(filename)).getFile()).size;},{root,filename});assert.equal(sourceSize,Buffer.byteLength(text));await click(page,'week-run','Version 2 automatisch veröffentlicht');await click(page,'week-run','Die aktuelle KA-Freigabe ist bereits vorhanden');assert.equal((await saved(page,root)).results.filter(([n])=>n.endsWith('.ok.json')).length,2,boundary+' no duplicate release');assert.deepEqual(env.errors,[]);
 }finally{await env.close();}
 }
});

test('Gerenderte Milliardenachsen und exakte Centwerte bei langen Gesellschaftsnamen und dynamischer Breite',{timeout:120000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),page=context.pages()[0],root='BigFinance0410';await page.goto(env.url('01_ADMIN/Admin.html'));const invoices=[values.invoice('SYN-BIG-R1','SYN-BIG-A1','SYN-BIG-V1','03.01.2028',{RECHNUNGSSTATUS:'Gebucht',EXPORT_TYP:'BASE',RECHNUNGSART:'JVA',BIS:'01.01.2028',LIEFERANT:'Synthetische Energiegesellschaft mit vollständig ausgeschriebener langer Bezeichnung Nord',RESTBETRAG:'-3.456.789.012,34',GESAMTRECHNUNG:'4.567.890.123,45','Gutschrift/Forderung':'Forderung'}),values.invoice('SYN-BIG-R2','SYN-BIG-A2','SYN-BIG-V2','04.01.2028',{RECHNUNGSSTATUS:'Gebucht',EXPORT_TYP:'BASE',RECHNUNGSART:'SR',BIS:'01.01.2028',LIEFERANT:'Synthetische Energiegesellschaft mit vollständig ausgeschriebener langer Bezeichnung Süd',RESTBETRAG:'987.654.321,09',GESAMTRECHNUNG:'1.234.567.890,12','Gutschrift/Forderung':'Guthaben'})];await prepare(page,root,[[name('KA_001','2028-01-10'),csv('KA_001',invoices)]]);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');await click(page,'week-run','Version 1 automatisch veröffentlicht');
 const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');const chart=viewer.getByRole('heading',{name:/Forderungs- und Guthabenvolumen je Gesellschaft/}).locator('..');
 for(const width of[1366,3440,740,1920]){await viewer.setViewportSize({width,height:1080});await chart.scrollIntoViewIfNeeded();await chart.locator('canvas').first().waitFor();await viewer.waitForTimeout(100);assert.ok(await viewer.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));}
 await chart.locator('.chart-inspector summary').click();await chart.locator('.chart-inspector select').selectOption({index:0});assert.match(await chart.locator('.chart-inspector output').textContent(),/3\.456\.789\.012,34/);if(snapshots)await chart.screenshot({path:join(snapshots,'Finanzvergleich-Milliarden-exakte-Cent.png'),animations:'disabled'});assert.deepEqual(env.errors,[]);
 }finally{await env.close();}
});

test('Schwebende Erklärung bleibt bei 125 % CSS-Zoom und schmalem Viewport vollständig im Fenster',{timeout:90000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),page=context.pages()[0],root='Tooltip0410';await page.goto(env.url('01_ADMIN/Admin.html'));await prepare(page,root,require('../scripts/fixtures-usability.cjs').groups[0]);await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');await click(page,'week-run','Version 1 automatisch veröffentlicht');const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
 for(const width of[740,1366,3440]){await viewer.setViewportSize({width,height:768});await viewer.evaluate(()=>document.body.style.zoom='1.25');await viewer.waitForTimeout(120);const buttons=viewer.locator('.ka-metrics').first().locator('.definition-help button');const index=await buttons.evaluateAll(nodes=>nodes.reduce((best,n,i)=>n.getBoundingClientRect().right>nodes[best].getBoundingClientRect().right?i:best,0));await buttons.nth(index).click();const popup=viewer.locator('.definition-popover');await popup.waitFor();const bounds=await popup.boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=769,JSON.stringify({width,bounds}));if(snapshots)await viewer.screenshot({path:join(snapshots,'Popover-'+width+'-125.png'),animations:'disabled'});await viewer.keyboard.press('Escape');assert.equal(await popup.count(),0);}
 assert.deepEqual(env.errors,[]);
 }finally{await env.close();}
});

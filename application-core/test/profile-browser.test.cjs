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
  else if(id==='analysis'){await page.locator('.nav-links a[href="#einstellungen"]').click();await page.locator('#einstellungen a[href="#analysis"]').click();}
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
async function facet(page, dimension, values) {
 const box=page.locator('.multi-filter[data-dimension="'+dimension+'"]');
 if(!await box.count())return page.locator('#ka-filter-'+dimension).selectOption(values);
 await box.evaluate(node=>node.open=true);await box.getByRole('button',{name:'Auswahl löschen'}).click();
 for(const value of values){await box.evaluate(node=>node.open=true);await box.getByRole('checkbox',{name:value,exact:true}).check();}
}
async function checkMetricBounds(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const overflow = await page.evaluate(() => [...document.querySelectorAll('.ka-metric, .bi-tile, .metric')].flatMap(card => {
    if (!card.getBoundingClientRect().width) return [];
    const box = card.getBoundingClientRect();
    return [...card.querySelectorAll('strong, .metric-label, h2, .kpi-value')].flatMap(text => {
      const r = text.getBoundingClientRect();
      return r.width && (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1 || text.scrollWidth > text.clientWidth + 1) ? [text.textContent] : [];
    });
  }));
  assert.deepEqual(overflow, [], 'Beschriftungen und Werte müssen innerhalb ihrer Kacheln bleiben');
}
test(previous?'Altversionsupdate, leere Quelle, alle sechs Boards, Kombinationen, Historie und Wiederanlauf':'Aktuelle Version: leere Quelle, alle sechs Boards, Kombinationen, Historie und Wiederanlauf', {timeout:240000},async()=>{
 const env=await environment(),{files}=require('../scripts/fixtures-profile.cjs');
 try{
  const context=await env.launch('de-DE'),admin=context.pages()[0],root='Profil047';
  await admin.goto(env.url('START_HIER.html'));
  await admin.getByRole('link',{name:'Anwenderprüfung 0.4.7 öffnen'}).click();
  assert.match(await admin.title(),/0.4.7/);assert.equal(await admin.locator('ol > li').count(),8);
  await admin.goto(env.url(previous?'previous/01_ADMIN/Admin.html':'01_ADMIN/Admin.html'));
  await prepare(admin,root,[...files,[name('KA_003','2028-01-05'),files.find(([n])=>n===name('KA_003','2028-01-03'))[1]]]);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');
  await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();await click(admin,'week-run','Version 1 automatisch veröffentlicht');
  const baseline=await saved(admin,root);assert.ok(baseline.data.some(([n])=>n.startsWith('ka-part-')));
  await admin.goto(env.url('01_ADMIN/Admin.html'));await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');
  await panel(admin,'wochenlauf');await click(admin,'week-run',previous?'Version 2 automatisch veröffentlicht':'Die aktuelle Freigabe ist bereits vorhanden');
  const upgraded=await saved(admin,root);
  for(const[name,text]of baseline.data.filter(([n])=>/^ka-(index|part|finance|freeze)-/.test(n)))assert.deepEqual(upgraded.data.find(([n])=>n===name),[name,text]);
  for(const[name,text]of baseline.results)assert.deepEqual(upgraded.results.find(([n])=>n===name),[name,text]);
  assert.ok(upgraded.data.some(([n])=>n==='ka-domain-047.json'));
  await click(admin,'week-run','Die aktuelle Freigabe ist bereits vorhanden');
  await panel(admin,'analysis');
  for(const[field,value]of Object.entries({month:'01.2028',cases:'240',minutes:'15',hoursPerFte:'120',availableFte:'0.25',arrivals:'2',departures:'3'}))await admin.locator('#staff-'+field).fill(value);
  await admin.locator('#staff-risk-weeks').fill('2');await admin.locator('#staff-risk-cases').fill('2');
  await admin.locator('#plan-choice').selectOption('current');await click(admin,'staff-save','Szenario gespeichert');
  await click(admin,'calculate','Stichtage ausgewertet');await admin.locator('#freeze-title').fill('PRIVATE Beleg');await click(admin,'freeze-projection','Prognose eingefroren');
  const frozen=await saved(admin,root),freezeFile=frozen.data.find(([n])=>n.startsWith('ka-freeze-'));
  const evidence=await require('../dist/ka/test/ledger.cjs').unseal(freezeFile[1]);
  assert.equal(evidence.private.openEnd,true);assert.equal(evidence.private.profile,'ka-0.4.7-finance-v2');assert.equal(evidence.private.financeDefinition.version,2);
  if(['0.4.9','0.4.10','0.5.0','0.5.1','0.5.2','0.5.3'].includes(process.env.EWD_TEST_PROGRAM)){await panel(admin,'wochenlauf');await click(admin,'week-run',previous?'Version 3 automatisch veröffentlicht':'Version 2 automatisch veröffentlicht');}else{await panel(admin,'release');await click(admin,'draft','Entwurf separat gespeichert');await click(admin,'publish','Version 3 veröffentlicht');}
  const coldStart=performance.now();
  const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html'));await choose(viewer,root+'/04_RELEASE');await click(viewer,'folder','Freigaben geprüft');
  const go=async board=>{await viewer.evaluate(board=>location.hash=board,board);await viewer.locator('#title').filter({hasText:board==='overview'?'KA-Übersicht':board==='projection'?'Bestandsprognose':board==='output'?'Rechnungsoutput':board==='backlog'?'Überfällige':board==='booking'?'Buchungsdaten':'Abrechnungsforecast'}).waitFor();};
  const coldMs=performance.now()-coldStart;
  await go('output');
  await viewer.locator('#ka-filter-panel').evaluate(el=>el.open=true);
  assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'18');
  assert.equal(await viewer.locator('[data-measure="contracts"] strong').textContent(),'7');
  assert.match(await viewer.locator('[data-measure="volume"] strong').textContent(),/1\.800,00/);
  assert.equal(await viewer.locator('#ka-filter-company option').count(),6);
  assert.deepEqual(await viewer.locator('#ka-year option').allTextContents(),['Alle verfügbaren','2028']);
  assert.equal(await viewer.locator('#ka-day option').count(),3);
  await facet(viewer,'company',['Beispielgesellschaft 1','Beispielgesellschaft 3']);
  await facet(viewer,'sector',['Strom']);
  assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'6');
  assert.equal(await viewer.locator('[data-measure="contracts"] strong').textContent(),'5');
  assert.match(await viewer.locator('[data-measure="volume"] strong').textContent(),/600,00/);
  await viewer.locator('#ka-group-2').selectOption('version');
  assert.match(await viewer.locator('#board').textContent(),/Gruppierung: Gesellschaft und Vertragsversion/);
  await viewer.locator('#ka-reset').click();
  await go('backlog');await viewer.locator('#ka-filter-panel').evaluate(el=>el.open=true);assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'12');
  assert.equal(await viewer.locator('#ka-compare option').count(),4);
  await viewer.locator('#ka-compare').selectOption('2028-01-03');assert.match(await viewer.locator('#board').textContent(),/Neue Quellschlüssel/);
  await facet(viewer,'sector',['Dienstleistung']);assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'4');
  await viewer.locator('#ka-reset').click();
  await viewer.locator('#ka-filter-panel').evaluate(el=>el.open=true);
  await viewer.locator('#ka-day').selectOption('2028-01-03');await viewer.locator('#ka-grain').selectOption('week');
  assert.ok(!(await viewer.locator('#ka-day option').evaluateAll(options=>options.map(o=>o.value))).includes('2028-01-03'));
  assert.equal(await viewer.locator('#ka-day').inputValue(),'');assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'12');
  await viewer.locator('#ka-reset').click();
  await go('booking');assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'6');assert.equal(await viewer.locator('[data-measure="errorStatus"] strong').textContent(),'2');
  await go('forecast');await viewer.locator('#ka-filter-panel').evaluate(el=>el.open=true);assert.equal(await viewer.locator('#ka-filter-company').count(),0);assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'91');assert.equal(await viewer.locator('[data-measure="weight"] strong').textContent(),'14');
  await facet(viewer,'sector',['Strom']);assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'84');assert.equal(await viewer.locator('[data-measure="weight"] strong').textContent(),'7');await viewer.locator('#ka-reset').click();
  await go('output');
  await viewer.locator('#ka-filter-company').waitFor({state:'attached'});
  const measured=await viewer.evaluate(async()=>{
    const times=[];
    for(let i=0;i<30;i++){
      const start=performance.now(),control=document.querySelector('#ka-filter-company');
      [...control.options].forEach((option,index)=>option.selected=index===i%6);
      control.dispatchEvent(new Event('change',{bubbles:true}));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      times.push(performance.now()-start);
    }
    return times.sort((a,b)=>a-b);
  });
  await viewer.locator('#ka-filter-panel').evaluate(el=>el.open=true);await viewer.locator('#ka-reset').click();
  const perf={program:process.env.EWD_TEST_PROGRAM ?? '0.4.7',browser:await context.browser().version(),mode:'Linux Chromium, Loopback-Testhost, OPFS-Ordnerdialog-Ersatz, synthetische Daten',coldOpenMs:coldMs,filter:{samples:measured.length,medianMs:measured[15],p95Ms:measured[28]},releaseBytes:Math.max(...(await saved(admin,root)).results.filter(([name])=>/^ka-view-[a-f0-9]{32}.json$/.test(name)).map(([,text])=>Buffer.byteLength(text)))};
  await fs.writeFile(join(__dirname,'../../docs/' + reportPrefix + '_BROWSER_PERFORMANCE.json'),JSON.stringify(perf,null,2)+'\n');
  for(const board of ['overview','output','backlog','booking','forecast','projection']){
   await go(board);
   await viewer.locator('#ka-filter-panel').evaluateAll(nodes=>nodes.forEach(el=>el.open=false));
   for(const size of [{width:1366,height:768},{width:1920,height:1080}])for(const zoom of [1,1.25]){
    await viewer.setViewportSize(size);await viewer.evaluate(z=>document.body.style.zoom=String(z),zoom);await viewer.waitForTimeout(150);
    assert.ok(await viewer.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),board+' overflow');
    await checkMetricBounds(viewer);
    if(snapshots){await fs.mkdir(snapshots,{recursive:true});await viewer.screenshot({path:join(snapshots,board+'-'+size.width+'x'+size.height+'-'+Math.round(zoom*100)+'.png'),animations:'disabled'});}
   }
  }
  await go('output');
  await viewer.waitForFunction(()=>document.querySelector('[data-measure="count"] strong')?.textContent.trim()==='18');
  const typography=await viewer.evaluate(()=>[...document.querySelectorAll('.ka-metric strong')].map(node=>{const before=node.textContent;node.textContent='123.456.789.012,34 €';return before;}));
  await checkMetricBounds(viewer);
  assert.equal(await viewer.locator('.ka-metric strong').first().textContent(),'123.456.789.012,34 €');
  await viewer.evaluate(original=>document.querySelectorAll('.ka-metric strong').forEach((node,index)=>node.textContent=original[index]),typography);
  await go('projection');assert.ok(await viewer.locator('#frozen-projection option').count());assert.doesNotMatch(await viewer.locator('#board').textContent(),/PRIVATE Beleg/);
  assert.deepEqual(env.external,[]);assert.deepEqual(env.errors,[]);
  if(previous){
   await viewer.evaluate(()=>document.body.style.zoom='1');await details(viewer,'.version-tools summary');await findOption(viewer,'versions',/^Version 1/);await click(viewer,'switch','Gewählte Version angezeigt');await viewer.evaluate(()=>location.hash='output');
   assert.equal(await viewer.locator('#ka-filter-company').count(),0);assert.match(await viewer.locator('#active').textContent(),/Version 1/);
  }
 }finally{await env.close();}
});

test('0.4.7: Drei Jahre Historie als geprüftes großes Freigabepaket im Browser', {timeout:180000,skip:!process.env.EWD_P47_LARGE},async()=>{
 const env=await environment();try{
  const context=await env.launch('de-DE'),viewer=context.pages()[0];await viewer.goto(env.url('04_RELEASE/Dashboard.html'));await details(viewer,'.version-tools summary');
  const start=performance.now();await viewer.locator('#package').setInputFiles((process.env.EWD_LARGE_PACKAGE ?? '/tmp/ewd47-large-package.json'));await status(viewer,'Geprüftes Ergebnispaket geöffnet');
  await viewer.evaluate(()=>location.hash='backlog');await viewer.locator('[data-measure="count"] strong').waitFor();
  assert.equal(await viewer.locator('[data-measure="count"] strong').textContent(),'1.000');assert.equal(await viewer.locator('[data-measure="contracts"] strong').textContent(),'600');
  const coldMs=performance.now()-start;
  const warm=[];
  for(let i=0;i<6;i++){
    await viewer.evaluate(()=>location.hash='overview');await viewer.locator('#title').filter({hasText:'KA-Übersicht'}).waitFor();
    const started=performance.now();await viewer.evaluate(()=>location.hash='backlog');await viewer.locator('[data-measure="count"] strong').waitFor();
    await viewer.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));warm.push(performance.now()-started);
  }
  warm.sort((a,b)=>a-b);
  const durations=await viewer.evaluate(async()=>{
   const times=[];for(let i=0;i<24;i++){
    const started=performance.now(),control=document.querySelector('#ka-filter-company');[...control.options].forEach((option,index)=>option.selected=index===i%8);
    control.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));times.push(performance.now()-started);
    if(document.querySelector('[data-measure="count"] strong').textContent!=='125')throw Error('Großer Filter-Sollwert falsch');
   }return times.sort((a,b)=>a-b);
  });
  const report={program:process.env.EWD_TEST_PROGRAM ?? '0.4.7',browser:await context.browser().version(),mode:'Chromium Linux, Loopback-Testhost, manuelles geprüftes Paket',coldOpenMs:coldMs,warmBoard:{samples:warm.length,medianMs:warm[3],p95Ms:warm[5]},filter:{samples:durations.length,medianMs:durations[12],p95Ms:durations[22]},packageBytes:(await fs.stat((process.env.EWD_LARGE_PACKAGE ?? '/tmp/ewd47-large-package.json'))).size};
  await fs.writeFile(join(__dirname,'../../docs/' + reportPrefix + '_LARGE_BROWSER_PERFORMANCE.json'),JSON.stringify(report,null,2)+'\n');
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

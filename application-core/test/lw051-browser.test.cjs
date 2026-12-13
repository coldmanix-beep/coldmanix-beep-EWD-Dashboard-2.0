const {publishedSources,publishedSource} = require('./published-lw.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),{join}=require('node:path');
const {environment,prepare,choose,click,panel,saved}=require('./browser-harness.cjs'),{fixtures}=require('../scripts/fixtures-lw051.cjs'),{files:ka}=require('../scripts/fixtures-profile.cjs');
test('0.5.1 gemeinsamer KA/LW/REF-Import und zwölf echte Ansichten, Systemreferenz und Snapshotnachweis',{timeout:240000},async()=>{const env=await environment();try{const context=await env.launch('de-DE'),admin=context.pages()[0],root='SYN-051-ROOT';
if(process.env.EWD_053_INTEGRATION==='1'){
 await require('./browser-harness.cjs').rejectCubeHydration(context);
 await context.addInitScript(()=>{window.__kaLegacyAttempts=0;const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(task,...args){if(task&&'month' in task){window.__kaLegacyAttempts++;throw new Error('0.5.3 Integrationsgate: alter KA-Analyseworker ist nicht zulässig.');}return send.call(this,task,...args);};});
}
await admin.goto(env.url('01_ADMIN/Admin.html'));const allFixtures=Object.entries(fixtures()),reference=allFixtures.filter(([name])=>name.startsWith('Prozess-Status'));
await prepare(admin,root,reference);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();
await click(admin,'week-run','Systemreferenz gespeichert. Eine Fachfreigabe ist noch nicht erforderlich.');
assert.equal((await saved(admin,root)).results.some(([name])=>name.endsWith('.ok.json')),false);
await prepare(admin,root,[...ka,...allFixtures.filter(([name])=>!name.startsWith('Prozess-Status'))]);
await click(admin,'week-run','Version 1 automatisch veröffentlicht');const state=await saved(admin,root),payload=state.results.find(([n])=>/^ka-view-[a-f0-9]{32}\.json$/.test(n)),release=JSON.parse(payload[1]);
if(process.env.EWD_TEST_PROGRAM==='0.5.3'){
 assert.ok(release.kpi?.cubeBlocks?.KA_001,'KA_001 muss im regulären Mischlauf segmentiert bereitstehen.');
 assert.ok(release.kpi?.periodBlocks,'KA_001 benötigt bestätigte Periodenblöcke.');
 assert.deepEqual(['KA_001','KA_003','KA_005','KA_006'].filter(source=>!release.weekly?.sources?.[source]),[],
  'Alle vier KA-Quellen benötigen einen Quellenbeleg.');
}
if(process.env.EWD_053_INTEGRATION==='1'){
 assert.equal(await admin.evaluate(()=>window.__kaLegacyAttempts),0,'Der bisherige KA-Analyseworker darf nicht aufgerufen werden.');
 for(const source of ['KA_001','KA_003','KA_005','KA_006']){
  assert.ok(release.weekly?.sources?.[source],source+' muss tatsächlich und nicht nur als leere Ansicht veröffentlicht sein.');
  assert.ok(release.kpi?.cube?.sources?.[source]||release.kpi?.cubeBlocks?.[source],source+' benötigt ein geprüftes Quellergebnis.');
 }
}
assert.equal(Object.keys(publishedSources(state,release)).length,5);assert.equal(await admin.locator('#week-sources tbody tr').count(),10);assert.ok(!payload[1].includes('SYN-A7'));assert.equal(publishedSource(state,release,'LW_005').publicSummary.metrics['LW5-K01'],8);await click(admin,'week-run','Die aktuelle Freigabe ist bereits vorhanden');
await admin.locator('#reference-details summary').click();await click(admin,'lw-reference-open','Statusbibliothek geöffnet');assert.ok((await admin.locator('#lw-reference-version option').count())>=1);assert.match(await admin.locator('#reference-details').textContent(),/beendet_positiv/);await panel(admin,'tarifmapping');assert.equal(await admin.locator('#tariff-content').getByText('Fachliches Ergebnis',{exact:false}).count(),0);await panel(admin,'einstellungen');await admin.locator('#einstellungen a[href="#platform"]').click();await admin.locator('#platform').waitFor({state:'visible'});await click(admin,'lw-observations-open','Snapshots geladen');const first=await admin.locator('#lw-observation-source option').first().getAttribute('value');await admin.locator('#lw-observation-source').selectOption(first);await admin.locator('#lw-observation-date').fill('16.11.2026');await admin.locator('#lw-observation-reason').fill('Synthetischer lokal geprüfter vollständiger Snapshot');await admin.locator('#lw-observation-confirm').check();await click(admin,'lw-observation-save','Beobachtungstag mit Prüfbeleg gespeichert');await panel(admin,'wochenlauf');await click(admin,'week-resume','Version 2 automatisch veröffentlicht');await click(admin,'week-resume','Die aktuelle Freigabe ist bereits vorhanden');
const beforeDelta=await saved(admin,root),beforeReport=beforeDelta.results.filter(([n])=>/^ka-view-[a-f0-9]{32}\.json$/.test(n)).map(([,s])=>JSON.parse(s)).sort((a,b)=>a.generation-b.generation).at(-1).kpi;const samples=require('../scripts/fixtures-lw051.cjs');await prepare(admin,root,[[samples.name('LW_005','2026-12-07'),samples.csv('LW_005',samples.sourceRows('LW_005').slice(0,2))]]);await click(admin,'week-run','Version 3 automatisch veröffentlicht');await click(admin,'week-run','Die aktuelle Freigabe ist bereits vorhanden');const afterDelta=await saved(admin,root),afterRelease=afterDelta.results.filter(([n])=>/^ka-view-[a-f0-9]{32}\.json$/.test(n)).map(([,s])=>JSON.parse(s)).sort((a,b)=>a.generation-b.generation).at(-1),afterReport=afterRelease.kpi,afterSource=publishedSource(afterDelta,afterRelease,'LW_005');assert.deepEqual(afterReport.series,beforeReport.series);assert.deepEqual(afterReport.cube,beforeReport.cube);assert.ok(afterSource.provenance.nominalDates.includes('2026-12-07'));assert.equal(afterSource.publicSummary.metrics['LW5-K01'],8);
const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html'));await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');const rendered=[];for(const area of ['overview','output','booking','backlog','forecast','projection','wechsel','lw-002','lw-003','lw-005','lw-006','lw-007']){await viewer.evaluate(s=>location.hash='#'+s,area);await viewer.waitForTimeout(100);assert.ok((await viewer.locator('#board').textContent()).length>100,area);assert.equal(await viewer.locator('#boards a[aria-current=page]').getAttribute('href'),area==='wechsel'||area.startsWith('lw-')?'#wechsel':'#ka');rendered.push({area,widgets:await viewer.locator('#board [data-widget]').evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.widget,binding:n.dataset.binding,source:n.dataset.source})))});for(const width of process.env.EWD_P51_SCREENSHOTS?[1366,1920,2560,3440]:[1366])for(const zoom of [1,1.25]){await viewer.setViewportSize({width,height:1080});await viewer.locator('body').evaluate((n,z)=>n.style.zoom=String(z),zoom);await viewer.waitForTimeout(40);const overflow=await viewer.evaluate(()=>({page:document.documentElement.scrollWidth>document.documentElement.clientWidth+2,values:[...document.querySelectorAll('.ka-metric strong,.lw-kpi-value')].filter(n=>n.getBoundingClientRect().width>0&&n.scrollWidth>n.clientWidth+2).map(n=>n.textContent)}));assert.deepEqual(overflow,{page:false,values:[]},area+' '+width+' '+zoom);if(process.env.EWD_P51_SCREENSHOTS){await fs.mkdir(process.env.EWD_P51_SCREENSHOTS,{recursive:true});await viewer.screenshot({path:join(process.env.EWD_P51_SCREENSHOTS,area+'-'+width+'-'+Math.round(zoom*100)+'.jpg'),type:'jpeg',quality:78,animations:'disabled'});}}}
if(process.env.EWD_053_INTEGRATION==='1'){
 for(const [area,expected] of [['output','18'],['backlog','12'],['booking','6'],['forecast','91']]){
  await viewer.evaluate(area=>location.hash='#'+area,area);
  await viewer.waitForFunction(expected=>document.querySelector('[data-measure="count"] strong')?.textContent.trim()===expected,expected,{timeout:30000})
   .catch(async error=>{throw new Error(area+' erwarteter Wert '+expected+', tatsächlich '+await viewer.locator('[data-measure="count"] strong').first().textContent().catch(()=>'<nicht sichtbar>')+': '+error.message);});
 }
}
if(process.env.EWD_P51_SCREENSHOTS){await viewer.setViewportSize({width:1920,height:1080});await viewer.locator('body').evaluate(n=>n.style.zoom='1');for(const area of ['output','booking','forecast','lw-002','lw-003','lw-005','lw-006','lw-007']){await viewer.evaluate(s=>location.hash='#'+s,area);await viewer.waitForTimeout(100);const cards=viewer.locator('#board .card');let captured=0;for(let i=0;i<await cards.count()&&captured<3;i++){const c=cards.nth(i);if(!await c.locator('[data-widget],.chart-host,.echart,canvas,.ka-metric,table').count())continue;await c.scrollIntoViewIfNeeded();await viewer.waitForTimeout(250);await viewer.screenshot({path:join(process.env.EWD_P51_SCREENSHOTS,area+'-Inhalt-'+(++captured)+'.jpg'),type:'jpeg',quality:82,animations:'disabled'});}}}
if(process.env.EWD_053_INTEGRATION==='1')await require('./browser-harness.cjs').assertNoCubeHydration(context);
await fs.writeFile(process.env.EWD_P51_REGISTRY_OUTPUT??join(__dirname,'../../docs/'+(process.env.EWD_REPORT_PREFIX??'P5A_051')+'_GERENDERTE_REGISTRY.json'),JSON.stringify({version:require('../package.json').version,rendered},null,2));assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);}finally{await env.close();}});

test('0.5.1 Abschnittsabbruch bei Write und Close erhält Original und letzte Freigabe; Wiederanlauf exakt einmal',{timeout:240000},async()=>{
const {status}=require('./browser-harness.cjs'),samples=require('../scripts/fixtures-lw051.cjs');
for(const boundary of ['write','close']){const env=await environment();try{const ctx=await env.launch('de-DE'),p=ctx.pages()[0],root='SYN-051-ABORT-'+boundary;await p.goto(env.url('01_ADMIN/Admin.html'));await prepare(p,root,[Object.entries(fixtures())[0]]);await choose(p,root);await click(p,'dashboard-root','Stammordner verbunden');await panel(p,'wochenlauf');await p.locator('#archive-exclusive').check();await click(p,'week-run','Version 1 automatisch veröffentlicht');
const filename=samples.name('LW_003','2026-12-07',true),rows=Array.from({length:160},(_,i)=>({...samples.row('LW_003',i%6),GPKUWECHSELID:'SYN-ABORT-'+i,PROZESS:'.'.repeat(30000)})),text=samples.csv('LW_003',rows);assert.ok(Buffer.byteLength(text)>4*1024*1024);await prepare(p,root,[[filename,text]]);
await p.evaluate(boundary=>{window.paused=false;const create=FileSystemFileHandle.prototype.createWritable;FileSystemFileHandle.prototype.createWritable=async function(...args){const s=await create.apply(this,args);if(this.name.startsWith('ka-part-')){const old=s[boundary].bind(s);s[boundary]=async(...values)=>{if(!window.paused){window.paused=true;await new Promise(r=>window.releaseBoundary=r);}return old(...values);};}return s;};},boundary);
await p.locator('#week-run').click();await p.waitForFunction(()=>window.paused);await p.locator('#week-cancel').click();await p.waitForFunction(()=>document.querySelector('#week-progress-label').textContent.includes('Abbruch angefordert'));await p.evaluate(()=>window.releaseBoundary());await status(p,'Abbruch bestätigt');assert.equal((await saved(p,root)).results.filter(([n])=>n.endsWith('.ok.json')).length,1);const size=await p.evaluate(async({root,filename})=>{const b=await(await navigator.storage.getDirectory()).getDirectoryHandle(root);return(await(await(await b.getDirectoryHandle('02_IMPORT')).getFileHandle(filename)).getFile()).size;},{root,filename});assert.equal(size,Buffer.byteLength(text));await click(p,'week-run','Version 2 automatisch veröffentlicht');await click(p,'week-run','Die aktuelle Freigabe ist bereits vorhanden');const s=await saved(p,root);assert.equal(s.results.filter(([n])=>n.endsWith('.ok.json')).length,2);const last=s.results.filter(([n])=>/^ka-view-[a-f0-9]{32}\.json$/.test(n)).map(([,s])=>JSON.parse(s)).sort((a,b)=>a.generation-b.generation).at(-1);assert.equal(publishedSource(s,last,'LW_003').publicSummary.metrics['LW3-K01'],160);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);}finally{await env.close();}}
});

test('Vier LW-Quellen zeigen vollständige Kleinmengen trotz fehlerhaftem LW_003', { timeout: 240_000 }, async () => {
  const sources = ['LW_002', 'LW_005', 'LW_006', 'LW_007'];
  const samples = require('../scripts/fixtures-lw051.cjs');
  const env = await environment();
  try {
    const context = await env.launch('de-DE');
    const admin = context.pages()[0], root = 'SYN-052-QUELLEN';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    const baselines = Object.entries(fixtures()).filter(([name]) =>
      sources.some(source => name.startsWith(source)) && name.includes('_BASE_'));
    await prepare(admin, root, baselines);
    await choose(admin, root);
    await click(admin, 'dashboard-root', 'Stammordner verbunden');
    await panel(admin, 'wochenlauf');
    await admin.locator('#archive-exclusive').check();
    await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');

    const bad = samples.name('LW_003', '2026-12-07', true);
    await prepare(admin, root, [[bad, 'Kein gültiger Header\r\n'], ...Object.entries(fixtures()).filter(([name]) =>
      sources.some(source => name.startsWith(source)) && name.includes('2026-11-23'))]);
    await click(admin, 'week-run', 'Version 2 automatisch veröffentlicht');
    assert.match(await admin.locator('#week-notes').textContent(), /LW_003.*Kopfzeile/);

    const state = await saved(admin, root);
    const releases = state.results.filter(([name]) => /^ka-view-[a-f0-9]{32}\.json$/.test(name))
      .map(([, text]) => JSON.parse(text)).sort((a,b) => a.generation - b.generation);
    const totals = { LW_002: 6, LW_005: 8, LW_006: 6, LW_007: 6 };
    for (const release of releases) {
      const lw = publishedSources(state, release);
      assert.deepEqual(Object.keys(lw).sort(), sources);
      for (const source of sources) assert.equal(lw[source].publicSummary.metrics['LW'+Number(source.slice(-3))+'-K01'], totals[source]);
    }

    const viewer = await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#wechsel'));
    await choose(viewer, root);
    await click(viewer, 'dashboard-root-read', 'Freigaben geprüft');
    assert.match(await viewer.locator('#board').textContent(), /Quelle fehlt/);
    for (const source of sources) {
      const route = 'lw-' + source.slice(-3);
      await viewer.locator('#board nav a[href="#' + route + '"]').click();
      const rendered = viewer.locator('#board [data-widget][data-source="' + source + '"]').first();
      await rendered.waitFor({ state: 'visible' });
    }
    await viewer.locator('#board nav a[href="#lw-003"]').click();
    await viewer.locator('#board').getByText(/fehlt noch eine freigegebene Quelle/).waitFor({state:'visible'});
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally {
    await env.close();
  }
});

test('BASE-Teile überstehen Browser-Neustart und werden erst vollständig sichtbar', { timeout: 240_000 }, async () => {
  const { csv, row } = require('../scripts/fixtures-lw051.cjs');
  const env = await environment();
  try {
    let context = await env.launch('de-DE'), admin = context.pages()[0];
    const root = 'SYN-052-BASE-BROWSER';
    const part = (index, numbers) => [
      'LW_003_VERSORGERWECHSEL_BASE_2026-12-07_PART0' + index + '_OF03.csv',
      csv('LW_003', numbers.map(n => row('LW_003', n))),
    ];
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin, root, [part(3,[4,3]), part(1,[2,0])]);
    await choose(admin, root);
    await click(admin, 'dashboard-root', 'Stammordner verbunden');
    await panel(admin, 'wochenlauf');
    await click(admin, 'week-run', 'Vollständige Gruppe erforderlich');
    assert.equal((await saved(admin, root)).results.some(([name]) => name.endsWith('.ok.json')), false);

    context = await env.restart('de-DE');
    admin = context.pages()[0];
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin, root, [part(2,[1,2,4])]);
    await choose(admin, root);
    await click(admin, 'dashboard-root', 'Stammordner verbunden');
    await panel(admin, 'wochenlauf');
    await click(admin, 'week-run', 'Version 1 automatisch veröffentlicht');
    await click(admin, 'week-resume', 'Die aktuelle Freigabe ist bereits vorhanden.');
    const viewer = await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#lw-003'));
    await choose(viewer, root);
    await click(viewer, 'dashboard-root-read', 'Freigaben geprüft');
    await viewer.locator('#board [data-widget][data-source="LW_003"]').first().waitFor({ state: 'visible' });
    const files = await saved(admin, root);
    const release = JSON.parse(files.results.find(([name]) => /^ka-view-[a-f0-9]{32}\.json$/.test(name))[1]);
    assert.equal(publishedSource(files,release,'LW_003').publicSummary.metrics['LW3-K01'], 5);
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally { await env.close(); }
});

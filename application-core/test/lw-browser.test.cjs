const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),{join}=require('node:path');
const {environment,prepare,choose,click,panel,saved}=require('./browser-harness.cjs');
const {fixtures}=require('../scripts/fixtures-lw.cjs'),{files:ka}=require('../scripts/fixtures-profile.cjs');
const lw=Object.entries(fixtures()).map(([n,s])=>[n.split('/').at(-1),s]);
const screenshots=process.env.EWD_P5A_SCREENSHOTS;
test('Gemeinsamer KA/LW-Import, fünf Quellen, zwölf Ansichten, Filter, Themen und responsive Oberfläche',{timeout:240000},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),admin=context.pages()[0],root='P5A-Synthetisch';await admin.goto(env.url('01_ADMIN/Admin.html'));await prepare(admin,root,[...ka,...lw]);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');await admin.locator('#archive-exclusive').check();await click(admin,'week-run','Version 1 automatisch veröffentlicht');
 const dump=await saved(admin,root),payload=dump.results.find(([n])=>/^ka-view-[a-f0-9]{32}\.json$/.test(n));assert.ok(payload);const release=JSON.parse(payload[1]);assert.equal(Object.keys(release.kpi.lw.sources).length,5);assert.equal(release.kpi.lw.sources.LW_005.cohorts.reduce((n,c)=>n+c.count,0),8);assert.ok(!payload[1].includes('SYN-LW_005'));assert.ok(!payload[1].includes('Synthetischer Tarif'));
 await click(admin,'week-run','Die aktuelle Freigabe ist bereits vorhanden');
 const rendered=[];
 const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html'));await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
 for(const area of ['overview','output','booking','backlog','forecast','projection','wechsel','lw-002','lw-003','lw-005','lw-006','lw-007']){
  await viewer.evaluate(area=>location.hash='#'+area,area);await viewer.waitForTimeout(150);assert.ok((await viewer.locator('#board').textContent()).length>100,area);
  rendered.push({board:area,widgets:await viewer.locator('#board [data-widget]').evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.widget,binding:n.dataset.binding,source:n.dataset.source,label:n.querySelector('h2')?.textContent?.replace(/ⓘ/g,'').trim()})))});
  for(const width of [1366,1920,2560,3440])for(const zoom of [1,1.25]){await viewer.setViewportSize({width,height:width===3440?1440:1080});await viewer.locator('body').evaluate((n,z)=>n.style.zoom=String(z),zoom);await viewer.waitForTimeout(60);
   const overflow=await viewer.evaluate(()=>({page:document.documentElement.scrollWidth>document.documentElement.clientWidth+2,values:[...document.querySelectorAll('.ka-metric strong')].filter(n=>n.getBoundingClientRect().width>0&&n.scrollWidth>n.clientWidth+2).map(n=>n.textContent)}));assert.deepEqual(overflow,{page:false,values:[]},area+' '+width+' '+zoom);
   if(screenshots){await fs.mkdir(screenshots,{recursive:true});await viewer.screenshot({path:join(screenshots,area+'-'+width+'-'+Math.round(zoom*100)+'.jpg'),type:'jpeg',quality:78,animations:'disabled'});}
  }
 }
 await viewer.locator('body').evaluate(n=>n.style.zoom='1');await viewer.evaluate(()=>location.hash='#lw-002');await viewer.waitForSelector('#lw-asof');await viewer.locator('#lw-asof').selectOption('2026-12-14');assert.match(await viewer.locator('#board').textContent(),/14.12.2026/);await viewer.locator('details').filter({hasText:'Fachfilter öffnen'}).locator('summary').first().click();await viewer.locator('[data-dimension=lw-sector]>summary').click();await viewer.locator('[data-dimension=lw-sector] input[type=checkbox][value=Gas]').check();assert.match(await viewer.locator('#board').textContent(),/Gas/);
 await panel(admin,'platform');await click(admin,'lw-mapping-scan','Prüfkandidaten');assert.ok(await admin.locator('#lw-candidate option').count()>20);await click(admin,'lw-topic-open','Themenverträge geöffnet');assert.equal(await admin.locator('#lw-topic option').count(),8);await admin.locator('#lw-topic-owner').fill('Synthetische Verantwortung');await admin.locator('#lw-topic-note').fill('Synthetische Entscheidung, keine Freigabe zur Vollfunktion.');await click(admin,'lw-topic-save','Themenrevision gespeichert');
 if(screenshots)await fs.writeFile(join(screenshots,'../P5A_GERENDERTE_REGISTRY.json'),JSON.stringify({version:'0.5.0',views:rendered},null,2));
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});
test('Drei Jahre LW-Historie: geprüftes Freigabepaket, exakte Filter und gemessene Browserlaufzeiten',{timeout:180000,skip:!process.env.EWD_P5A_LARGE},async()=>{
 const env=await environment();try{
 const context=await env.launch('de-DE'),viewer=context.pages()[0];await viewer.goto(env.url('04_RELEASE/Dashboard.html'));await viewer.locator('.version-tools>summary').click();
 const start=performance.now();await viewer.locator('#package').setInputFiles('/tmp/ewd050-large-lw.json');await viewer.waitForFunction(()=>document.querySelector('#status').textContent.includes('Geprüftes Ergebnispaket geöffnet'));await viewer.evaluate(()=>location.hash='#lw-002');await viewer.locator('[data-widget=LW2-W01] strong').waitFor();assert.equal(await viewer.locator('[data-widget=LW2-W01] strong').textContent(),'1.000');const coldOpenMs=performance.now()-start;
 const warm=[];for(let i=0;i<6;i++){await viewer.evaluate(()=>location.hash='#wechsel');await viewer.locator('#title').filter({hasText:'Übersicht'}).waitFor();const t=performance.now();await viewer.evaluate(()=>location.hash='#lw-002');await viewer.locator('[data-widget=LW2-W01] strong').waitFor();await viewer.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));warm.push(performance.now()-t);}warm.sort((a,b)=>a-b);
 const durations=await viewer.evaluate(async()=>{const result=[];for(let i=0;i<24;i++){const started=performance.now(),control=document.querySelector('#ka-filter-lw-sector');[...control.options].forEach(o=>o.selected=o.value===(i%2?'Gas':'Strom'));control.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));result.push(performance.now()-started);if(document.querySelector('[data-widget=LW2-W01] strong').textContent!=='500')throw Error('Großer LW-Filter-Sollwert falsch');}return result.sort((a,b)=>a-b);});
 await fs.writeFile(join(__dirname,'../../docs/P5A_LW_LARGE_BROWSER_PERFORMANCE.json'),JSON.stringify({program:'0.5.0',browser:await context.browser().version(),mode:'Chromium Linux mit Sandbox, synthetisches Freigabepaket, kein SMB',coldOpenMs,warmBoard:{samples:warm.length,medianMs:warm[3],p95Ms:warm[5]},filter:{samples:durations.length,medianMs:durations[12],p95Ms:durations[22]},packageBytes:(await fs.stat('/tmp/ewd050-large-lw.json')).size},null,2));
 assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

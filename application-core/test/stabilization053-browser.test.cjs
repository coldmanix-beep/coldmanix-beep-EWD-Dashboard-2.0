'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,prepare,choose,click,panel,saved}=require('./browser-harness.cjs');
const ka=require('../scripts/fixtures-ka.cjs');
const lw=require('../scripts/fixtures-lw051.cjs');
const {publishedSource}=require('./published-lw.cjs');

const variant=process.env.EWD_STABILIZATION_BASELINE?'baseline':'candidate';
const invoice=(id,amount,role)=>ka.values.invoice('SYN-R'+id,'SYN-A'+id,'SYN-V1','03.11.2026',{
  EXPORT_TYP:role,RECHNUNGSSTATUS:'Gebucht',RECHNUNGSART:'JVA',GESAMTRECHNUNG:amount,RESTBETRAG:'0,00',
});
const snapshot=(day,n=64)=>ka.csv('KA_003',Array.from({length:n},(_,i)=>
  ka.values.order('SYN-ORDER-'+i,'SYN-CONTRACT-'+Math.floor(i/4),{
    Gesellschaft:'SYN-Gruppe '+i%4,Sparte:i%2?'Gas':'Strom',Abrechnungsmonat:day.slice(0,7),
  })));
const keys=['KA_001','KA_003','KA_005','KA_006',...lw.kinds.filter(k=>k!=='REF_001'),'REF_001'];
const releases=files=>files.results.filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name))
  .map(([,value])=>JSON.parse(value)).sort((a,b)=>a.generation-b.generation);
const metrics=files=>files.data.filter(([name])=>/^ka-performance-.*-end\.json$/.test(name))
  .map(([,value])=>JSON.parse(JSON.parse(value).payload)).sort((a,b)=>a.at.localeCompare(b.at));

test('Gemeinsamer Erst- und Folgelauf mit allen zehn Quellen, exaktem Viewer und Diagnose', {timeout:180000}, async()=>{
  const env=await environment();
  try {
    const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-053-STABILITY';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    const histories=Array.from({length:16},(_,i)=>new Date(Date.UTC(2026,7,24+7*i)).toISOString().slice(0,10));
    const input=[
      [ka.name('KA_001','BASE_2026-12-07'),ka.csv('KA_001',[invoice(1,'100,00','BASE'),invoice(2,'200,00','BASE')])],
      ...histories.map(day=>[ka.name('KA_003',day),snapshot(day)]),
      [ka.name('KA_005','2026-12-07'),ka.csv('KA_005',[ka.values.forecast(7,'zum Monatsende')])],
      [ka.name('KA_006','2026-12-07'),ka.csv('KA_006',[{...invoice(3,'90,00','SNAPSHOT'),RECHNUNGSSTATUS:'Entwurf'}])],
      ...lw.kinds.filter(k=>k!=='REF_001').map(k=>[lw.name(k,'2026-12-07',true),lw.csv(k,lw.sourceRows(k))]),
      ['Prozess-Status_20261130_120000.csv',lw.csv('REF_001',lw.references())],
    ];
    await prepare(admin,root,input);
    await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
    const cdp=await context.newCDPSession(admin);
    let heapPeak=0, sampling=false;
    const sample=async()=>{
      if(sampling)return;sampling=true;
      try{const heap=await cdp.send('Runtime.getHeapUsage');heapPeak=Math.max(heapPeak,heap.usedSize);}
      finally{sampling=false;}
    };
    const telemetry=async(label,sourceFiles,action)=>{
      await sample();
      const handle=setInterval(()=>sample().catch(()=>{}),250);
      const start=performance.now();
      try{await action();}finally{clearInterval(handle);}
      const wallMs=Math.round(performance.now()-start);
      const files=await saved(admin,root),m=metrics(files).at(-1);
      assert.ok(m && ['PASS','WARN'].includes(m.status));
      const total=field=>m.phases.reduce((v,p)=>v+(p[field]??0),0);
      console.log(JSON.stringify({variant,label,sourceFiles,wallMs,traceMs:Math.round(m.ms),
        ioOperations:total('operations'),readBytes:total('readBytes'),writtenBytes:total('writtenBytes'),
        workerElapsedMs:Math.round(total('workerMs')),displayCost:m.displayCost??null,heartbeatMaxMs:Math.round(m.heartbeatMaxMs??0),
        pageHeapPeak:heapPeak,heapMethod:'CDP Runtime.getHeapUsage, Admin-Hauptseite, 250 ms, ohne Worker und ohne kurze Spitzen',
        phases:m.phases.filter(p=>/Vertragsmuster|Sortierläufe/.test(p.phase)).reduce((acc,p)=>{
          const key=p.phase.replace(/ · Blatt .*/, '');
          acc[key]=(acc[key]??0)+Math.round(p.ms);
          return acc;
        },{})}));
      return files;
    };
    const first=await telemetry('Erstimport',input.length,()=>click(admin,'week-run','Version 1 automatisch veröffentlicht'));
    const release=releases(first).at(-1);
    assert.deepEqual(Object.keys(release.weekly.sources).sort(),[...keys].sort());
    assert.equal(publishedSource(first,release,'LW_003').publicSummary.metrics['LW3-K01'],6);
    assert.equal(release.rows.at(-1).totals.KA_003,64);
    const viewer=await context.newPage();
    const checkViewer=async(amount)=>{
      await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
      await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
      for(const [field,expected] of [['count','2'],['contracts','1'],['volume',amount]]) {
        await viewer.waitForFunction(({field,expected})=>
          document.querySelector('[data-measure="'+field+'"] strong')?.textContent.replace(/\u00a0/g,' ').trim()===expected,{field,expected});
      }
    };
    await checkViewer('300,00 €');
    const follow=[
      [ka.name('KA_001','2026-12-14'),ka.csv('KA_001',[invoice(2,'250,00','DELTA')])],
      [ka.name('KA_003','2026-12-14'),snapshot('2026-12-14')],
    ];
    await prepare(admin,root,follow);
    const second=await telemetry('Folgeimport',follow.length,()=>click(admin,'week-run','Version 2 automatisch veröffentlicht'));
    for(const [name,text] of first.results) assert.equal(new Map(second.results).get(name),text);
    await checkViewer('350,00 €');
    assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
  } finally {await env.close();}
});

test('Posteingang sortiert echte Dateigrößen, filtert vor dem Seitenausschnitt und bewahrt die Bedienung', {timeout:90000}, async()=>{
  const env=await environment();
  try {
    const context=await env.launch('de-DE'), page=context.pages()[0], root='SYN-053-TABLES';
    await page.goto(env.url('01_ADMIN/Admin.html'));
    const items=[
      [ka.name('KA_003','2026-12-03'),'a'.repeat(10_000_000)],
      [ka.name('KA_003','2026-12-02'),'a'.repeat(2_000_000)],
      [ka.name('KA_003','2026-12-01'),'a'.repeat(900_000)],
      ...Array.from({length:52},(_,i)=>['Unbekannt-'+String(i).padStart(2,'0')+'.csv','1']),
    ];
    await prepare(page,root,items);
    await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');
    await click(page,'week-preview','Posteingang geprüft');
    const intake=page.locator('#week-intake');
    const rows=intake.locator('tbody tr');
    assert.equal(await rows.count(),50);
    await intake.getByRole('button',{name:'Weiter',exact:true}).click();
    assert.equal(await rows.count(),5);
    const kind=intake.getByRole('searchbox',{name:'Exporttyp filtern'});
    await kind.fill('KA_003');
    const size=intake.getByRole('button',{name:'Dateigröße',exact:true});
    await size.focus();await size.press('Enter');
    assert.deepEqual(await rows.locator('td:nth-child(5)').allTextContents(),['900 KB','2 MB','10 MB']);
    assert.equal(await size.evaluate(node=>node.closest('th').getAttribute('aria-sort')),'ascending');
    await intake.getByLabel('Dateigröße von',{exact:true}).fill('1000000');
    await intake.getByLabel('Fachlicher Quell-/BASE-Stichtag bis',{exact:true}).fill('2026-12-02');
    assert.deepEqual(await rows.locator('td:nth-child(5)').allTextContents(),['2 MB']);
    await click(page,'week-preview','Posteingang geprüft');
    assert.equal(await kind.inputValue(),'KA_003');
    assert.deepEqual(await rows.locator('td:nth-child(5)').allTextContents(),['2 MB']);
    await intake.getByRole('button',{name:'Filter zurücksetzen'}).click();
    assert.equal(await rows.count(),50);
    assert.deepEqual(env.errors,[]);
  } finally {await env.close();}
});

test('Live-Diagnose, bestätigter Zwischenbeleg und Wiederanlauf aus geprüften Daten schützen die Altfreigabe', {timeout:90000}, async()=>{
  const env=await environment();
  try {
    const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-053-RECOVERY';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin,root,[[ka.name('KA_003','2026-12-07'),snapshot('2026-12-07')]]);
    await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    const before=await saved(admin,root);
    await prepare(admin,root,[[ka.name('KA_003','2026-12-14'),snapshot('2026-12-14',80)]]);
    await admin.evaluate(()=>{
      const original=FileSystemFileHandle.prototype.createWritable, clock=performance.now.bind(performance);
      let offset=0, stop=true;
      performance.now=()=>clock()+offset;
      FileSystemFileHandle.prototype.createWritable=async function(...args){
        if (stop&&this.name.startsWith('ka-cube-block-')) {
          stop=false;
          await new Promise(resolve=>{window.releaseStaging=resolve;offset=46000;});
        }
        return original.apply(this,args);
      };
    });
    await click(admin,'week-run');
    await admin.waitForFunction(()=>typeof window.releaseStaging==='function');
    await panel(admin,'performance');
    const perf=admin.locator('#import-performance');
    const report=perf.locator('details');
    await report.locator('summary').click();
    await report.locator('summary').waitFor();
    await admin.waitForFunction(()=>JSON.parse(document.querySelector('#import-performance pre').textContent||'{}').status==='läuft');
    const filter=perf.getByRole('searchbox',{name:'Phase filtern',exact:true}).first();
    await filter.fill('KA_003');
    await filter.focus();
    await admin.waitForFunction(async root=>{
      const dir=await (await (await navigator.storage.getDirectory()).getDirectoryHandle(root)).getDirectoryHandle('03_DATA');
      for await(const [name,handle] of dir.entries()) {
        if(name.includes('-checkpoint-')&&name.startsWith('ka-performance-')) {
          const text=await (await handle.getFile()).text();
          if(text.includes('checkpoint'))return true;
        }
      }
      return false;
    },root);
    assert.equal(await filter.inputValue(),'KA_003');
    assert.ok(await filter.evaluate(node=>document.activeElement===node));
    const exportEvent=admin.waitForEvent('download');
    await report.getByRole('button',{name:'Bereinigten Zeitbericht speichern'}).click();
    const text=await require('node:fs/promises').readFile(await (await exportEvent).path(),'utf8');
    assert.doesNotMatch(text,/SYN-|\.csv|readBytes|currentFile/);
    await admin.getByRole('button',{name:'Import bewusst abbrechen'}).click();
    await admin.evaluate(()=>window.releaseStaging());
    await admin.waitForFunction(()=>document.querySelector('#week-progress-label').textContent==='Lauf abgebrochen.');
    const aborted=await saved(admin,root);
    assert.deepEqual(aborted.results,before.results);
    assert.equal(metrics(aborted).at(-1).status,'Abgebrochen');
    await panel(admin,'wochenlauf');
    await admin.evaluate(()=>{
      const send=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(task,...args){if(task?.file)throw Error('Beim Wiederanlauf wurde eine Rohdatei erneut eingelesen.');return send.call(this,task,...args);};
    });
    await click(admin,'week-resume','Version 2 automatisch veröffentlicht');
    const after=await saved(admin,root);
    assert.equal(releases(after).at(-1).rows.at(-1).totals.KA_003,80);
    for(const [name,text] of before.results) assert.equal(new Map(after.results).get(name),text);
    assert.deepEqual(env.errors,[]);
  } finally {await env.close();}
});

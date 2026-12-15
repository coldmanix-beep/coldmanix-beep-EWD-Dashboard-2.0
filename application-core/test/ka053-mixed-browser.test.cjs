'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,prepare,choose,click,panel,saved,rejectCubeHydration,assertNoCubeHydration}=require('./browser-harness.cjs');
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');
const lw=require('../scripts/fixtures-lw051.cjs');
const {publishedSource}=require('./published-lw.cjs');

test('Block-KA001 und LW/REF veröffentlichen gemeinsam und isolieren Schreibfehler beider Fachbereiche',{timeout:240000},async()=>{
  const env=await environment();
  try{
    const context=await env.launch('de-DE'),admin=context.pages()[0],root='SYN-KA053-MIXED';
    await rejectCubeHydration(context);
    const invoice=(id,amount,delivery)=>values.invoice('R'+id,'A'+id,'V1','03.11.2026',{
      EXPORT_TYP:delivery,RECHNUNGSSTATUS:'Gebucht',RECHNUNGSART:'JVA',GESAMTRECHNUNG:amount,RESTBETRAG:'0,00',
    });
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await admin.evaluate(()=>{
      const send=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(task,...args){if(task&&'month' in task)throw Error('Alt-Analyseworker unerwartet');return send.call(this,task,...args);};
      window.__denyPrefix='';
      const create=FileSystemFileHandle.prototype.createWritable;
      FileSystemFileHandle.prototype.createWritable=function(...args){
        if(window.__denyPrefix&&this.name.startsWith(window.__denyPrefix))throw new DOMException('Synthetischer Quell-Schreibfehler','NotAllowedError');
        return create.apply(this,args);
      };
    });
    await prepare(admin,root,[
      [name('KA_001','2026-12-07'),csv('KA_001',[invoice(1,'100,00','BASE'),invoice(2,'200,00','BASE')])],
      [lw.name('LW_003','2026-11-16',true),lw.csv('LW_003',lw.sourceRows('LW_003'))],
      [lw.name('LW_005','2026-11-16',true),lw.csv('LW_005',lw.sourceRows('LW_005'))],
      ['Prozess-Status_20261130_120000.csv',lw.csv('REF_001',lw.references())],
    ]);
    await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    const latest=async()=>{
      const files=await saved(admin,root);
      const release=files.results.filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name)).map(([,text])=>JSON.parse(text)).sort((a,b)=>a.generation-b.generation).at(-1);
      return {files,release};
    };
    let state=await latest();
    const priorResults=new Map(state.files.results);
    assert.ok([...priorResults.keys()].some(name=>name.endsWith('.ok.json')));
    assert.equal(state.release.weekly.sources.REF_001,'2026-11-30');
    assert.equal(publishedSource(state.files,state.release,'LW_003').publicSummary.metrics['LW3-K01'],6);
    assert.equal(publishedSource(state.files,state.release,'LW_005').publicSummary.metrics['LW5-K01'],8);
    const viewer=await context.newPage();
    const show=async(area)=>{
      await viewer.goto(env.url('04_RELEASE/Dashboard.html#'+area));await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
    };
    const checkInvoice=async(amount)=>{
      await show('output');
      for(const [field,expected] of [['count','2'],['contracts','1'],['volume',amount]])await viewer.waitForFunction(({field,expected})=>
        document.querySelector('[data-measure="'+field+'"] strong')?.textContent.replace(/\u00a0/g,' ').trim()===expected,{field,expected});
    };
    const checkLw=async(source,expected)=>{
      await show('lw-'+String(source).padStart(3,'0'));
      await viewer.waitForFunction(({source,expected})=>document.querySelector('[data-widget="LW'+source+'-W01"] .lw-kpi-value')?.textContent===String(expected),{source,expected});
    };
    await checkInvoice('300,00 €');await checkLw(3,6);await checkLw(5,8);

    await admin.evaluate(()=>window.__denyPrefix='ka-cube-block-');
    await prepare(admin,root,[[name('KA_001','2026-12-14'),csv('KA_001',[invoice(2,'250,00','DELTA')])]]);
    await click(admin,'week-run','Version 2 automatisch veröffentlicht');
    state=await latest();
    for(const [file,bytes] of priorResults)assert.equal(new Map(state.files.results).get(file),bytes,'Vorherige Freigabedatei: '+file);
    assert.equal(state.release.kaStatus.KA_001,'stale');
    assert.equal(state.release.weekly.sources.KA_001,'2026-12-07');
    await checkInvoice('300,00 €');
    assert.match(await viewer.locator('#board').innerText(),/Letzter geprüfter Quellstand/);
    assert.equal(publishedSource(state.files,state.release,'LW_003').publicSummary.metrics['LW3-K01'],6);
    assert.equal(publishedSource(state.files,state.release,'LW_005').publicSummary.metrics['LW5-K01'],8);
    await checkLw(3,6);await checkLw(5,8);
    await admin.evaluate(()=>window.__denyPrefix='');
    await click(admin,'week-run','Version 3 automatisch veröffentlicht');await checkInvoice('350,00 €');

    await admin.evaluate(()=>window.__denyPrefix='ka-lw-slice-');
    await prepare(admin,root,[[lw.name('LW_003','2026-12-21'),lw.csv('LW_003',[
      {...lw.row('LW_003',0),GPKUWECHSELID:'SYN-LW3-NEW',TAG:'01.12.2026',ANGELEGTAM:'01.12.2026 10:00:00'},
    ])]]);
    await click(admin,'week-run','Version 4 automatisch veröffentlicht');
    state=await latest();assert.equal(state.release.lwStatus.LW_003,'stale');
    await checkInvoice('350,00 €');await checkLw(3,6);await checkLw(5,8);
    await admin.evaluate(()=>window.__denyPrefix='');
    await click(admin,'week-run','Version 5 automatisch veröffentlicht');
    state=await latest();assert.equal(state.release.lwStatus?.LW_003,undefined);
    assert.equal(state.release.rows.find(row=>row.date==='2026-12-21').deltaStock,2);
    await checkInvoice('350,00 €');await checkLw(3,7);await checkLw(5,8);
    await assertNoCubeHydration(context);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
  }finally{await env.close();}
});

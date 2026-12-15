'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,prepare,choose,click,panel,saved,rejectCubeHydration,assertNoCubeHydration}=require('./browser-harness.cjs');
const {files:ka}=require('../scripts/fixtures-profile.cjs');
const {fixtures}=require('../scripts/fixtures-lw051.cjs');

test('WIP: vier segmentierte KA-Quellen ohne bisherigen Analyseworker', {timeout:180000}, async()=>{
 const env=await environment();
 try{
  const context=await env.launch('de-DE'),admin=context.pages()[0],root='SYN-053-INDEPENDENT';
  await rejectCubeHydration(context);
  await context.addInitScript(()=>{window.__kaLegacyAttempts=0;const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(task,...args){
    if(task&&'month' in task){window.__kaLegacyAttempts++;throw new Error('Synthetischer Ausfall des bisherigen KA-Analyseworkers.');}
    return send.call(this,task,...args);
  };});
  await admin.goto(env.url('01_ADMIN/Admin.html'));
  await prepare(admin,root,[...ka,...Object.entries(fixtures())]);
  await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
  await click(admin,'week-run','Version 1 automatisch veröffentlicht');
  assert.equal(await admin.evaluate(()=>window.__kaLegacyAttempts),0,'Der bisherige KA-Analyseworker darf nicht aufgerufen werden.');
  const state=await saved(admin,root);
  const release=state.results.filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name)).map(([,value])=>JSON.parse(value)).at(-1);
  for(const kind of ['KA_001','KA_003','KA_005','KA_006']){
    assert.ok(release.weekly.sources[kind],kind);
    assert.ok(release.kpi.cubeBlocks[kind],kind);
  }
  assert.equal(release.kpi.cubeBlocks.KA_005.format,'ka-plan-segments-1');
  assert.equal(release.kpi.series.forecastStats.at(-1).values.appointmentWeight,91);
  assert.equal(release.kpi.series.forecastStats.at(-1).values.contractWeight,14);
  assert.equal(release.kpi.series.terms.reduce((sum,point)=>sum+point.values.scheduled,0),91);
  assert.equal(release.kpi.series.backlog.at(-1).values.stock,12);
  assert.equal(release.kpi.series.booking.at(-1).values.stock,6);
  assert.equal(release.kpi.series.booking.at(-1).values.statusError,2);
  assert.equal(release.kpi.series.backlog.at(-1).values.incoming,1);
  const {parseCSV}=require('../dist/ka/test/schema.cjs'),{kpiSession}=require('../dist/ka/test/kpi.cjs');
  const byDay=new Map();
  for(const [filename,text] of ka){
    const bytes=new TextEncoder().encode(text),part=(await parseCSV(filename,bytes.buffer)).partition;
    const parts=byDay.get(part.execution)??[];parts.push(part);byDay.set(part.execution,parts);
  }
  const reference=kpiSession({}, {asOf:[...byDay.keys()].sort().at(-1)});
  for(const [,parts] of [...byDay].sort(([a],[b])=>a.localeCompare(b)))reference.add(parts);
  const expectedReport=reference.finish().report;
  for(const dataset of ['backlog','backlogWeekly','booking','bookingWeekly']){
    const fields=['stock','interval','incoming','outgoing','retained','shifts','reentry','newOnly','bookedEvidence','bookedGroup0','bookedGroup1'];
    const values=points=>points.map(({date,values})=>[date,...fields.map(field=>values[field])]);
    assert.deepEqual(values(release.kpi.series[dataset]),values(expectedReport.series[dataset]),dataset);
  }
  assert.equal(release.kpi.series.backlog.find(point=>point.date==='2028-01-10').values.bookedGroup1,1);

  for(const dataset of ['joins','orderLinks','bookingLinks','bookingLinksWeekly']){
    assert.ok(expectedReport.series[dataset].length,dataset);
    assert.deepEqual(release.kpi.series[dataset],expectedReport.series[dataset],dataset+' '+await admin.locator('#week-notes').innerText());
  }
  assert.deepEqual(release.kpi.series.bookingLinks,[
    {date:'2028-01-10',values:{removed:1,confirmed:1,other:0,contradictions:0,missingContext:0,outsideWindow:0}},
  ]);
  assert.doesNotMatch(JSON.stringify(release.kpi.series.bookingLinks),/PRIVATE-/);
  const expectedForecast=new Map(expectedReport.series.forecast.map(point=>[point.date,point.values]));
  assert.ok(release.kpi.series.forecast.some(point=>point.values.expected!==null));
  assert.ok(expectedForecast.get('2029-01-01')?.expected>0,'Rechnungsausgang reicht über den Terminplan hinaus.');
  assert.deepEqual(release.kpi.series.forecast.map(point=>point.date),[...expectedForecast.keys()]);
  for(const point of release.kpi.series.forecast){
    const expected=expectedForecast.get(point.date);assert.ok(expected,point.date);
    const fields=['expected','expectedBefore','expectedSample','plan','actual','remaining','excess','ratio','planVersion','retrospective',
      'standard','fixed','special','monthly','terminations','open','infinite','cases','minutes','effort','fte','capacityGap'];
    for(const field of fields){
      const actual=point.values[field],value=expected[field];
      if(actual===null||value===null)assert.equal(actual,value,point.date+' '+field);
      else assert.ok(Math.abs(actual-value)<1e-9,point.date+' '+field);
    }
  }
  assert.ok(!JSON.stringify(release).includes('SYN-A7'));
  const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html'));
  await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
  for(const [area,expected] of [['backlog','12'],['booking','6']]){
    await viewer.evaluate(area=>location.hash='#'+area,area);
    await viewer.waitForFunction(expected=>document.querySelector('[data-measure="count"] strong')?.textContent.trim()===expected,expected,{timeout:30000});
    if(area==='booking')await viewer.getByText('Buchungsnachweise sind unter „Weitere geprüfte Bestandswerte“ für die belegten Stichtage verfügbar.',{exact:false}).waitFor();
    else await viewer.getByText('Weitere Fachkennzahlen, bisherige Detailansichten und quellenübergreifende Buchungsnachweise sind hier noch nicht verfügbar.',{exact:false}).waitFor();
    await viewer.getByText('Weitere geprüfte Bestandswerte',{exact:true}).click();
    const widget=area==='backlog'?'KA-W025':'KA-W041';
    await viewer.locator(`[data-kpi="${widget}"]`).waitFor({state:'visible'});
    await viewer.locator('[data-kpi="KA-Q-ORDER-LINKS"]').waitFor({state:'visible'});
    if(area==='booking'){
      await viewer.getByLabel('Stichtag',{exact:true}).selectOption('2028-01-10');
      const proof=viewer.locator('[data-kpi="KA-Q-BOOKED"]');
      await proof.waitFor({state:'visible'});
      assert.equal(await proof.locator('dt').filter({hasText:/^Passende Gebucht-Beobachtung$/}).locator('xpath=following-sibling::dd[1]').textContent(),'1');
    }
    await viewer.getByLabel('Stichtag',{exact:true}).selectOption('2028-01-03');
    await viewer.getByText('Diese zusätzlichen Bestandswerte sind für den gewählten älteren Stand oder Fachfilter noch nicht verfügbar.',{exact:true}).waitFor();
  }
  await viewer.evaluate(()=>location.hash='#forecast');
  for(const [field,expected] of [['count','91'],['weight','14']])
    await viewer.waitForFunction(({field,expected})=>document.querySelector(`[data-measure="${field}"] strong`)?.textContent.trim()===expected,
      {field,expected},{timeout:30000});
  await viewer.getByText('Weitere Forecast-, Vergleichs- und Kapazitätskennzahlen sind noch nicht verfügbar.',{exact:false}).waitFor();
  await viewer.getByText('Fachliche Gruppierung',{exact:true}).click();
  await viewer.getByLabel('Gruppenansicht',{exact:true}).selectOption('KA-W061');
  const planGroup=viewer.locator('[data-kpi="KA-W061"] tbody tr').filter({has:viewer.getByText('Strom',{exact:true})});
  await planGroup.waitFor();
  assert.deepEqual(await planGroup.locator('td').allTextContents(),['Strom','84']);
  await viewer.getByText('Weitere geprüfte Planwerte',{exact:true}).click();
  for(const id of ['KA-Q-FORECAST-TOTAL','KA-Q-FORECAST-TERMS','KA-Q-FORECAST-TREND','KA-W060','KA-W064','KA-W065','KA-W066','KA-W067','KA-W068','KA-W070','KA-W071','KA-W072','KA-W073','KA-W074']){
    await viewer.locator(`[data-kpi="${id}"]`).waitFor({state:'visible'});
    assert.equal(await viewer.locator(`[data-kpi="${id}"]`).count(),1,id);
  }
  await viewer.getByLabel('Planstand',{exact:true}).selectOption('2028-01-03');
  await viewer.getByText('Diese zusätzlichen Planwerte sind für den gewählten älteren Stand oder Fachfilter noch nicht verfügbar.',{exact:true}).waitFor();
  await admin.locator('.nav-links a[href="#einstellungen"]').click();
  await admin.locator('#einstellungen a[href="#analysis"]').click();
  await admin.locator('#analysis h1').waitFor();
  for(const [field,value] of Object.entries({month:'01.2028',cases:'240',minutes:'15',hoursPerFte:'120',availableFte:'0.25',arrivals:'2',departures:'3'}))
    await admin.locator('#staff-'+field).fill(value);
  await admin.locator('#staff-risk-weeks').fill('2');await admin.locator('#staff-risk-cases').fill('2');
  await click(admin,'staff-save','Szenario gespeichert');await panel(admin,'wochenlauf');
  await admin.evaluate(()=>{
    const progress=document.querySelector('#week-progress-label');
    window.__reuseEvents=[];
    new MutationObserver(()=>window.__reuseEvents.push(progress.textContent))
      .observe(progress,{childList:true,subtree:true,characterData:true});
  });
  await click(admin,'week-run','Version 2 automatisch veröffentlicht');
  const progress=await admin.evaluate(()=>window.__reuseEvents);
  assert.ok(progress.some(label=>label.includes('Vorhandene Rechnungsabschnitte prüfen')));
  assert.ok(!progress.some(label=>label.includes('KA_001 · Schlüsselpartitionen schreiben')));
  for(const kind of ['KA_003','KA_006'])assert.ok(progress.some(label=>label.includes(kind+' · Vorhandene Bestandsabschnitte prüfen')));

  const updated=await saved(admin,root);
  const next=updated.results.filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name)).map(([,value])=>JSON.parse(value)).sort((a,b)=>a.generation-b.generation).at(-1);
  assert.deepEqual(next.kpi.series.scenario.map(point=>({date:point.date,...point.values})),[
    {date:'2028-01-24',stock:11,incoming:2,outgoing:3},
    {date:'2028-01-31',stock:10,incoming:2,outgoing:3},
  ]);
  const riskReference=kpiSession({}, {asOf:[...byDay.keys()].sort().at(-1),staffPlans:[
    {month:'2028-01',cases:240,minutes:15,hoursPerFte:120,availableFte:0.25,arrivals:2,departures:3,risk:{weeks:2,cases:2}},
  ]});
  for(const [,parts] of [...byDay].sort(([a],[b])=>a.localeCompare(b)))riskReference.add(parts);
  const expectedRisk=riskReference.finish().report.series.outlook;
  assert.ok(expectedRisk.length);
  assert.deepEqual(next.kpi.series.outlook,expectedRisk);
  const capacity=next.kpi.series.forecast.find(point=>point.date==='2028-01-01').values;
  assert.deepEqual([capacity.cases,capacity.minutes,capacity.effort,capacity.fte,capacity.capacityGap],[240,15,60,0.5,30]);
  const damaged=next.kpi.cubeBlocks.KA_003.root.arrays.cells[0].hash;
  await admin.evaluate(async({root,damaged})=>{
    const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root);
    const data=await base.getDirectoryHandle('03_DATA');
    const writable=await(await data.getFileHandle('ka-cube-block-'+damaged+'.json')).createWritable();
    await writable.write('{}');
    await writable.close();
  },{root,damaged});
  await click(admin,'week-resume','Version 3 automatisch veröffentlicht');
  const corrected=await saved(admin,root);
  const repaired=corrected.results.filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name))
    .map(([,value])=>JSON.parse(value)).sort((a,b)=>a.generation-b.generation).at(-1);
  assert.notEqual(repaired.kpi.cubeBlocks.KA_003.root.arrays.cells[0].hash,damaged);
  assert.deepEqual(repaired.kpi.series.backlog,next.kpi.series.backlog);
  assert.equal(new Map(corrected.results).get('ka-cube-block-'+damaged+'.json'),
    new Map(updated.results).get('ka-cube-block-'+damaged+'.json'));
  await viewer.goto(env.url('04_RELEASE/Dashboard.html#backlog'));
  await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
  await viewer.getByText('Weitere geprüfte Bestandswerte',{exact:true}).click();
  await viewer.locator('[data-kpi="KA-W033"]').waitFor({state:'visible'});
  await assertNoCubeHydration(context);
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('WIP: historische Forecast-Rückprüfung nutzt damaligen Rechnungsstand', {timeout:180000}, async()=>{
 const env=await environment();
 try{
  const {csv,name,values}=require('../scripts/fixtures-ka.cjs');
  const extra=[name('KA_001','2028-03-04'),csv('KA_001',[
    values.invoice('SYN-BACKTEST-R1','SYN-BACKTEST-A1','SYN-BACKTEST-V1','15.02.2028',{
      RECHNUNGSSTATUS:'Gebucht',EXPORT_TYP:'DELTA',BIS:'31.01.2028',GESAMTRECHNUNG:'100,00',RESTBETRAG:'0,00',
    }),
    values.invoice('PRIVATE-R0','SYN-BACKTEST-CORRECTED','SYN-BACKTEST-V2','15.02.2028',{
      RECHNUNGSSTATUS:'Gebucht',EXPORT_TYP:'DELTA',BIS:'01.02.2028',GESAMTRECHNUNG:'125,00',RESTBETRAG:'0,00',
    }),
  ])];
  const files=[...ka,extra],context=await env.launch('de-DE'),admin=context.pages()[0],root='SYN-053-BACKTEST';
  await rejectCubeHydration(context);
  await context.addInitScript(()=>{window.__kaLegacyAttempts=0;const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(task,...args){
    if(task&&'month' in task){window.__kaLegacyAttempts++;throw new Error('Bisheriger KA-Analyseworker gesperrt.');}return send.call(this,task,...args);
  };});
  await admin.goto(env.url('01_ADMIN/Admin.html'));await prepare(admin,root,[...files,...Object.entries(fixtures())]);
  await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
  await click(admin,'week-run','Version 1 automatisch veröffentlicht');
  assert.equal(await admin.evaluate(()=>window.__kaLegacyAttempts),0);
  const state=await saved(admin,root),release=state.results.filter(([filename])=>/^ka-view-[a-f0-9]{32}\.json$/.test(filename)).map(([,value])=>JSON.parse(value)).at(-1);
  const {parseCSV}=require('../dist/ka/test/schema.cjs'),{kpiSession}=require('../dist/ka/test/kpi.cjs'),days=new Map();
  for(const [filename,text] of files){const bytes=new TextEncoder().encode(text),part=(await parseCSV(filename,bytes.buffer)).partition;
    const group=days.get(part.execution)??[];group.push(part);days.set(part.execution,group);}
  const reference=kpiSession({}, {asOf:[...days.keys()].sort().at(-1),openEnd:true,planChoice:'before'});
  for(const [,parts] of [...days].sort(([a],[b])=>a.localeCompare(b)))reference.add(parts);
  const expected=reference.finish().report,actualStats=release.kpi.series.invoiceStats.at(-1).values,expectedStats=expected.series.invoiceStats.at(-1).values;
  assert.ok(expectedStats.backtests>0,'Die Fixture muss mindestens eine tatsächlich abgeschlossene Rückprüfung enthalten.');
  assert.equal(actualStats.backtests,expectedStats.backtests);
  assert.ok(Math.abs(actualStats.mae-expectedStats.mae)<1e-9);
  const actual=new Map(release.kpi.series.forecast.map(point=>[point.date,point.values]));
  for(const point of expected.series.forecast.filter(point=>point.values.backtest!==null)){
    const found=actual.get(point.date);assert.ok(found,point.date);
    assert.ok(Math.abs(found.backtest-point.values.backtest)<1e-9,point.date);
    assert.equal(found.backtestActual,point.values.backtestActual,point.date);
  }
  await assertNoCubeHydration(context);assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

test('KA003, KA005 und KA006 veröffentlichen ohne KA001 und bei dessen Schreibfehler', {timeout:180000}, async()=>{
 const env=await environment();
 try{
  const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-053-NO-INVOICE';
  await rejectCubeHydration(context);
  await context.addInitScript(()=>{
    window.__kaLegacyAttempts=0;
    const send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(task,...args){
      if(task && 'month' in task){window.__kaLegacyAttempts++;throw new Error('Der KA-Altworker ist in diesem Test gesperrt.');}
      return send.call(this,task,...args);
    };
  });
  await admin.goto(env.url('01_ADMIN/Admin.html'));
  await prepare(admin,root,ka.filter(([filename])=>!/KA_001/i.test(filename)));
  await choose(admin,root);
  await click(admin,'dashboard-root','Stammordner verbunden');
  await panel(admin,'wochenlauf');
  await click(admin,'week-run','Version 1 automatisch veröffentlicht');
  assert.equal(await admin.evaluate(()=>window.__kaLegacyAttempts),0);
  const state=await saved(admin,root);
  const result=state.results.find(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name));
  const release=JSON.parse(result[1]);
  assert.deepEqual(Object.keys(release.kpi.cubeBlocks).sort(),['KA_003','KA_005','KA_006']);
  assert.equal(release.kpi.series.backlog.at(-1).values.stock,12);
  assert.equal(release.kpi.series.booking.at(-1).values.stock,6);
  assert.equal(release.kpi.series.forecastStats.at(-1).values.appointmentWeight,91);
  assert.ok(release.kpi.series.orderLinks.length);
  assert.ok(release.kpi.series.forecast.every(point=>point.values.actual===null && point.values.expected===null));
  const viewer=await context.newPage();
  await viewer.goto(env.url('04_RELEASE/Dashboard.html#booking'));
  await choose(viewer,root);
  await click(viewer,'dashboard-root-read','Freigaben geprüft');
  await viewer.waitForFunction(()=>document.querySelector('[data-measure="count"] strong')?.textContent.trim()==='6');

  await admin.evaluate(()=>{
    const file=FileSystemDirectoryHandle.prototype.getFileHandle;
    window.__invoiceSpillFailed=false;
    FileSystemDirectoryHandle.prototype.getFileHandle=function(name,options){
      if(!window.__invoiceSpillFailed && options?.create && name.startsWith('history-')){
        window.__invoiceSpillFailed=true;
        throw new DOMException('Synthetischer Fehler beim Schreiben der ersten KA001-Schlüsselpartition','NotAllowedError');
      }
      return file.call(this,name,options);
    };
  });
  await prepare(admin,root,ka.filter(([filename])=>/^KA_001/i.test(filename)));
  await click(admin,'week-run','Version 2 automatisch veröffentlicht');
  assert.equal(await admin.evaluate(()=>window.__invoiceSpillFailed),true);
  const versions=async()=>{
    const current=await saved(admin,root);
    return current.results.filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name))
      .map(([,value])=>JSON.parse(value)).sort((a,b)=>a.generation-b.generation);
  };
  const failed=(await versions()).at(-1);
  assert.equal(failed.kaStatus.KA_001,'missing');
  assert.deepEqual(Object.keys(failed.kpi.cubeBlocks).sort(),['KA_003','KA_005','KA_006']);
  assert.deepEqual(failed.kpi.series.orderLinks,release.kpi.series.orderLinks);
  assert.equal(failed.kpi.series.bookingLinks,undefined);
  await click(admin,'week-resume','Version 3 automatisch veröffentlicht');
  const recovered=(await versions()).at(-1);
  assert.ok(recovered.kpi.cubeBlocks.KA_001);
  assert.equal(recovered.kaStatus?.KA_001,undefined);
  assert.equal(recovered.kpi.series.bookingLinks.at(-1).values.confirmed,1);
  assert.equal(await admin.evaluate(()=>window.__kaLegacyAttempts),0);
  await assertNoCubeHydration(context);
  assert.deepEqual(env.errors,[]);
  assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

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
  assert.equal(Object.hasOwn(release.kpi.series.backlog.at(-1).values,'incoming'),false);
  const {parseCSV}=require('../dist/ka/test/schema.cjs'),{kpiSession}=require('../dist/ka/test/kpi.cjs');
  const byDay=new Map();
  for(const [filename,text] of ka){
    const bytes=new TextEncoder().encode(text),part=(await parseCSV(filename,bytes.buffer)).partition;
    const parts=byDay.get(part.execution)??[];parts.push(part);byDay.set(part.execution,parts);
  }
  const reference=kpiSession({}, {asOf:[...byDay.keys()].sort().at(-1)});
  for(const [,parts] of [...byDay].sort(([a],[b])=>a.localeCompare(b)))reference.add(parts);
  const expectedForecast=new Map(reference.finish().report.series.forecast.map(point=>[point.date,point.values]));
  assert.ok(release.kpi.series.forecast.some(point=>point.values.expected!==null));
  for(const point of release.kpi.series.forecast){
    const expected=expectedForecast.get(point.date);assert.ok(expected,point.date);
    for(const field of ['expected','expectedBefore','expectedSample']){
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
    await viewer.getByText('Weitere Fachkennzahlen, bisherige Detailansichten und quellenübergreifende Buchungsnachweise sind hier noch nicht verfügbar.',{exact:false}).waitFor();
    await viewer.getByText('Weitere geprüfte Bestandswerte',{exact:true}).click();
    const widget=area==='backlog'?'KA-W025':'KA-W041';
    await viewer.locator(`[data-kpi="${widget}"]`).waitFor({state:'visible'});
    await viewer.getByLabel('Stichtag',{exact:true}).selectOption('2028-01-03');
    await viewer.getByText('Diese zusätzlichen Bestandswerte sind für den gewählten älteren Stand oder Fachfilter noch nicht verfügbar.',{exact:true}).waitFor();
  }
  await viewer.evaluate(()=>location.hash='#forecast');
  for(const [field,expected] of [['count','91'],['weight','14']])
    await viewer.waitForFunction(({field,expected})=>document.querySelector(`[data-measure="${field}"] strong`)?.textContent.trim()===expected,
      {field,expected},{timeout:30000});
  await viewer.getByText('Weitere Forecast-, Vergleichs- und Kapazitätskennzahlen sind noch nicht verfügbar.',{exact:false}).waitFor();
  await viewer.getByText('Weitere geprüfte Planwerte',{exact:true}).click();
  for(const id of ['KA-Q-FORECAST-TOTAL','KA-Q-FORECAST-TERMS','KA-Q-FORECAST-TREND','KA-W074']){
    await viewer.locator(`[data-kpi="${id}"]`).waitFor({state:'visible'});
    assert.equal(await viewer.locator(`[data-kpi="${id}"]`).count(),1,id);
  }
  await viewer.getByLabel('Planstand',{exact:true}).selectOption('2028-01-03');
  await viewer.getByText('Diese zusätzlichen Planwerte sind für den gewählten älteren Stand oder Fachfilter noch nicht verfügbar.',{exact:true}).waitFor();
  await assertNoCubeHydration(context);
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
 }finally{await env.close();}
});

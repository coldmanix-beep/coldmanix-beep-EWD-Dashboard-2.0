'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,prepare,choose,click,panel,saved}=require('./browser-harness.cjs');
const {csv,name,row}=require('../scripts/fixtures-lw051.cjs');
const {publishedSource}=require('./published-lw.cjs');

test('LW003: 52 überlappende Wochen und Folgeimport zählen jeden Vorgang einmal',{timeout:240000},async()=>{
 const environmentState=await environment();
 try{
  const context=await environmentState.launch('de-DE'), admin=context.pages()[0], root='SYN-LW053-WEEKLY';
  const day=week=>new Date(Date.UTC(2025,11,15+week*7)).toISOString().slice(0,10);
  const local=iso=>iso.split('-').reverse().join('.');
  function record(id,created,status){
    return {...row('LW_003',0),GPKUWECHSELID:'PRIVATE-LW053-'+id,TAG:local(created),
      ANGELEGTAM:local(created)+' 10:00:00',PROZESS_STATUS:status};
  }
  const sources=Array.from({length:52},(_,i)=>[name('LW_003',day(i),i===0),csv('LW_003',[
    record('OVERLAP',day(0),i<26?'Synthetisch wartet':'Synthetisch verarbeitet'),
    record(i,day(i),'Synthetisch verarbeitet'),
  ])]);
  await admin.goto(environmentState.url('01_ADMIN/Admin.html'));
  await prepare(admin,root,sources);
  await choose(admin,root);
  await click(admin,'dashboard-root','Stammordner verbunden');
  await panel(admin,'wochenlauf');
  await click(admin,'week-run','Version 1 automatisch veröffentlicht');
  async function check(weeks,total){
    const files=await saved(admin,root);
    const release=files.results.filter(([filename])=>/^ka-view-[a-f0-9]{32}\.json$/.test(filename))
      .map(([,value])=>JSON.parse(value)).sort((a,b)=>a.generation-b.generation).at(-1);
    const source=publishedSource(files,release,'LW_003');
    assert.equal(source.publicSummary.metrics['LW3-K01'],total);
    assert.deepEqual(source.provenance.nominalDates,Array.from({length:weeks},(_,i)=>day(i)));
    for(const [,value] of files.results)assert.doesNotMatch(value,/PRIVATE-LW053-/);
    return release;
  }
  assert.equal((await check(52,53)).generation,1);
  await prepare(admin,root,[[name('LW_003',day(52)),csv('LW_003',[
    record('OVERLAP',day(0),'Synthetisch später korrigiert'),
    record(52,day(52),'Synthetisch verarbeitet'),
  ])]]);
  await click(admin,'week-run','Version 2 automatisch veröffentlicht');
  assert.equal((await check(53,54)).generation,2);
  await click(admin,'week-run','Die aktuelle Freigabe ist bereits vorhanden');
  assert.equal((await check(53,54)).generation,2);
  const viewer=await context.newPage();
  await viewer.goto(environmentState.url('04_RELEASE/Dashboard.html#lw-003'));
  await choose(viewer,root);
  await click(viewer,'dashboard-root-read','Freigaben geprüft');
  await viewer.waitForFunction(()=>document.querySelector('[data-widget="LW3-W01"] .lw-kpi-value')?.textContent.trim()==='54');
  assert.deepEqual(environmentState.errors,[]);
  assert.deepEqual(environmentState.external,[]);
 }finally{await environmentState.close();}
});

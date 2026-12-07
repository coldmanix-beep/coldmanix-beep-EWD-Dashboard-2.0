'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,prepare,choose,click,panel}=require('./browser-harness.cjs');
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');

test('KA001 BASE und DELTA zeigen korrelierte Filter und historische Finanzwerte',{timeout:240000},async()=>{
  const env=await environment();
  try {
    const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-KA053-CORRELATED';
    const invoice=(id,contract,sector,type,amount,day,delivery)=>values.invoice('SYN-'+id,'SYN-A-'+id,'SYN-'+contract,day,{
      EXPORT_TYP:delivery,RECHNUNGSSTATUS:'Gebucht',VERTRAGSART:sector,RECHNUNGSART:type,
      GESAMTRECHNUNG:amount+',00',RESTBETRAG:'0,00',
    });
    const base=[invoice('R1','V1','Belief_S','JVA','100','02.11.2026','BASE'),
      invoice('R2','V1','Belief_S','JVA','200','03.11.2026','BASE'),
      invoice('R3','V2','Belief_G','SR','300','04.11.2026','BASE'),
      invoice('R4','V3','Belief_S','SR','400','05.11.2026','BASE')];
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await admin.evaluate(()=>{history.replaceState(null,'','?synthetic-ka001-spill=1');
      const post=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(task,...args){if(task&&'month' in task)throw Error('Alt-Analyseworker unerwartet');return post.call(this,task,...args);};});
    await prepare(admin,root,[[name('KA_001','2026-12-07'),csv('KA_001',base)]]);
    await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
    await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
    const metric=async (field,expected)=>assert.match((await viewer.locator('[data-measure="'+field+'"]').innerText()).replace(/\u00a0/g,' '),expected);
    await metric('count',/4/);await metric('contracts',/3/);await metric('volume',/1\.000,00/);
    await viewer.locator('#ka-filter-panel summary').click();
    await viewer.locator('[data-dimension="sector"] summary').click();await viewer.getByLabel('Strom',{exact:true}).check();
    await viewer.locator('[data-dimension="invoice"] summary').click();await viewer.getByLabel('Turnusrechnung',{exact:true}).check();
    await metric('count',/2/);await metric('contracts',/1/);await metric('volume',/300,00/);
    await prepare(admin,root,[[name('KA_001','2026-12-14'),csv('KA_001',[
      invoice('R2','V1','Belief_S','SR','250','03.11.2026','DELTA'),
      invoice('R5','V1','Belief_S','JVA','50','06.11.2026','DELTA')])]]);
    await click(admin,'week-run','Version 2 automatisch veröffentlicht');
    await viewer.reload();await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
    await metric('count',/5/);await metric('contracts',/3/);await metric('volume',/1\.100,00/);
    await viewer.locator('#ka-filter-panel summary').click();
    await viewer.locator('[data-dimension="sector"] summary').click();await viewer.getByLabel('Strom',{exact:true}).check();
    await viewer.locator('[data-dimension="invoice"] summary').click();await viewer.getByLabel('Turnusrechnung',{exact:true}).check();
    await metric('count',/2/);await metric('contracts',/1/);await metric('volume',/150,00/);
    await viewer.getByLabel('Quellstand',{exact:true}).selectOption('2026-12-07');
    await metric('volume',/300,00/);
    assert.deepEqual(env.errors,[]);
  } finally {await env.close();}
});

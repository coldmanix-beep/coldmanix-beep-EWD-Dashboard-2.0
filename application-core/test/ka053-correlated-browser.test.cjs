'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,prepare,choose,click,panel,saved,rejectCubeHydration,assertNoCubeHydration}=require('./browser-harness.cjs');
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');

test('KA001 BASE und DELTA zeigen korrelierte Filter und historische Finanzwerte',{timeout:240000},async()=>{
  const env=await environment();
  try {
    const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-KA053-CORRELATED';
    await rejectCubeHydration(context);
    const invoice=(id,contract,sector,type,amount,day,delivery)=>values.invoice('SYN-'+id,'SYN-A-'+id,'SYN-'+contract,day,{
      EXPORT_TYP:delivery,RECHNUNGSSTATUS:'Gebucht',VERTRAGSART:sector,RECHNUNGSART:type,
      GESAMTRECHNUNG:amount+',00',RESTBETRAG:'0,00',
    });
    const base=[invoice('R1','V1','Belief_S','JVA','100','02.11.2026','BASE'),
      invoice('R2','V1','Belief_S','JVA','200','03.11.2026','BASE'),
      invoice('R3','V2','Belief_G','SR','300','04.11.2026','BASE'),
      invoice('R4','V3','Belief_S','SR','400','05.11.2026','BASE')];
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await admin.evaluate(()=>{history.replaceState(null,'','?synthetic-ka001-spill=1&synthetic-cube-block-bytes=512');
      const post=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(task,...args){if(task&&'month' in task)throw Error('Alt-Analyseworker unerwartet');return post.call(this,task,...args);};});
    await prepare(admin,root,[[name('KA_001','2026-12-07'),csv('KA_001',base)]]);
    await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
    await admin.evaluate(()=>{
      window.__syntheticProgress=[];
      window.__syntheticWindows=[];
      const label=document.querySelector('#week-progress-label');
      new MutationObserver(()=>{
        window.__syntheticProgress.push(label.textContent);
        window.__syntheticWindows.push({label:label.textContent,determinate:document.querySelector('#week-progress').hasAttribute('value')});
      }).observe(label,{childList:true,characterData:true,subtree:true});
    });
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    const progress=await admin.evaluate(()=>window.__syntheticProgress);
    assert.ok(progress.some(label=>label.includes('Aktuelle Filterzellen')&&label.includes('bestätigt')));
    assert.ok(progress.some(label=>label.includes('Aktuelle Vertragszuordnungen')&&label.includes('bestätigt')));
    assert.ok(progress.some(label=>label.includes('Aktuelle Vertragsmuster')&&label.includes('bestätigt')));
    const windows=await admin.evaluate(()=>window.__syntheticWindows);
    assert.ok(windows.some(record=>record.label.includes('Aktuelle Filterzellen')&&record.label.endsWith('Datensätze · 4')&&!record.determinate));
    const persisted=await saved(admin,root),snapshot=new Map(persisted.results);
    const metricFile=persisted.data.find(([name])=>/^ka-performance-.*-end\.json$/.test(name));
    const runMetric=await require('../dist/ka/test/ledger.cjs').unseal(metricFile[1]);
    assert.ok(runMetric.phases.some(phase=>phase.phase.includes('Aktuelle Filterzellen')&&phase.rows===4&&phase.state==='beendet'));
    assert.equal(runMetric.invoiceWindow.configuredLeafBytes,6*1024*1024);
    assert.ok(runMetric.invoiceWindow.observedMaxKeys>=1&&runMetric.invoiceWindow.observedMaxKeys<=4);
    assert.ok(runMetric.invoiceWindow.observedLeaves>=1);
    const marker=JSON.parse([...snapshot].find(([name])=>name.endsWith('.ok.json'))[1]);
    const release=JSON.parse(snapshot.get('ka-view-'+marker.id+'.json'));
    const index=release.kpi.cubeBlocks.KA_001, blocks=index.root.arrays.cells;
    assert.ok(blocks.length>=2);
    const positions=[]; let offset=0;
    for (const block of blocks) {positions.push([offset,offset+block.count]);offset+=block.count;}
    const memberships=index.root.arrays.contracts.flatMap(block=>JSON.parse(snapshot.get('ka-cube-block-'+block.hash+'.json')).items);
    assert.ok(memberships.some(group=>positions.filter(([start,end])=>group.cells.some(id=>id>=start&&id<end)).length>=2));
    const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
    await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
    const metric=async (field,expected)=>{
      await viewer.waitForFunction(({field,expected})=>
        document.querySelector('[data-measure="'+field+'"] strong')?.textContent.replace(/\u00a0/g,' ').trim()===expected,
        {field,expected});
    };
    await metric('count','4');await metric('contracts','3');await metric('volume','1.000,00 €');
    await viewer.locator('#from').fill('03.11.2026');
    await viewer.locator('#to').fill('04.11.2026');
    await metric('count','2');await metric('contracts','2');await metric('volume','500,00 €');
    await viewer.locator('#reset-filters').click();
    await metric('count','4');await metric('contracts','3');await metric('volume','1.000,00 €');
    await viewer.locator('#ka-filter-panel > summary').click();
    await viewer.locator('[data-dimension="sector"] summary').click();await viewer.getByLabel('Strom',{exact:true}).check();
    await viewer.locator('[data-dimension="invoice"] summary').click();await viewer.getByLabel('Turnusrechnung',{exact:true}).check();
    await metric('count','2');await metric('contracts','1');await metric('volume','300,00 €');
    await viewer.locator('#ka-block-quality > summary').click();
    const qualityRow=viewer.locator('#ka-block-quality tr').filter({hasText:'Rechnungen mit gültigem Gesamtbetrag'});
    await qualityRow.locator('td').nth(1).getByText('2',{exact:true}).waitFor();
    await viewer.locator('#ka-block-latency > summary').click();
    await viewer.waitForFunction(()=>{
      const rows=[...document.querySelectorAll('#ka-block-latency [data-kind="raw"] tbody tr')].map(row=>[...row.querySelectorAll('td')].map(cell=>cell.textContent));
      return JSON.stringify(rows)===JSON.stringify([['2','1'],['3','1']]);
    });
    await viewer.waitForFunction(()=>{
      const cells=[...document.querySelectorAll('#ka-block-latency [data-kind="classes"] tbody tr:first-child td')].map(cell=>cell.textContent);
      return JSON.stringify(cells)===JSON.stringify(['0–30 Tage','2','100']);
    });
    await viewer.locator('#ka-block-grouping > summary').click();
    await viewer.locator('#ka-block-grouping select').first().selectOption('invoice');
    await viewer.locator('#ka-block-grouping select').nth(1).selectOption('sector');
    const groupRow=viewer.locator('#ka-block-grouping tr').filter({hasText:'Turnusrechnung'}).filter({hasText:'Strom'});
    await groupRow.getByText('300,00 €',{exact:false}).waitFor();
    await viewer.getByLabel('Schlussrechnung',{exact:true}).check();
    await metric('count','3');await metric('contracts','2');await metric('volume','700,00 €');
    await viewer.getByLabel('Schlussrechnung',{exact:true}).uncheck();
    await metric('count','2');await metric('contracts','1');await metric('volume','300,00 €');
    await prepare(admin,root,[[name('KA_001','2026-12-14'),csv('KA_001',[
      invoice('R2','V1','Belief_S','SR','250','03.11.2026','DELTA'),
      invoice('R5','V1','Belief_S','JVA','50','06.11.2026','DELTA')])]]);
    await click(admin,'week-run','Version 2 automatisch veröffentlicht');
    await viewer.reload();await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
    await metric('count','5');await metric('contracts','3');await metric('volume','1.100,00 €');
    await viewer.locator('#ka-filter-panel > summary').click();
    await viewer.locator('[data-dimension="sector"] summary').click();await viewer.getByLabel('Strom',{exact:true}).check();
    await viewer.locator('[data-dimension="invoice"] summary').click();await viewer.getByLabel('Turnusrechnung',{exact:true}).check();
    await metric('count','2');await metric('contracts','1');await metric('volume','150,00 €');
    await viewer.locator('#ka-block-timeline > summary').click();
    const timeValues=async (amount,median)=>viewer.waitForFunction(({amount,median})=>{
      const rows=[...document.querySelectorAll('#ka-block-timeline tbody tr')];
      if(rows.length!==1)return false;
      const cells=[...rows[0].querySelectorAll('td')].map(cell=>cell.textContent.replace(/\u00a0/g,' ').trim());
      return cells[1]==='2'&&cells[2]==='1'&&cells[3]===amount&&cells[7]===median;
    },{amount,median});
    await timeValues('150,00 €','4');
    await viewer.locator('#board tr').filter({hasText:'Rechnungsvolumen'}).getByText('−150,00 €',{exact:false}).waitFor();
    await viewer.getByLabel('Quellstand',{exact:true}).selectOption('2026-12-07');
    await metric('volume','300,00 €');
    await timeValues('300,00 €','2,5');
    await admin.locator('.nav-links a[href="#sicherung"]').click();
    await choose(admin,'SYN-KA053-CORRELATED-BACKUP');
    await click(admin,'system-backup','Sicherungsteile geprüft');
    await click(admin,'restore-source','Sicherung gewählt');
    await choose(admin,'SYN-KA053-CORRELATED-DATA');
    await click(admin,'restore-data','Leerer Datenordner gewählt');
    await choose(admin,'SYN-KA053-CORRELATED-RESULTS');
    await click(admin,'restore-results','Leerer Ergebnisordner gewählt');
    admin.once('dialog',dialog=>dialog.accept());
    await click(admin,'system-restore','Teile wiederhergestellt');
    const restored=await context.newPage();
    await restored.goto(env.url('04_RELEASE/Dashboard.html#output'));
    await choose(restored,'SYN-KA053-CORRELATED-RESULTS');
    await click(restored,'folder','Freigaben geprüft');
    await restored.waitForFunction(()=>document.querySelector('[data-measure="count"] strong')?.textContent==='5');
    await assertNoCubeHydration(context);
    assert.deepEqual(env.errors,[]);
  } finally {await env.close();}
});

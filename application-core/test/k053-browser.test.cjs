const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment, panel}=require('./browser-harness.cjs');
const {headerRevisions,exportContracts,sourceStrategy}=require('../dist/ka/test/export-contract.cjs');

test('Unterstützte Importprofile lassen sich per Tastatur lesen und schließen',async()=>{
 const env=await environment();
 try{
   const context=await env.launch('de-DE'),page=context.pages()[0];
   await page.goto(env.url('01_ADMIN/Admin.html'));
   await panel(page,'wochenlauf');
   const summary=page.locator('#import-profiles summary'),rows=page.locator('#import-profile-table tbody tr');
   await summary.focus();await summary.press('Enter');
   assert.equal(await rows.count(),Object.keys(exportContracts).reduce((n,kind)=>n+headerRevisions(kind).length,1));
   for(const kind of Object.keys(exportContracts)){
     const matches=rows.filter({has:page.getByRole('cell',{name:kind,exact:true})});
     for(const [index,header] of headerRevisions(kind).entries()){
       const row=matches.nth(index);
       assert.equal(await row.isVisible(),true);
       const cells=await row.locator('td').allTextContents();
       assert.equal(cells[4],sourceStrategy(kind));
       assert.equal(Number(cells[2]),header.length);
     }
   }
   const downloadPromise=page.waitForEvent('download');
   await page.getByRole('button',{name:'LW_005 Revision 2 BASE CSV herunterladen'}).click();
   const download=await downloadPromise;
   assert.match(download.suggestedFilename(),/^LW_005_NEUKUNDENGEWINNUNG_BASE_\d{4}-\d{2}-\d{2}\.csv$/);
   const data=await require('node:fs/promises').readFile(await download.path(),'utf8');
   assert.equal(data,require('../dist/ka/test/import-template.cjs').csvHeader(headerRevisions('LW_005')[0]));   assert.match(await rows.last().innerText(),/Noch nicht freigeschaltet/);
   if(process.env.EWD_K053_SCREENSHOT) await page.locator('#import-profiles').screenshot({path:process.env.EWD_K053_SCREENSHOT});
   await summary.press('Space');assert.equal(await rows.first().isVisible(),false);
   assert.deepEqual(env.errors,[]);
 }finally{await env.close();}
});

test('Importlauf meldet Byte, Partitionen und Datensätze getrennt vor der Freigabe',async()=>{
 const {prepare,choose,click,saved}=require('./browser-harness.cjs');
 const {name,csv,row}=require('../scripts/fixtures-lw051.cjs');
 const env=await environment();
 try{
   const ctx=await env.launch('de-DE'),page=ctx.pages()[0],root='SYN-K053-PHASEN';
   await page.goto(env.url('01_ADMIN/Admin.html'));
   await prepare(page,root,[[name('LW_003','2026-12-07',true),csv('LW_003',[row('LW_003',0),row('LW_003',1)])]]);
   await choose(page,root);await click(page,'dashboard-root','Stammordner verbunden');await panel(page,'wochenlauf');
   await page.evaluate(()=>{
     const label=document.querySelector('#week-progress-label'),bar=document.querySelector('#week-progress');
     window.samples=[];
     new MutationObserver(()=>window.samples.push([label.textContent,bar.hasAttribute('value')])).observe(label,{childList:true});
   });
   await click(page,'week-run','Version 1 automatisch veröffentlicht');
   const snapshot=await saved(page,root);
   const report=snapshot.data.find(([name])=>name.endsWith('-file-0.json'));
   const record=JSON.parse(JSON.parse(report[1]).payload);
   assert.equal(record.sourceRead,3*record.size,'Original prüfen, CSV lesen und Original rücklesen');
   assert.equal(record.acceptedRows,2);
   const samples=await page.evaluate(()=>window.samples);
   assert.ok(samples.some(([text])=>text.includes('Byte')),JSON.stringify(samples));
   assert.ok(samples.some(([text,known])=>text.includes('Gespeicherte und geprüfte Partitionen')&&!known));
   assert.ok(samples.some(([text])=>text.includes('Gelesene Datensätze')));
   const staged=samples.findIndex(([text])=>text.includes('Im Parser übernommene Datensätze · Freigabe offen'));
   assert.ok(staged>=0);
   assert.ok(samples.slice(staged+1).some(([text])=>text.includes('Freigabe bestätigt')));
 }finally{await env.close();}
});

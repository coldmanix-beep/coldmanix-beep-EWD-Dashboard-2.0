'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const out=name=>require('../dist/ka/test/'+name+'.cjs'),{scratch}=require('./fs-scratch.cjs');
const {environment,prepare,choose,click,rejectCubeHydration,assertNoCubeHydration}=require('./browser-harness.cjs');
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');
const memory=()=>{const files=new Map();return {files,names:async()=>[...files.keys()],read:async name=>{assert.ok(files.has(name),name);return files.get(name);},create:async(name,text)=>{assert.ok(!files.has(name));files.set(name,text);},completeEmpty:async(name,text)=>{assert.equal(files.get(name),'');files.set(name,text);}};};
test('KA003: geprüfte Snapshotblöcke zeigen Bestände und Bewegungen ohne Hydrierung',{timeout:120000},async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-snapshot-view-')),env=await environment();
 try{
  const days=['2026-11-02','2026-11-09','2026-11-16'];
  const item=(id,contract,detail={})=>values.order('PRIVATE-ORDER-'+id,'PRIVATE-CONTRACT-'+contract,{Sparte:'Strom',...detail});
  const rows=[[item('A','1',{Fehlergrund:'Text A'}),item('B','2')],[item('A','1',{Fehlergrund:'Text B'}),item('C','2')],[item('A','1',{Fehlergrund:'Text B'}),item('B','2'),item('D','3')]];
  const data=memory(),ledger=await new (out('ledger').KaLedger)(data).open(),audit=out('analysis').analysisSession('2026-11');
  for(let i=0;i<days.length;i++){const p=await out('schema').parseCSV(name('KA_003',days[i]),new TextEncoder().encode(csv('KA_003',rows[i])).buffer);await ledger.import(p);audit.add([p.partition]);}
  const target=memory(),index=await out('ka-snapshot-cube-stream').stageSnapshotCube('KA_003',ledger.active(),ledger,scratch(dir),target,[],undefined,2048);
  const report={version:2,profile:'ka-0.4.7-finance-v2',cube:{version:4,profile:'ka-0.4.7-finance-v2',sources:{}},cubeBlocks:{KA_003:index},series:{}};
  await out('publication').publish(target,out('publication').makeDraft(audit.finish(),'wide',report));
  for(const text of target.files.values())assert.doesNotMatch(text,/PRIVATE-(?:ORDER|CONTRACT)/);
  const context=await env.launch('de-DE');await rejectCubeHydration(context);const page=context.pages()[0],root='SYN-KA003-BLOCKS';
  await page.goto(env.url('04_RELEASE/Dashboard.html#backlog'));await prepare(page,root,[]);
  await page.evaluate(async({root,files})=>{const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root),results=await base.getDirectoryHandle('04_RELEASE');for(const [name,text] of files){const stream=await(await results.getFileHandle(name,{create:true})).createWritable();await stream.write(text);await stream.close();}},{root,files:[...target.files]});
  await choose(page,root);await click(page,'dashboard-root-read','Freigaben geprüft');
  const metric=async(field,value)=>page.waitForFunction(({field,value})=>document.querySelector('[data-measure="'+field+'"] strong')?.textContent===value,{field,value});
  await metric('count','3');await metric('contracts','3');
  const row=page.locator('#board tr').filter({hasText:'Bestand'});await row.getByText('2',{exact:true}).waitFor();await row.getByText('3',{exact:true}).waitFor();
  await page.locator('#ka-filter-panel').evaluate(element=>element.open=true);await page.getByLabel('Stichtag',{exact:true}).selectOption(days[1]);await metric('count','2');await metric('contracts','2');
  await page.locator('#board tr').filter({hasText:'Textänderungen'}).getByText('1',{exact:true}).waitFor();
  await page.locator('#board tr').filter({hasText:'Zugänge'}).getByText('1',{exact:true}).waitFor();
  await page.locator('#board tr').filter({hasText:'Abgänge'}).getByText('1',{exact:true}).waitFor();
  const sector=page.locator('.multi-filter[data-dimension="sector"]');await sector.locator('summary').click();
  await sector.getByRole('checkbox',{name:'Strom',exact:true}).check();await metric('count','2');
  await page.getByText('Fachliche Gruppierung',{exact:true}).click();
  await page.getByLabel('Gruppenansicht',{exact:true}).selectOption('KA-Q-BACKLOG-COMPANY');
  const grouped=page.locator('[data-kpi="KA-Q-BACKLOG-COMPANY"] tbody tr');
  await grouped.first().waitFor();
  assert.deepEqual(await grouped.first().locator('td').allTextContents(),['SYN-Süd','2','2']);
  assert.match(await page.locator('#board').innerText(),/Buchungsnachweise.*nicht verfügbar/);
  await assertNoCubeHydration(context);assert.deepEqual(env.errors,[]);
 }finally{await env.close();await fs.rm(dir,{recursive:true,force:true});}
});

'use strict';
const fs=require('node:fs/promises');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const root=process.cwd();
const ka=require(join(root,'scripts/fixtures-ka.cjs')), lw=require(join(root,'scripts/fixtures-lw051.cjs'));
const {environment,prepare,seedFromFiles,choose,click,panel,saved}=require(join(root,'test/browser-harness.cjs'));
const {publishedSource}=require(join(root,'test/published-lw.cjs'));
const quantities={KA_001:12000,KA_003:512,KA_006:2500,LW_002:1200,LW_003:8000,LW_005:8000,LW_006:2500,LW_007:1800};
function invoice(i,role='BASE',amount='10,00'){
 return ka.values.invoice('SYN-R'+i,'SYN-A'+i,'SYN-V'+Math.floor(i/3),'03.11.2026',{
  EXPORT_TYP:role,RECHNUNGSSTATUS:'Gebucht',RECHNUNGSART:i%2?'JVA':'SR',GESAMTRECHNUNG:amount,RESTBETRAG:'0,00'});
}
function snapshot(day,count=quantities.KA_003) {
 return ka.csv('KA_003',Array.from({length:count},(_,i)=>ka.values.order('SYN-A'+i,'SYN-V'+Math.floor(i/16),{
  Sparte:i%2?'Gas':'Strom',Gesellschaft:'SYN-C'+i%4,Abrechnungsmonat:day.slice(0,7),
  Abrechnungssperre:i%3?'Nein':'Ja',Fehlergrund:i%5?'':'SYN-Prüfung'})));
}
function sourceRows(k){
 const examples=lw.sourceRows(k);
 return Array.from({length:quantities[k]},(_,i)=>{
  const row={...examples[i%examples.length]};
  for(const field of ['GPKUWECHSELID','CRMAUFTRAGSID','KUENDIGUNG_ID','KUENDIGUNG_ANTWORT_ID','ANMELDUNG_ID','ANMELDUNG_ANTWORT_ID','ANTWORT_ID']){
   if(row[field])row[field]+='-'+i;
  }
  return row;
 });
}
(async()=>{
 const variant=process.argv[2], env=await environment(), temp=await fs.mkdtemp('/tmp/ewd-053-moderate-fixtures-');
 try{
  const context=await env.launch('de-DE'), admin=context.pages()[0], synth='SYN-053-MODERATE';
  await admin.goto(env.url('01_ADMIN/Admin.html'));
  await prepare(admin,synth,[]);
  const history=Array.from({length:16},(_,i)=>new Date(Date.UTC(2026,7,24+7*i)).toISOString().slice(0,10));
  const first=[
   [ka.name('KA_001','BASE_2026-12-07'),ka.csv('KA_001',Array.from({length:quantities.KA_001},(_,i)=>invoice(i)))],
   ...history.map(day=>[ka.name('KA_003',day),snapshot(day)]),
   [ka.name('KA_005','2026-12-07'),ka.csv('KA_005',[ka.values.forecast(7,'zum Monatsende')])],
   [ka.name('KA_006','2026-12-07'),ka.csv('KA_006',Array.from({length:quantities.KA_006},(_,i)=>({...invoice(i,'SNAPSHOT'),RECHNUNGSSTATUS:'Entwurf'})))],
   ...lw.kinds.map(k=>[lw.name(k,'2026-12-07',true),lw.csv(k,sourceRows(k))]),
   ['Prozess-Status_20261130_120000.csv',lw.csv('REF_001',lw.references())],
  ];
  const follow=[
   [ka.name('KA_001','2026-12-14'),ka.csv('KA_001',[invoice(1,'DELTA','20,00')])],
   [ka.name('KA_003','2026-12-14'),snapshot('2026-12-14',513)],
  ];
  async function seed(files){
   for(const [name,text] of files)await fs.writeFile(join(temp,name),text);
   return seedFromFiles(admin,synth,files.map(([name])=>join(temp,name)));
  }
  let sourceBytes=await seed(first);
  await choose(admin,synth);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
  const cdp=await context.newCDPSession(admin);
  let before;
  for (const [generation,label] of [[1,'Erstimport'],[2,'Folgeimport']]) {
   if(generation===2)sourceBytes=await seed(follow);
   let heapPeak=0, sampling=false;
   const interval=setInterval(async()=>{
     if(sampling)return;sampling=true;
     try {heapPeak=Math.max(heapPeak,(await cdp.send('Runtime.getHeapUsage')).usedSize);}
     catch{} finally{sampling=false;}
   },250);
   const started=performance.now();
   try{
    await click(admin,'week-run');
    const status='Version '+generation+' automatisch veröffentlicht';
    await admin.waitForFunction(value=>document.querySelector('#status').textContent.includes(value),status,{timeout:210000});
   }catch(error){throw new Error(await admin.locator('#status').textContent(),{cause:error});}
   finally{clearInterval(interval);}
   const wallMs=Math.round(performance.now()-started);
   const files=await saved(admin,synth);
   const release=files.results.filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name))
    .map(([,value])=>JSON.parse(value)).find(item=>item.generation===generation);
   assert.equal(Object.keys(release.weekly.sources).length,10);
   assert.equal(publishedSource(files,release,'LW_003').publicSummary.metrics['LW3-K01'],quantities.LW_003);
   assert.equal(release.rows.at(-1).totals.KA_003,generation===1?512:513);
   if(before)for(const [name,value] of before.results)assert.equal(new Map(files.results).get(name),value);
   before=files;
   const trace=files.data.filter(([name])=>/^ka-performance-.*-end\.json$/.test(name))
     .map(([,value])=>JSON.parse(JSON.parse(value).payload)).sort((a,b)=>a.at.localeCompare(b.at)).at(-1);
   const total=field=>trace.phases.reduce((v,p)=>v+(p[field]??0),0);
   console.log(JSON.stringify({profile:'heterogeneous-medium',variant,label,sourceBytes,quantities,wallMs,traceMs:Math.round(trace.ms),
    reads:total('readBytes'),writes:total('writtenBytes'),ioOperations:total('operations'),workerElapsedMs:Math.round(total('workerMs')),
    heartbeatMaxMs:Math.round(trace.heartbeatMaxMs??0),heapPeak,displayCost:trace.displayCost??null}));
  }
  const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
  await choose(viewer,synth);await click(viewer,'dashboard-root-read','Freigaben geprüft');
  const ni=new Intl.NumberFormat('de-DE');
  for(const [field,expected] of [['count',ni.format(12000)],['contracts',ni.format(4000)],['volume','120.010,00 €']]){
   await viewer.waitForFunction(({field,expected})=>
    document.querySelector('[data-measure="'+field+'"] strong')?.textContent.replace(/\u00a0/g,' ').trim()===expected,{field,expected});
  }
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.external,[]);
  console.log(JSON.stringify({profile:'heterogeneous-medium',variant,result:'PASS'}));
 }finally{await env.close();await fs.rm(temp,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
// Synthetic developer fixtures only, no source CSVs or real IDs.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{performance}=require('node:perf_hooks');
const {previewLw}=require('../dist/ka/test/lw-preview.cjs');
const {lwProfiles,nativeLwContract}=require('../dist/ka/test/export-contract.cjs');
const {stageLw,lwStageRegistry}=require('../dist/ka/test/lw-stage.cjs');
const {activateLwBase,lwBaseRegistry,verifyLwBase}=require('../dist/ka/test/lw-base.cjs');
const {refreshLwHistory,readLwHistory}=require('../dist/ka/test/lw-history.cjs');
const {archiveLwBase,lwArchiveStates}=require('../dist/ka/test/lw-archive.cjs');
const {Readable}=require('node:stream'),{pipeline}=require('node:stream/promises');
const {saveRef,versions}=require('../dist/ka/test/ref001.cjs');

const mib=1048576,rows=Number(process.env.EWD_LW3_SMOKE_ROWS||2200000),smoke=process.env.EWD_LW3_SMOKE_ROWS!==undefined;
assert.ok(Number.isSafeInteger(rows)&&rows>0&&rows<=3500000);if(!smoke)assert.ok(rows>=2200000);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'lw003-synthetic-'));let peak=process.memoryUsage().rss;
const work=path.join(root,'private');fs.mkdirSync(work);
const writerFor=dir=>({async names(){return fs.promises.readdir(dir)},async read(n){return fs.promises.readFile(path.join(dir,n),'utf8')},async create(n,v){await fs.promises.writeFile(path.join(dir,n),v,{flag:'wx'})},async withScratch(run){const temp=await fs.promises.mkdtemp(path.join(root,'scratch-'));try{return await run(writerFor(temp));}finally{await fs.promises.rm(temp,{recursive:true,force:true});}}});const writer=writerFor(work);
const sample=()=>peak=Math.max(peak,process.memoryUsage().rss);
const refs=['101','102'].map(id=>({id,name:'Test '+id,short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]}));
const p=lwProfiles.find(p=>p.id==='LW_003'),cols=p.revisions[0].columns;
const dayFor=id=>'2026-'+String(1+id%12).padStart(2,'0')+'-'+String(1+id%28).padStart(2,'0');
// Every 22nd record repeats its preceding key and identical head fields.
function row(id,status=id%2?'101':'102'){
 const values=cols.map(c=>c===p.key?String(id).padStart(12,'0'):c===p.creationField?dayFor(id):c==='FXPROZESSSTATUSID'?status:c==='FXPROZESSID'?'11':c==='FXPROZESSGRUPPENID'?'10':c==='SPARTE'?'Strom':c==='KURZBEZEICHNUNG'?'"Töst;\r\nText '+('X'.repeat(320))+'"':'TEST-WERT-000000');
 return values.join(';')+'\r\n';
}
function generate(file,n){const fd=fs.openSync(file,'wx');let bytes=0,parents=0,batch=[];const hash=createHash('sha256');const write=s=>{const b=Buffer.from(s,'latin1');fs.writeFileSync(fd,b);hash.update(b);bytes+=b.length;};try{write(cols.join(';')+'\r\n');for(let i=1;i<=n;i++){if(i%22!==0)parents++;batch.push(row(parents));if(batch.length===512){write(batch.join(''));batch=[];sample();}}if(batch.length)write(batch.join(''));}finally{fs.closeSync(fd);}return {bytes,rows:n,parents,hash:hash.digest('hex')};}
const diskArchive=path.join(root,'archive');fs.mkdirSync(diskArchive);
const open=async (file,name)=>{const stat=await fs.promises.stat(file),b=await fs.openAsBlob(file);Object.defineProperty(b,'name',{value:name});Object.defineProperty(b,'lastModified',{value:stat.mtimeMs});return b;};
const target=async seg=>{const dir=path.join(diskArchive,...seg);await fs.promises.mkdir(dir,{recursive:true});return{async inspect(n){try{return await open(path.join(dir,n),n)}catch(e){if(e.code==='ENOENT')return null;throw e;}},async write(n,f){await pipeline(Readable.fromWeb(f.stream()),fs.createWriteStream(path.join(dir,n),{flags:'wx'}));}};};
async function readHash(file){const hash=createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);return hash.digest('hex');}
(async()=>{let interval;try{
 interval=setInterval(sample,1000);interval.unref();await saveRef(writer,refs,'');const reference={version:(await versions(writer))[0],rows:refs};
 const name=p.exportName+'_BASE_2026-12-31.csv',file=path.join(root,name),generated=generate(file,rows);if(!smoke)assert.ok(generated.bytes>=1024*mib,'Full fixture must be at least one GiB');assert.ok(generated.bytes<=p.maxBytes);assert.equal(generated.parents,rows-Math.floor(rows/22));
 console.log(JSON.stringify({phase:'generated',smoke,...generated,hash:undefined}));
 const blob=await open(file,name);let t=performance.now(),progress=()=>sample();
 const result=await writer.withScratch(scratch=>previewLw(blob,reference,progress,{expectedSha256:generated.hash,scratch}));const previewMs=Math.round(performance.now()-t);
 assert.equal(result.bytes,generated.bytes);assert.equal(result.sha256,generated.hash);assert.equal(result.readRows,rows);assert.equal(result.distinctParents,generated.parents);assert.ok(result.status.every(s=>s.matched===rows));console.log(JSON.stringify({phase:'preview',previewMs}));
 t=performance.now();const {receipt}=await stageLw(writer,blob,result,undefined,progress);const stageMs=Math.round(performance.now()-t);console.log(JSON.stringify({phase:'stage',stageMs}));
 t=performance.now();const {manifest}=await activateLwBase(writer,receipt,undefined,progress);const activateMs=Math.round(performance.now()-t);assert.equal(manifest.rows,rows);assert.equal(manifest.parents,generated.parents);console.log(JSON.stringify({phase:'activate',activateMs,parts:manifest.parts.length}));
 t=performance.now();let h=(await refreshLwHistory(writer,undefined,progress)).summaries.get(p.id);const historyMs=Math.round(performance.now()-t);assert.equal(h.currentParents,generated.parents);assert.equal(h.parentObservations,generated.parents);assert.equal(h.parentStatusChanges,0);assert.equal(h.coverage,'NOT_PROVEN');console.log(JSON.stringify({phase:'history',historyMs}));
 t=performance.now();let removed=false;const archived=await archiveLwBase({file:blob,relativePath:name,reread:()=>open(file,name),async remove(){await fs.promises.unlink(file);removed=true;}},receipt,manifest,writer,target,new AbortController().signal,true,progress);const archiveMs=Math.round(performance.now()-t);assert.equal(archived.state,'archived',archived.detail);assert.ok(removed);
 const archiveFile=path.join(diskArchive,'2026','KW_53',name);assert.equal(await readHash(archiveFile),generated.hash);console.log(JSON.stringify({phase:'archive',archiveMs}));
 t=performance.now();const reg=await lwBaseRegistry(writer);assert.equal(reg.active.get(p.id).stageId,receipt.id);assert.equal(reg.orphanParts,0);assert.equal(reg.staged.orphanParts,0);await verifyLwBase(writer,receipt,manifest,undefined,writer,progress);assert.equal((await lwArchiveStates(writer,reg.entries)).get(receipt.id),'archived');assert.equal((await readLwHistory(writer)).summaries.get(p.id).currentParents,generated.parents);const reopenMs=Math.round(performance.now()-t);console.log(JSON.stringify({phase:'reopen',reopenMs}));
 // A later regular delivery overlaps an old key and adds one new key.
 const nextName=p.exportName+'_2027-01-07.csv',next=new File([Buffer.from(cols.join(';')+'\r\n'+row(1,'102')+row(generated.parents+1),'latin1')],nextName);t=performance.now();const nextPreview=await writer.withScratch(scratch=>previewLw(next,reference,progress,{scratch}));const second=await stageLw(writer,next,nextPreview);await activateLwBase(writer,second.receipt,undefined,progress);h=(await refreshLwHistory(writer,undefined,progress)).summaries.get(p.id);const followupMs=Math.round(performance.now()-t);assert.equal(h.currentParents,generated.parents+1);assert.equal(h.parentObservations,generated.parents+2);assert.equal(h.parentStatusChanges,1);assert.equal(h.baseDeliveries,1);assert.equal(h.regularDeliveries,1);assert.equal((await lwBaseRegistry(writer)).base.get(p.id).stageId,receipt.id);
 if(process.env.EWD_LW_YEAR==='1') assert.ok(generated.bytes>=600*mib);
 const {observedLwMetrics}=require('../dist/ka/test/lw-kpis.cjs');
 const {emptyLwSettings,writeLwSettings}=require('../dist/ka/test/lw-settings.cjs');
 const draft=await writeLwSettings(writer,'','draft','',{...emptyLwSettings(),status:[{
  source:'LW_003',field:'FXPROZESSSTATUSID',id:'101',reference:reference.version,
  class:'operative',priority:'A',queue:'Test',errorClass:'Prüffall'
 }]});
 await writeLwSettings(writer,draft.latest,'approve',draft.draft);
 const total=generated.parents+1;
 // Odd keys have status 101 except key 1, corrected to 102 in the follow-up.
 for(const month of [null,2,null]){
  let expected=0,errors=0;
  for(let id=1;id<=total;id++){
   if(month && 1+id%12!==month)continue;
   expected++;
   if(id!==1 && id%2)errors++;
  }
  t=performance.now();
  const values=await observedLwMetrics(writer,undefined,progress,{
   sector:'Strom',from:month?'2026-02-01':'2026-01-01',to:month?'2026-02-28':'2026-12-31'
  });
  const metric=id=>values.find(x=>x.id==='LW-M'+id);
  for(const id of ['011','012','014'])assert.equal(metric(id).value,expected,id);
  assert.equal(metric('013').value,errors||null);
  if(errors)assert.equal(metric('013').groups['Prüffall'],errors);
  for(const role of ['SENDER','EMPFAENGER']){
   assert.equal(metric('014').groups[role+' · TEST-WERT-000000 · TEST-WERT-000000'],expected);
  }
  console.log(JSON.stringify({phase:'filteredKPI',month,ms:Math.round(performance.now()-t),expected,errors}));
 }
 const storedBytes=(await Promise.all((await writer.names()).map(async n=>(await fs.promises.stat(path.join(work,n))).size))).reduce((a,b)=>a+b,0);sample();console.log(JSON.stringify({scope:smoke?'SYNTHETIC_SMOKE':'SYNTHETIC_FULL',bytes:generated.bytes,rows,parents:generated.parents,previewMs,stageMs,activateMs,historyMs,archiveMs,reopenMs,followupMs,privateStorageBytes:storedBytes,sampledPeakProcessRssMiB:Math.round(peak/mib),node:process.version,platform:process.platform,archiveVerified:true,overlapVerified:true,realData:false}));
 }finally{clearInterval(interval);fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});

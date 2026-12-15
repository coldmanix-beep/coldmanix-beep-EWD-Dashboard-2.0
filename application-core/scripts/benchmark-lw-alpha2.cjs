'use strict';
// Synthetic developer fixtures only, no source CSVs or real IDs.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{performance}=require('node:perf_hooks');
const {previewLw}=require('../dist/ka/test/lw-preview.cjs');
const {lwProfiles,nativeLwContract}=require('../dist/ka/test/export-contract.cjs');
const {stageLw,lwStageRegistry}=require('../dist/ka/test/lw-stage.cjs');
const {activateLwBase,lwBaseRegistry,verifyLwBase}=require('../dist/ka/test/lw-base.cjs');
const {refreshLwHistory}=require('../dist/ka/test/lw-history.cjs');
const {archiveLwBase,lwArchiveStates}=require('../dist/ka/test/lw-archive.cjs');
const {Readable}=require('node:stream'),{pipeline}=require('node:stream/promises');
const {saveRef,versions}=require('../dist/ka/test/ref001.cjs');

const mib=1048576,targets=[['LW_002',13],['LW_005',80],['LW_006',34],['LW_007',67]];
const root=fs.mkdtempSync(path.join(os.tmpdir(),'lw-preview-synthetic-'));let peak=process.memoryUsage().rss;
const work=path.join(root,'private');fs.mkdirSync(work);
const writerFor=dir=>({async names(){return fs.promises.readdir(dir)},async read(n){return fs.promises.readFile(path.join(dir,n),'utf8')},async create(n,v){await fs.promises.writeFile(path.join(dir,n),v,{flag:'wx'})},async withScratch(run){const temp=await fs.promises.mkdtemp(path.join(root,'scratch-'));try{return await run(writerFor(temp));}finally{await fs.promises.rm(temp,{recursive:true,force:true});}}});const writer=writerFor(work);
const sample=()=>peak=Math.max(peak,process.memoryUsage().rss);
const reference={version:'synthetic-ref',rows:[{id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]}]};
function generate(p,target,file){
 const rev=p.revisions[0],h=rev.columns,contract=nativeLwContract(p,rev),dates=new Set(Object.values(contract.dateRoles)),children=new Set(Object.values(p.relations)),status=new Set(p.statusFields);
 const free=h.find(c=>['KURZBEZEICHNUNG','CRM_STATUS_TEXT','EBD_BESCHREIBUNG','PRUEFFRAGE'].includes(c));
 assert.ok(free);
 const values=h.map(c=>c===p.key?'000000000000':dates.has(c)?(p.dateFormat==='ISO'?'2026-01-01':'01.01.2026 12:00:00'):status.has(c)?'101':children.has(c)?'200000001':c==='FXPROZESSID'?'11':c==='FXPROZESSGRUPPENID'?'10':c==='SPARTE'?'Strom':c==='LIEFERSTELLE_PLZ'?'01234':c==='LIEFERSTELLE_ORT'?'Testort':c==='CRM_KATEGORIE'?'E02':c==='IST_KUENDIGUNG'?'1':c==='ALTLIEFKUENDIGUNG'?'-1':c===free?'"Test;\r\nText"':'TEST-WERT-000000');
 const template=values.join(';')+'\r\n',fd=fs.openSync(file,'w');let n=0,bytes=0;
 try{bytes+=fs.writeSync(fd,h.join(';')+'\r\n');let batch=[];while(bytes<target*mib){batch.push(template.replace('000000000000',String(++n).padStart(12,'0')));if(batch.length>=512){bytes+=fs.writeSync(fd,batch.join(''));batch=[];}}if(batch.length)bytes+=fs.writeSync(fd,batch.join(''));return{n,bytes};}finally{fs.closeSync(fd);}
}
const diskArchive=path.join(root,'archive');fs.mkdirSync(diskArchive);
const open=async (file,name)=>{const stat=await fs.promises.stat(file),b=await fs.openAsBlob(file);Object.defineProperty(b,'name',{value:name});Object.defineProperty(b,'lastModified',{value:stat.mtimeMs});return b;};
const target=async seg=>{const dir=path.join(diskArchive,...seg);await fs.promises.mkdir(dir,{recursive:true});return{async inspect(n){try{return await open(path.join(dir,n),n)}catch(e){if(e.code==='ENOENT')return null;throw e;}},async write(n,f){await pipeline(Readable.fromWeb(f.stream()),fs.createWriteStream(path.join(dir,n),{flags:'wx'}));}};};
(async()=>{let totals={bytes:0,rows:0,previewMs:0,stageMs:0,activateMs:0,archiveMs:0,reopenMs:0};try{
 await saveRef(writer,reference.rows,'');reference.version=(await versions(writer))[0];
 for(const [id,targetMiB]of targets){
  const p=lwProfiles.find(p=>p.id===id),name=p.exportName+'_BASE_2026-12-01.csv',file=path.join(root,name),generated=generate(p,targetMiB,file),blob=await open(file,name);sample();
  const hash=createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);const expectedSha256=hash.digest('hex');
  let t=performance.now();const result=await previewLw(blob,reference,()=>sample(),{expectedSha256});const previewMs=Math.round(performance.now()-t);assert.equal(result.bytes,generated.bytes);assert.equal(result.sha256,expectedSha256);assert.equal(result.readRows,generated.n);assert.equal(result.distinctParents,generated.n);
  assert.ok(result.status.every(s=>s.matched===generated.n));assert.ok(result.relations.every(r=>r.links===generated.n));
  t=performance.now();const {receipt}=await stageLw(writer,blob,result,undefined,()=>sample());const stageMs=Math.round(performance.now()-t);
  t=performance.now();const {manifest}=await activateLwBase(writer,receipt,undefined,()=>sample());const activateMs=Math.round(performance.now()-t);assert.equal(manifest.rows,generated.n);assert.equal(manifest.parents,generated.n);
  await refreshLwHistory(writer,undefined,()=>sample());
  t=performance.now();let removed=false;const archived=await archiveLwBase({file:blob,relativePath:name,reread:()=>open(file,name),async remove(){await fs.promises.unlink(file);removed=true;}},receipt,manifest,writer,target,new AbortController().signal,true);const archiveMs=Math.round(performance.now()-t);assert.equal(archived.state,'archived',archived.detail);assert.ok(removed);
  const paths=await fs.promises.readdir(path.join(diskArchive,'2026','KW_49'));const archiveName=paths.find(n=>n===name);assert.ok(archiveName);const h=createHash('sha256');for await(const chunk of fs.createReadStream(path.join(diskArchive,'2026','KW_49',archiveName)))h.update(chunk);assert.equal(h.digest('hex'),expectedSha256);
  t=performance.now();const reg=await lwBaseRegistry(writer);assert.equal(reg.active.get(id).stageId,receipt.id);await verifyLwBase(writer,receipt,manifest);assert.equal((await lwArchiveStates(writer,reg.entries)).get(receipt.id),'archived');const reopenMs=Math.round(performance.now()-t);sample();
  for(const [k,v]of Object.entries({bytes:generated.bytes,rows:generated.n,previewMs,stageMs,activateMs,archiveMs,reopenMs}))totals[k]+=v;
  console.log(JSON.stringify({source:id,synthetic:true,bytes:generated.bytes,rows:generated.n,parents:manifest.parents,parts:manifest.parts.length,previewMs,stageMs,activateMs,archiveMs,reopenMs,originalHashAndArchiveVerified:true,sampledPeakProcessRssMiB:Math.round(peak/mib)}));
 }
 const reg=await lwBaseRegistry(writer);assert.equal(reg.active.size,4);assert.equal(reg.orphanParts,0);assert.equal(reg.staged.orphanParts,0);
 const storedBytes=(await Promise.all((await writer.names()).map(async n=>(await fs.promises.stat(path.join(work,n))).size))).reduce((a,b)=>a+b,0);
 console.log(JSON.stringify({total:totals,totalMiB:totals.bytes/mib,privateStorageBytes:storedBytes,sampledPeakProcessRssMiB:Math.round(peak/mib),node:process.version,platform:process.platform,scope:'Synthetic local filesystem preview, staging, normalization, verified archiving including exclusive removal of synthetic files, reopening; no browser, network or release.'}));
}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});

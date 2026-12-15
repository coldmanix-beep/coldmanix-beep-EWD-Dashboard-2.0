'use strict';
// Synthetic developer fixtures only, no source CSVs or real IDs.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{performance}=require('node:perf_hooks');
const {previewLw}=require('../dist/ka/test/lw-preview.cjs');
const {lwProfiles,nativeLwContract}=require('../dist/ka/test/export-contract.cjs');
const {stageLw,lwStageRegistry,verifyLwStage}=require('../dist/ka/test/lw-stage.cjs');
const {saveRef,versions}=require('../dist/ka/test/ref001.cjs');
const withStage=process.argv.includes('--stage');
const mib=1048576,targets=[['LW_002',13],['LW_005',80],['LW_006',34],['LW_007',67]];
const root=fs.mkdtempSync(path.join(os.tmpdir(),'lw-preview-synthetic-'));let peak=process.memoryUsage().rss;
const work=path.join(root,'private');fs.mkdirSync(work);
const writer={async names(){return fs.promises.readdir(work)},async read(n){return fs.promises.readFile(path.join(work,n),'utf8')},async create(n,v){await fs.promises.writeFile(path.join(work,n),v,{flag:'wx'})}};
const sample=()=>peak=Math.max(peak,process.memoryUsage().rss);
const reference={version:'synthetic-ref',rows:[{id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]}]};
function generate(p,target,file){
 const rev=p.revisions[0],h=rev.columns,contract=nativeLwContract(p,rev),dates=new Set(Object.values(contract.dateRoles)),children=new Set(Object.values(p.relations)),status=new Set(p.statusFields);
 const free=h.find(c=>['KURZBEZEICHNUNG','CRM_STATUS_TEXT','EBD_BESCHREIBUNG','PRUEFFRAGE'].includes(c));
 assert.ok(free);
 const values=h.map(c=>c===p.key?'000000000000':dates.has(c)?(p.dateFormat==='ISO'?'2026-01-01':'01.01.2026 12:00:00'):status.has(c)?'101':children.has(c)?'200000001':c==='FXPROZESSID'?'11':c==='FXPROZESSGRUPPENID'?'10':c==='SPARTE'?'Strom':c==='LIEFERSTELLE_PLZ'?'01234':c==='LIEFERSTELLE_ORT'?'Testort':c==='CRM_KATEGORIE'?'E02':c==='IST_KUENDIGUNG'?'1':c===free?'"Test;\r\nText"':'TEST-WERT-000000');
 const template=values.join(';')+'\r\n',fd=fs.openSync(file,'w');let n=0,bytes=0;
 try{bytes+=fs.writeSync(fd,h.join(';')+'\r\n');let batch=[];while(bytes<target*mib){batch.push(template.replace('000000000000',String(++n).padStart(12,'0')));if(batch.length>=512){bytes+=fs.writeSync(fd,batch.join(''));batch=[];}}if(batch.length)bytes+=fs.writeSync(fd,batch.join(''));return{n,bytes};}finally{fs.closeSync(fd);}
}
(async()=>{let totalBytes=0,totalRows=0,totalMs=0,totalStageMs=0;try{if(withStage){await saveRef(writer,reference.rows,'');reference.version=(await versions(writer))[0];}for(const [id,target]of targets){const p=lwProfiles.find(p=>p.id===id),name=p.exportName+'_BASE_2026-12-01.csv',file=path.join(root,name),f=generate(p,target,file);sample();const sha=createHash('sha256');for await(const chunk of fs.createReadStream(file))sha.update(chunk);const expectedSha256=sha.digest('hex');const blob=await fs.openAsBlob(file);Object.defineProperty(blob,'name',{value:name});const start=performance.now();const result=await previewLw(blob,reference,()=>sample(),{expectedSha256});sample();const ms=Math.round(performance.now()-start);assert.equal(result.bytes,f.bytes);assert.equal(result.sha256,expectedSha256);assert.equal(result.readRows,f.n);assert.equal(result.distinctParents,f.n);assert.equal(result.conflictingParents,0);assert.ok(result.status.every(s=>s.matched===f.n));assert.ok(result.relations.every(r=>r.links===f.n));if(result.geo.collected)assert.equal(result.geo.unique,f.n);if(result.scope)assert.equal(result.scope.eligible,f.n);assert.equal(result.warnings.length,0);totalBytes+=f.bytes;totalRows+=f.n;totalMs+=ms;let stageMs=null;if(withStage){const t=performance.now();const staged=await stageLw(writer,blob,result,undefined,()=>sample());assert.equal(staged.state,'staged');assert.equal(staged.receipt.preview.sha256,expectedSha256);stageMs=Math.round(performance.now()-t);totalStageMs+=stageMs;}console.log(JSON.stringify({source:id,synthetic:true,bytes:f.bytes,rows:f.n,uniqueParents:result.distinctParents,columns:result.columns,sha256Verified:true,statusAndRelationsVerified:true,ms,stageMs,sampledPeakProcessRssMiB:Math.round(peak/mib)}));fs.unlinkSync(file);}
if(withStage){const registry=await lwStageRegistry(writer);assert.equal(registry.receipts.length,4);assert.equal(registry.orphanParts,0);for(const r of registry.receipts)await verifyLwStage(writer,r);}
console.log(JSON.stringify({totalBytes,totalMiB:totalBytes/mib,totalRows,totalMs,totalStageMs,staged:withStage,sampledPeakProcessRssMiB:Math.round(peak/mib),node:process.version,platform:process.platform,scope:withStage?'Synthetic local filesystem stage including write/readback and final receipt; reopening verified outside timed staging. No browser, SMB, archive or release.':'File-backed synthetic preview; no browser, persistence, archiving or release.'}));}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});

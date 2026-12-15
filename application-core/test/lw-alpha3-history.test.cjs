'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {lwProfiles}=require('../dist/ka/test/export-contract.cjs');
const {KeyBuckets,exactParents,keyBucket}=require('../dist/ka/test/lw-key-buckets.cjs');
const {previewLw,previewDeliveryGroups}=require('../dist/ka/test/lw-preview.cjs');
const {stageLw,lwStageRegistry}=require('../dist/ka/test/lw-stage.cjs');
const {activateLwBase,lwBaseRegistry,lwBaseRows,verifyLwBase}=require('../dist/ka/test/lw-base.cjs');
const {refreshLwHistory,readLwHistory,lwParentHistory,lwCurrentParent,historySummaryPattern}=require('../dist/ka/test/lw-history.cjs');
const {archiveLwBase,lwArchiveStates}=require('../dist/ka/test/lw-archive.cjs');
const {fullBackup,fullRestore}=require('../dist/ka/test/full-backup.cjs');
const {saveRef,versions}=require('../dist/ka/test/ref001.cjs');
const {seal}=require('../dist/ka/test/ledger.cjs');
const profile=id=>lwProfiles.find(p=>p.id===id);
function store(){const files=new Map();let scratchCalls=0;return{files,get scratchCalls(){return scratchCalls},async names(){return [...files.keys()]},async read(n){if(!files.has(n))throw Error('missing');return files.get(n)},async create(n,v){if(files.has(n))throw Error('exists');files.set(n,v)},async withScratch(run){scratchCalls++;return run(store());}};}
const quote=s=>/[;"\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
function make(id,overrides=[{}],{day='2026-12-01',base=true,revision,cp1252=false}={}){
 const p=profile(id),rev=revision?p.revisions.find(r=>r.revision===revision):p.revisions[0];
 const rows=overrides.map((o,i)=>rev.columns.map(c=>quote(String(Object.hasOwn(o,c)?o[c]:c===p.key?'000'+(i+1):c===p.creationField?(p.dateFormat==='ISO'?'2026-01-01':'01.01.2026 12:34:56'):c==='SPARTE'?'Strom':c==='CRM_KATEGORIE'?'E02':c==='IST_KUENDIGUNG'?'1':''))).join(';'));
 const text=rev.columns.join(';')+'\r\n'+rows.join('\r\n')+'\r\n';return new File([cp1252?Buffer.from(text,'latin1'):text],p.exportName+(base?'_BASE_':'_')+day+'.csv',{lastModified:100});
}
async function ingest(s,f,ref){const preview=await s.withScratch(scratch=>previewLw(f,ref,()=>{},{scratch}));const {receipt}=await stageLw(s,f,preview);const out=await activateLwBase(s,receipt);return{r:receipt,m:out.manifest,state:out.state,p:preview};}
const rows=async(gen)=>{const a=[];for await(const r of gen)a.push(r);return a;};
function archiveSim(f){let removed=false;const archive=new Map();return{get removed(){return removed},archive,source:{file:f,reread:async()=>f,async remove(){if(removed)throw Error('missing');removed=true;}},target:async path=>({async inspect(n){return archive.get(path.join('/')+'/'+n)??null},async write(n,file){const k=path.join('/')+'/'+n;if(archive.has(k))throw Error('overwrite');archive.set(k,new File([file],n,{lastModified:file.lastModified}));}})};}
const archive=(s,r,m,sim,exclusive)=>archiveLwBase(sim.source,r,m,s,sim.target,new AbortController().signal,exclusive);

test('alpha3 exact bucket grouping across flushes, unsorted keys, leading zeros and hash collisions',async()=>{
 const s=store(),k=new KeyBuckets(s,undefined,{buckets:2,batchChars:70,maxKeys:100,retainedChars:50000});
 for(const [id,sig] of [['1','A'],['001','A'],['8','C'],['1','A'],['8','D'],['001','A'],['2','Z']])await k.add(id,sig);
 assert.deepEqual(await exactParents(k),{count:4,conflicts:1});assert.ok(s.files.size>=2);assert.equal(keyBucket('1',2),keyBucket('001',2));
});
test('alpha3 scratch write/read error, capacity and abort fail closed',async()=>{
 const s=store(),k=new KeyBuckets(s,undefined,{buckets:1,batchChars:40,maxKeys:2,retainedChars:1000});for(const id of ['1','2','3'])await k.add(id,'abc');await assert.rejects(exactParents(k),/Schutzgrenze/);
 const t=store(),broken=new KeyBuckets(t,undefined,{buckets:1,batchChars:30});await broken.add('1','123456789');await broken.add('2','123456789');const n=[...t.files.keys()][0];assert.ok(n);t.files.set(n,'[]');await assert.rejects(exactParents(broken),/veraendert/);
 const c=new AbortController(),a=new KeyBuckets(store(),c.signal);a.add('1','A');c.abort();await assert.rejects(exactParents(a),/abort/i);
 const bad=new KeyBuckets({...store(),async create(){throw Error('disk full');}},undefined,{batchChars:30});await bad.add('1','123456789');await assert.rejects(Promise.resolve().then(()=>bad.add('2','123456789')),/disk full/);
});
test('alpha3 only LW003 receives larger file and row limits',()=>{
 assert.equal(profile('LW_003').maxBytes,1280*1048576);assert.equal(profile('LW_003').maxRows,3500000);assert.deepEqual(['LW_002','LW_005','LW_006','LW_007'].map(id=>[profile(id).maxBytes/1048576,profile(id).maxRows]),[[64,1000000],[96,1000000],[64,1000000],[96,1000000]]);
});
test('alpha3 LW003 external audit equals original small audit with duplicate/contradictory parent and CP1252',async()=>{
 const f=make('LW_003',[{GPKUWECHSELID:'002',FXPROZESSSTATUSID:'101',KURZBEZEICHNUNG:'Töst;\r\nText'},{GPKUWECHSELID:'1',FXPROZESSSTATUSID:'101'},{GPKUWECHSELID:'002',FXPROZESSSTATUSID:'101'},{GPKUWECHSELID:'1',FXPROZESSSTATUSID:'102'}],{cp1252:true});
 const direct=await previewLw(f),external=await previewLw(f,undefined,()=>{},{scratch:store(),chunkBytes:11});assert.deepEqual(external,direct);assert.equal(external.encoding,'Windows-1252');assert.equal(external.distinctParents,2);assert.equal(external.repeatedParentRows,2);assert.equal(external.conflictingParents,1);
 const s=store(),r=(await stageLw(s,f,external)).receipt;await assert.rejects(activateLwBase(s,r),/widersprüchliche/);assert.equal((await lwBaseRegistry(s)).entries.length,0);
});
test('alpha3 register overlap, late arrivals, same bytes on new date, exact observed status transitions',async()=>{
 const s=store();const a=make('LW_003',[{GPKUWECHSELID:'001',FXPROZESSSTATUSID:'101'},{GPKUWECHSELID:'002',FXPROZESSSTATUSID:'101'}]);const b=make('LW_003',[{GPKUWECHSELID:'001',FXPROZESSSTATUSID:'102'},{GPKUWECHSELID:'003',FXPROZESSSTATUSID:'101'}],{day:'2026-12-08',base:false});
 const first=await ingest(s,a),later=await ingest(s,b);assert.equal((await ingest(s,b)).state,'duplicate');
 const same=new File([b],b.name.replace('12-08','12-15'),{lastModified:100});await ingest(s,same);await ingest(s,make('LW_003',[{GPKUWECHSELID:'004',FXPROZESSSTATUSID:'101'},{GPKUWECHSELID:'001',FXPROZESSSTATUSID:'100'}],{day:'2026-11-25',base:false}));
 const h=(await refreshLwHistory(s)).summaries.get('LW_003');assert.equal(h.deliveries,4);assert.equal(h.baseDeliveries,1);assert.equal(h.regularDeliveries,3);assert.equal(h.currentParents,4);assert.equal(h.historicalParents,4);assert.equal(h.parentObservations,8);assert.equal(h.parentStatusChanges,2);assert.equal(h.parentStatusUnchanged,2);assert.equal(h.parentStatusNotComparable,0);assert.deepEqual(h.createdMonths,{'2026-01':4});
 const history=await rows(lwParentHistory(s,'LW_003','001'));assert.deepEqual(history.map(x=>x.asOf),['2026-11-25','2026-12-01','2026-12-08','2026-12-15']);assert.equal(history[0].row.statuses.FXPROZESSSTATUSID.id,'100');
 const current=await lwCurrentParent(s,'LW_003','002');assert.equal(current.asOf,'2026-12-01');assert.equal(current.head.length,1);const prior=await lwCurrentParent(s,'LW_003','001','2026-12-01');assert.equal(prior.head[0].row.statuses.FXPROZESSSTATUSID.id,'101');
 const reg=await lwBaseRegistry(s);assert.equal(reg.base.get('LW_003').stageId,first.r.id);assert.equal(reg.active.get('LW_003').asOf,'2026-12-15');await verifyLwBase(s,later.r,later.m);
 const files=await s.names();assert.deepEqual(await refreshLwHistory(s),await readLwHistory(s));assert.deepEqual(await s.names(),files);
});
test('alpha3 LW002 snapshots: absence not completion, latest snapshot and source namespace distinct',async()=>{
 const s=store();await ingest(s,make('LW_002',[{GPKUWECHSELID:'001'},{GPKUWECHSELID:'002'}]));await ingest(s,make('LW_002',[{GPKUWECHSELID:'002'},{GPKUWECHSELID:'003'}],{day:'2026-12-08',base:false}));await ingest(s,make('LW_003',[{GPKUWECHSELID:'001'}]));
 const h=(await refreshLwHistory(s)).summaries;assert.equal(h.get('LW_002').currentParents,2);assert.equal(h.get('LW_002').historicalParents,3);assert.equal(h.get('LW_002').parentObservations,4);assert.equal(h.get('LW_002').parentStatusNotComparable,1);assert.equal(h.get('LW_003').currentParents,1);
 assert.equal((await lwCurrentParent(s,'LW_002','001')).asOf,null);assert.equal((await lwCurrentParent(s,'LW_002','001','2026-12-01')).asOf,'2026-12-01');assert.equal((await rows(lwParentHistory(s,'LW_002','001'))).length,1);
});
test('alpha3 LW005/006/007 preserve earlier edges absent from later overlapping delivery',async()=>{
 const s=store();for(const id of ['LW_005','LW_006','LW_007']){
  const p=profile(id),edge=Object.entries(p.relations).at(-1);const parent=p.key;
  const first={[parent]:'001',KUENDIGUNG_ID:'100',ANMELDUNG_ID:'300',...{[edge[1]]:'201'}};const second={...first,[edge[1]]:'202'};
  await ingest(s,make(id,[first,first,second]));await ingest(s,make(id,[second],{day:'2026-12-08',base:false}));
 }
 const h=(await refreshLwHistory(s)).summaries;for(const id of ['LW_005','LW_006','LW_007']){const p=profile(id),role=Object.keys(p.relations).at(-1);assert.equal(h.get(id).currentParents,1);assert.equal(h.get(id).currentRelations[role],2);assert.equal(h.get(id).relationObservations[role],3);const current=await lwCurrentParent(s,id,'001');assert.equal(current.head.length,1);const relevant=current.edges.filter(x=>x[0].row.relations[role]?.id&&x.some(o=>o.row.relations[role]?.state==='valid'));assert.ok(relevant.some(group=>group[0].asOf==='2026-12-01'&&group[0].row.relations[role].id==='201'));}
});
test('alpha3 same source/day different hash or role is a conflict, earlier data unchanged',async()=>{
 const s=store(),f=make('LW_003'),a=await ingest(s,f);await refreshLwHistory(s);const before=await s.names();await assert.rejects(ingest(s,make('LW_003',[{GPKUWECHSELID:'999'}])),/Konflikt/);
 const regular=new File([f],f.name.replace('_BASE_','_'),{lastModified:100});const rp=await previewLw(regular);assert.equal(previewDeliveryGroups([a.p,rp])[0].state,'Konflikt');await assert.rejects(ingest(s,regular),/Konflikt/);assert.deepEqual(await s.names(),before);
});
test('alpha3 REF version and raw observed status retained, no inferred actual event time',async()=>{
 const s=store(),ref1={id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]};await saveRef(s,[ref1],'');const v1=(await versions(s))[0];const a=await ingest(s,make('LW_003',[{FXPROZESSSTATUSID:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10'}]),{version:v1,rows:[ref1]});const ref2={...ref1,name:'Neue Bezeichnung'};await saveRef(s,[ref2],v1);const v2=(await versions(s))[0];await ingest(s,make('LW_003',[{FXPROZESSSTATUSID:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10'}],{day:'2026-12-08',base:false}),{version:v2,rows:[ref2]});const h=(await refreshLwHistory(s)).summaries.get('LW_003');assert.equal(h.parentStatusChanges,0);assert.equal(h.parentStatusUnchanged,1);assert.deepEqual((await rows(lwParentHistory(s,'LW_003','0001'))).map(x=>x.referenceVersion),[v1,v2]);await verifyLwBase(s,a.r,a.m);
});
test('alpha3 changed creation date in later observation remains explicitly unresolved',async()=>{
 const s=store();await ingest(s,make('LW_003',[{TAG:'2026-01-01'}]));await ingest(s,make('LW_003',[{TAG:'2026-02-01'}],{day:'2026-12-08',base:false}));const h=(await refreshLwHistory(s)).summaries.get('LW_003');assert.equal(h.creationConflicts,1);assert.deepEqual(h.createdMonths,{unknown:1});
});
test('alpha3 archive waits for complete history, then regular copy-only/exclusive and restore',async()=>{
 const s=store(),f=make('LW_003',[{}],{base:false}),{r,m}=await ingest(s,f),sim=archiveSim(f);assert.equal((await archive(s,r,m,sim,true)).state,'open');assert.equal(sim.removed,false);await refreshLwHistory(s);assert.equal((await archive(s,r,m,sim,false)).state,'copy-only');assert.equal(sim.removed,false);assert.equal((await archive(s,r,m,sim,true)).state,'archived');assert.equal(sim.removed,true);
 const b=store(),out=store();await fullBackup(s,undefined,b,'0.6.0-alpha.3');await fullRestore(b,out);assert.deepEqual((await readLwHistory(out)).summaries,(await readLwHistory(s)).summaries);const reg=await lwBaseRegistry(out);assert.equal(reg.entries[0].receipt.preview.role,'REGULAR');assert.equal((await lwArchiveStates(out,reg.entries)).get(r.id),'archived');await verifyLwBase(out,r,m);
});
test('alpha3 damaged history or failed scratch blocks archive without affecting confirmed normalized manifests',async()=>{
 const s=store(),f=make('LW_003'),{r,m}=await ingest(s,f),sim=archiveSim(f);await assert.rejects(refreshLwHistory({...s,async withScratch(){throw Error('disk full');}}),/disk full/);assert.equal((await lwBaseRegistry(s)).entries.length,1);assert.equal((await archive(s,r,m,sim,true)).state,'open');assert.equal(sim.removed,false);await refreshLwHistory(s);const n=[...s.files.keys()].find(n=>historySummaryPattern.test(n));s.files.set(n,await seal({schema:'ewd-lw-history-1'}));await assert.rejects(readLwHistory(s),/stimmt nicht/);assert.equal((await archive(s,r,m,sim,true)).state,'open');assert.equal(sim.removed,false);
});

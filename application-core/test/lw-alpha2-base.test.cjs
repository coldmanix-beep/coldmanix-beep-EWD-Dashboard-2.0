'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {lwProfiles}=require('../dist/ka/test/export-contract.cjs');
const {previewLw}=require('../dist/ka/test/lw-preview.cjs');
const {stageLw,lwStageRegistry,verifyLwStage}=require('../dist/ka/test/lw-stage.cjs');
const {activateLwBase,lwBaseRegistry,lwBaseRows,verifyLwBase,lwBasePartPattern,lwBaseManifestPattern}=require('../dist/ka/test/lw-base.cjs');
const {refreshLwHistory}=require('../dist/ka/test/lw-history.cjs');
const {archiveLwBase,lwArchiveStates}=require('../dist/ka/test/lw-archive.cjs');
const {fullBackup,fullRestore}=require('../dist/ka/test/full-backup.cjs');
const {saveRef,versions,readRef}=require('../dist/ka/test/ref001.cjs');
const {seal,unseal}=require('../dist/ka/test/ledger.cjs');
const profile=id=>lwProfiles.find(p=>p.id===id);
const quote=s=>/[;"\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
function make(id,overrides=[{}],{day='2026-12-01',base=true,revision,cp1252=false}={}){
 const p=profile(id),rev=revision?p.revisions.find(r=>r.revision===revision):p.revisions[0];
 const h=rev.columns,rows=overrides.map((o,i)=>h.map(c=>quote(String(Object.hasOwn(o,c)?o[c]:c===p.key?'000'+(i+1):c===p.creationField?(p.dateFormat==='ISO'?'2026-01-01':'01.01.2026 12:34:56'):c==='SPARTE'?'Strom':c==='CRM_KATEGORIE'?'E02':c==='IST_KUENDIGUNG'?'1':''))).join(';'));
 const text=h.join(';')+'\r\n'+rows.join('\r\n')+'\r\n';
 return new File([cp1252?Buffer.from(text,'latin1'):text],p.exportName+(base?'_BASE_':'_')+day+'.csv',{lastModified:100});
}
function store(){const files=new Map();return {files,async names(){return [...files.keys()]},async read(n){if(!files.has(n))throw Error('missing');return files.get(n)},async create(n,v){if(files.has(n))throw Error('exists');files.set(n,v)}}}
const refRows=[{id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]}];
async function putRef(s){await saveRef(s,refRows,'');const version=(await versions(s))[0];return{version,rows:refRows};}
async function staged(s,f,reference){return (await stageLw(s,f,await previewLw(f,reference))).receipt;}
async function rows(s,m){const out=[];for await(const r of lwBaseRows(s,m))out.push(r);return out;}
async function base(s,f,ref){const r=await staged(s,f,ref),m=(await activateLwBase(s,r)).manifest;await refreshLwHistory(s);return{r,m};}
function archiveSim(f){let input=f,removed=0,writes=0;const archive=new Map(),controller=new AbortController();return {archive,controller,get removed(){return removed;},get writes(){return writes;},change(v){input=v;},source:{file:f,relativePath:f.name,async reread(){if(!input)throw Error('missing original');return input;},async remove(){if(!input)throw Error('missing original');removed++;input=null;}},target:async segments=>({async inspect(n){return archive.get(segments.join('/')+'/'+n)??null;},async write(n,file){const path=segments.join('/')+'/'+n;if(archive.has(path))throw Error('overwrite');writes++;archive.set(path,new File([file],n,{lastModified:file.lastModified}));}})};}
const a=(s,r,m,sim,exclusive)=>archiveLwBase(sim.source,r,m,s,sim.target,sim.controller.signal,exclusive);

test('40 all four BASEs from Alpha.1 receipts, native REF and raw text/normalized rows, no source files needed',async()=>{
 const s=store(),ref=await putRef(s);
 for(const id of ['LW_002','LW_005','LW_006','LW_007']){
  const p=profile(id),o={[p.statusFields[0]]:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10',LIEFERSTELLE_PLZ:'01234',LIEFERSTELLE_ORT:'Töst',SENDER:'Töst;\r\n"A"',ALTLIEFKUENDIGUNG:'-1',AUFTRAG_BIS_ANTWORT_STD:'12,30',ANTWORT_ENDE:'30.12.4999'};
  const f=make(id,[o],{cp1252:true});const r=await staged(s,f,ref);
  assert.equal((await lwBaseRegistry(s)).entries.some(e=>e.receipt.id===r.id),false);
  const {manifest:m}=await activateLwBase(s,r);await verifyLwBase(s,r,m);
  const [row]=await rows(s,m);assert.equal(row.parent,'0001');assert.equal(row.statuses[p.statusFields[0]].state,'zugeordnet');assert.equal(row.dates.created.state,'valid');assert.equal(m.referenceVersion,ref.version);assert.equal(m.coverage,'NOT_PROVEN');
  if(id!=='LW_002'){assert.equal(row.geo.plz,'01234');assert.equal(row.geo.ort,'Töst');}
  if(id==='LW_002')assert.equal(row.raw[p.revisions[0].columns.indexOf('SENDER')],'Töst;\r\n"A"');
  if(id==='LW_005')assert.deepEqual(row.flags.ALTLIEFKUENDIGUNG,{state:'valid',value:'1'});
  if(id==='LW_006')assert.deepEqual(row.decimals.AUFTRAG_BIS_ANTWORT_STD,{state:'valid',value:'12.30'});
  if(id==='LW_007')assert.deepEqual(row.dates.reportedEnd,{state:'possible-placeholder',value:'4999-12-30'});
 }
 const reg=await lwBaseRegistry(s);assert.equal(reg.active.size,4);assert.equal(reg.entries.length,4);assert.equal(reg.orphanParts,0);assert.ok(![...s.files.keys()].some(n=>n.startsWith('ka-view-')||n.startsWith('ka-index-')));
});
test('41 preserve multiple responses, different parent domains and valid geo conflicts; reconcile distinct counts',async()=>{
 const s=store(),f=make('LW_006',[{CRMAUFTRAGSID:'001',KUENDIGUNG_ID:'100',ANTWORT_ID:'201',LIEFERSTELLE_PLZ:'01234',LIEFERSTELLE_ORT:'A'},{CRMAUFTRAGSID:'001',KUENDIGUNG_ID:'100',ANTWORT_ID:'202',LIEFERSTELLE_PLZ:'01235',LIEFERSTELLE_ORT:'B'},{CRMAUFTRAGSID:'001',KUENDIGUNG_ID:'100',ANTWORT_ID:'202'}]);
 const {r,m}=await base(s,f);assert.equal(m.rows,3);assert.equal(m.parents,1);assert.deepEqual(m.relations,{output:1,response:2});assert.equal(r.preview.geo.conflicting,1);const rr=await rows(s,m);assert.deepEqual(rr.map(x=>x.relations.response.id),['201','202','202']);await verifyLwBase(s,r,m);
});
test('42 same receipt idempotent and older BASE retained, no automatic deletion',async()=>{
 const s=store(),a1=await base(s,make('LW_002'));const before=[...s.files.keys()];assert.equal((await activateLwBase(s,a1.r)).state,'duplicate');assert.deepEqual([...s.files.keys()],before);
 const a2=await base(s,make('LW_002',[{GPKUWECHSELID:'999'}],{day:'2026-12-02'}));const r=await lwBaseRegistry(s);assert.equal(r.entries.length,2);assert.equal(r.active.get('LW_002').stageId,a2.r.id);assert.equal((await rows(s,a1.m))[0].parent,'0001');
 const old=await base(s,make('LW_002',[{GPKUWECHSELID:'777'}],{day:'2026-11-01'}));assert.equal((await lwBaseRegistry(s)).active.get('LW_002').stageId,a2.r.id);await verifyLwBase(s,old.r,old.m);
});
test('43 regular and LW003 now activate; legacy LW007 distinguishes uncollected status',async()=>{
 const s=store();for(const f of [make('LW_003'),make('LW_002',[{}],{base:false})]){const r=await staged(s,f);assert.equal((await activateLwBase(s,r)).state,'activated');}
 const {m}=await base(s,make('LW_007',[{ANTWORT_ID:'001'}],{revision:1}));const [r]=await rows(s,m);assert.equal(r.statuses.EINGANG_PROZESSSTATUSID.state,'nicht-erhoben');assert.equal(r.statuses.ANTWORT_PROZESSSTATUSID.state,'fehlt');assert.equal((await lwBaseRegistry(s)).entries.length,3);
});
test('44 conflict on same source day and invalid edges preserve prior confirmed data',async()=>{
 const s=store(),first=await base(s,make('LW_005'));
 await assert.rejects(staged(s,make('LW_005',[{CRMAUFTRAGSID:'9'}])),/Konflikt/);
 const bad=await staged(s,make('LW_005',[{ANMELDUNG_ANTWORT_ID:'12'}],{day:'2026-12-02'}));await assert.rejects(activateLwBase(s,bad),/ungültige Beziehungen/);
 const c=await staged(s,make('LW_005',[{CRMAUFTRAGSID:'01',SPARTE:'Strom'},{CRMAUFTRAGSID:'01',SPARTE:'Gas'}],{day:'2026-12-03'}));await assert.rejects(activateLwBase(s,c),/widersprüchliche Kopffelder/);assert.equal((await lwBaseRegistry(s)).active.get('LW_005').stageId,first.r.id);
});
test('45 interrupted activation, orphan parts and safe retry',async()=>{
 const s=store(),r=await staged(s,make('LW_002',Array.from({length:600},()=>({})))),ctrl=new AbortController();
 await assert.rejects(activateLwBase(s,r,ctrl.signal,(phase)=>{if(phase.includes('rücklesen'))ctrl.abort();}),{name:'AbortError'});
 assert.equal((await lwBaseRegistry(s)).entries.length,0);assert.ok((await lwBaseRegistry(s)).orphanParts>0);await activateLwBase(s,r);assert.equal((await lwBaseRegistry(s)).entries.length,1);
});
test('46 damaged original part or REF cannot activate',async()=>{
 const s=store(),ref=await putRef(s),r=await staged(s,make('LW_002',[{FXPROZESSSTATUSID:'101'}]),ref),part=(await lwStageRegistry(s)).files.find(n=>n.includes('-part-'));const original=s.files.get(part);s.files.set(part,'{}');await assert.rejects(activateLwBase(s,r));s.files.set(part,original);const rv=s.files.get(ref.version);s.files.set(ref.version,'{}');await assert.rejects(activateLwBase(s,r));assert.equal((await lwBaseRegistry(s)).entries.length,0);s.files.set(ref.version,rv);await activateLwBase(s,r);
});
test('47 storage write/readback failure prevents manifest; corrupted confirmed part fails closed',async()=>{
 const s=store(),r=await staged(s,make('LW_002'));const bad={...s,async create(n,v){if(lwBasePartPattern.test(n))throw Error('disk full');return s.create(n,v);}};await assert.rejects(activateLwBase(bad,r),/disk full/);assert.equal((await lwBaseRegistry(s)).entries.length,0);const {manifest:m}=await activateLwBase(s,r);const part=[...s.files.keys()].find(n=>lwBasePartPattern.test(n)),prior=s.files.get(part);s.files.set(part,'{}');await assert.rejects(verifyLwBase(s,r,m),/verändert/);await assert.rejects(activateLwBase(s,r),/verändert/);s.files.set(part,prior);s.files.delete(part);await assert.rejects(lwBaseRegistry(s),/fehlt/);});
test('48 archive copy-only and repeated run reuse archive/prepared proof, exclusive verified removal',async()=>{
 const s=store(),f=make('LW_002'),{r,m}=await base(s,f),sim=archiveSim(f);
 assert.equal((await a(s,r,m,sim,false)).state,'copy-only');assert.equal(sim.removed,0);assert.equal(sim.writes,1);const files=[...s.files.keys()];
 assert.equal((await a(s,r,m,sim,false)).state,'copy-only');assert.deepEqual([...s.files.keys()],files);assert.equal(sim.writes,1);
 assert.equal((await a(s,r,m,sim,true)).state,'archived');assert.equal(sim.removed,1);assert.equal(sim.writes,1);const state=await lwBaseRegistry(s);assert.equal((await lwArchiveStates(s,state.entries)).get(r.id),'archived');
});
test('49 archive collision preserves existing different file and does not overwrite',async()=>{
 const s=store(),f=make('LW_002'),{r,m}=await base(s,f),sim=archiveSim(f);sim.archive.set('2026/KW_49/'+f.name,new File(['different'],f.name));const out=await a(s,r,m,sim,true);assert.equal(out.state,'archived');assert.equal(sim.archive.size,2);assert.equal(await sim.archive.get('2026/KW_49/'+f.name).text(),'different');assert.equal(sim.removed,1);
});
test('50 changed input and damaged archive readback cannot remove original',async()=>{
 const s=store(),f=make('LW_002'),{r,m}=await base(s,f),sim=archiveSim(f);sim.change(make('LW_002',[{GPKUWECHSELID:'0002'}]));assert.equal((await a(s,r,m,sim,true)).state,'open');assert.equal(sim.removed,0);
 const sim2=archiveSim(f);sim2.target=async()=>({async inspect(){return new File(['different'],'x');},async write(){throw Error('unexpected');}});assert.equal((await a(s,r,m,sim2,true)).state,'open');assert.equal(sim2.removed,0);
});
test('51 no archive without valid activation; corruption between verified copy and removal blocks deletion',async()=>{
 const s=store(),f=make('LW_002'),{r,m}=await base(s,f),sim=archiveSim(f);const mf=[...s.files.keys()].find(n=>lwBaseManifestPattern.test(n));const original=s.files.get(mf);s.files.delete(mf);await assert.rejects(a(s,r,m,sim,true));assert.equal(sim.removed,0);s.files.set(mf,original);
 const actual=sim.target,part=[...s.files.keys()].find(n=>lwBasePartPattern.test(n));sim.target=async paths=>{const target=await actual(paths);return{inspect:n=>target.inspect(n),async write(n,file){await target.write(n,file);s.files.set(part,'{}');}}};assert.equal((await a(s,r,m,sim,true)).state,'open');assert.equal(sim.removed,0);
});
test('52 full backup and restore preserve BASE and archive evidence, exclude orphan normalized attempts',async()=>{
 const s=store(),f=make('LW_002'),{r,m}=await base(s,f),sim=archiveSim(f);assert.equal((await a(s,r,m,sim,false)).state,'copy-only');const name='ka-lw-base-part-'+'0'.repeat(32)+'-000000.json';await s.create(name,await seal({orphan:true}));
 const b=store(),out=store();await fullBackup(s,undefined,b,'0.6.0-alpha.2');await fullRestore(b,out);assert.ok(!out.files.has(name));const reg=await lwBaseRegistry(out);assert.equal(reg.entries.length,1);assert.equal(reg.active.size,1);assert.equal((await lwArchiveStates(out,reg.entries)).get(r.id),'copy-only');await verifyLwBase(out,r,m);
});
test('53 stored reference version retained after REF update, absent vs unknown status preserved',async()=>{
 const s=store(),ref=await putRef(s),r=await staged(s,make('LW_005',[{CRM_STATUS_ID:'101',A_STATUS_ID:'999'}]),ref);await saveRef(s,[{...refRows[0],name:'New name'},{...refRows[0],id:'999'}],ref.version);const {manifest:m}=await activateLwBase(s,r);const [row]=await rows(s,m);assert.equal(m.referenceVersion,ref.version);assert.equal(row.statuses.CRM_STATUS_ID.state,'zugeordnet');assert.equal(row.statuses.A_STATUS_ID.state,'unbekannt');assert.equal(row.statuses.K_STATUS_ID.state,'fehlt');
});
test('54 archive refuses matching bytes with another declared source day',async()=>{
 const s=store(),f=make('LW_002'),{r,m}=await base(s,f),other=make('LW_002',[{}],{day:'2026-12-02'}),sim=archiveSim(other);assert.equal((await a(s,r,m,sim,true)).state,'open');assert.equal(sim.removed,0);assert.equal(sim.archive.size,0);
});
test('55 late archive collision and changed archive copy after preparation block removal',async()=>{
 const s=store(),f=make('LW_002'),{r,m}=await base(s,f),sim=archiveSim(f);let inspected=0;sim.target=async()=>({async inspect(){return ++inspected===1?null:new File(['other'],'collision.csv');},async write(){throw Error('must not overwrite');}});const result=await a(s,r,m,sim,true);assert.equal(result.state,'open');assert.match(result.detail,/gleichzeitig belegt/);assert.equal(sim.removed,0);
});
test('56 missing preparation cannot make a removed archive receipt trustworthy',async()=>{
 const s=store(),f=make('LW_002'),{r,m}=await base(s,f),sim=archiveSim(f);assert.equal((await a(s,r,m,sim,true)).state,'archived');const reg=await lwBaseRegistry(s);const n=[...s.files.keys()].find(n=>n.startsWith('ka-lw-archive-')&&n.endsWith('-prepared.json'));s.files.delete(n);await assert.rejects(lwArchiveStates(s,reg.entries),/ohne bestätigte Vorbereitung/);
});

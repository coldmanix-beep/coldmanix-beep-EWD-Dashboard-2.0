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


const {checkLwCatalog,lwMetricDefinitions,lwWidgetReservations}=require('../dist/ka/test/lw-kpi-catalog.cjs');
const {observedLwMetrics,ageGroup,classifyLwStatus,lwScenario}=require('../dist/ka/test/lw-kpis.cjs');
test('beta1 preserves 47 metrics, 49 widget reservations, no reused IDs or enabled EBD',()=>{
 assert.deepEqual(checkLwCatalog(['KA-W001','KA-Q-JOIN']),{metrics:53,widgets:49});assert.throws(()=>checkLwCatalog(['LW-M001']),/Doppelte/);
 assert.equal(lwMetricDefinitions.find(d=>d.id==='LW-M046').implementation,'disabled');assert.equal(lwWidgetReservations.find(w=>w.id==='LW-W031').disabled,true);
 assert.equal(lwMetricDefinitions.find(d=>d.id==='LW-M007').implementation,'unavailable');
});
test('beta1 exact age boundaries, technical status and no inferred operative class',()=>{
 assert.deepEqual(['2026-12-01','2026-11-24','2026-11-23','2026-11-01','2026-10-31','2026-09-02','2026-09-01','2025-12-01','2025-11-30','2026-12-02',null].map(d=>ageGroup(d,'2026-12-01')),['0–7','0–7','8–30','8–30','31–90','31–90','91–365','91–365','>365','Nach Quelltag','Unbekannt']);
 assert.equal(classifyLwStatus('11002361',new Map([['11002361','operative']])),'technical');assert.equal(classifyLwStatus('101'),'unclassified');assert.equal(classifyLwStatus('101',new Map([['101','operative']])),'operative');
});
test('beta1 missing sources stay missing; a known zero is not a missing value',async()=>{
 const s=store();const missing=await observedLwMetrics(s);assert.equal(missing.length,lwMetricDefinitions.filter(d=>d.implementation==='observed').length);assert.ok(missing.every(x=>x.value===null));
 await ingest(s,make('LW_002',[{FXPROZESSSTATUSID:'101'}]));await refreshLwHistory(s);const v=Object.fromEntries((await observedLwMetrics(s)).map(x=>[x.id,x]));assert.equal(v['LW-M001'].value,1);assert.equal(v['LW-M002'].value,0);assert.equal(v['LW-M003'].value,1);assert.equal(v['LW-M011'].value,null);assert.equal(v['LW-M040'].groups.LW_002,1);assert.equal(v['LW-M040'].groups.LW_003,0);
});
test('beta1 snapshot vs accumulated register, dedupe, scope and no cross-source addition',async()=>{
 const s=store();await ingest(s,make('LW_002',[{GPKUWECHSELID:'old'.replace('old','99')}]));await ingest(s,make('LW_002',[{GPKUWECHSELID:'001',FXPROZESSSTATUSID:'11002361'},{GPKUWECHSELID:'001',FXPROZESSSTATUSID:'11002361'},{GPKUWECHSELID:'002',FXPROZESSSTATUSID:'101'}],{day:'2026-12-08',base:false}));
 await ingest(s,make('LW_003',[{GPKUWECHSELID:'001'},{GPKUWECHSELID:'002'}]));await ingest(s,make('LW_003',[{GPKUWECHSELID:'001'},{GPKUWECHSELID:'003'}],{day:'2026-12-08',base:false}));
 await ingest(s,make('LW_005',[{CRMAUFTRAGSID:'001',ANMELDUNG_ID:'100'},{CRMAUFTRAGSID:'001',ANMELDUNG_ID:'101'}]));await ingest(s,make('LW_006',[{CRMAUFTRAGSID:'001',CRM_KATEGORIE:'E02'}]));await ingest(s,make('LW_007',[{GPKUWECHSELID:'001',IST_KUENDIGUNG:'1',ANTWORT_ID:'201'},{GPKUWECHSELID:'001',IST_KUENDIGUNG:'1',ANTWORT_ID:'202'},{GPKUWECHSELID:'002',IST_KUENDIGUNG:'0'}]));
 await refreshLwHistory(s);const v=Object.fromEntries((await observedLwMetrics(s)).map(x=>[x.id,x]));for(const [id,n] of Object.entries({'LW-M001':2,'LW-M002':1,'LW-M003':1,'LW-M006':2,'LW-M011':3,'LW-M015':1,'LW-M022':1,'LW-M024':2}))assert.equal(v[id].value,n,id);
 assert.equal(v['LW-M024'].groups['Kündigung'],1);assert.equal(v['LW-M024'].groups.Sonstige,1);assert.ok(Object.values(v).every(x=>x.coverage==='NOT_PROVEN'));assert.equal(v['LW-M001'].asOf,'2026-12-08');
});
test('beta1 scenario preserves zero capacity, productiveness, available work and null denominator',()=>{
 const p={fte:2,days:20,productiveShare:.5,hoursPerDay:8,casesPerProductiveDay:10,minutesPerCase:30,stock:100,inflow:50,months:3};const x=lwScenario(p);assert.equal(x.capacity,200);assert.equal(x.productiveHours,160);assert.deepEqual(x.periods.map(p=>p.stock),[0,0,0]);assert.equal(x.periods[0].completed,150);assert.equal(x.periods[0].requiredHours,75);assert.equal(lwScenario({...p,productiveShare:0}).periods[0].requiredFte,null);assert.throws(()=>lwScenario({...p,productiveShare:1.1}));assert.throws(()=>lwScenario({...p,stock:-1}));
});
const {checkedLwSettings,checkedLwLayout,emptyLwSettings,readLwSettings,writeLwSettings,resolveLwClass,resolveLwAlias}=require('../dist/ka/test/lw-settings.cjs');
const placement={instanceId:'w1',widgetId:'LW-W001',x:0,y:0,w:4,h:2,renderer:'number'};
test('beta1 registry layout rejects disabled/foreign widgets, duplicate instances, overlaps and arbitrary fields',()=>{
 assert.equal(checkedLwLayout([placement,{...placement,instanceId:'w2',x:4}]).length,2);
 for(const a of [[{...placement,widgetId:'LW-W031'}],[{...placement,widgetId:'KA-W001'}],[placement,{...placement,instanceId:'w2',x:3}],[placement,{...placement,x:4}],[{...placement,renderer:'html'}],[{...placement,script:'x'}],[{...placement,w:13}]])assert.throws(()=>checkedLwLayout(a));
});
test('beta1 sealed exact reference and alias rules, draft/approve/rollback and stale-writer rejection',async()=>{
 const s=store();const ref={id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]};await saveRef(s,[ref],'');const rv=(await versions(s))[0];const r={source:'LW_002',field:'FXPROZESSSTATUSID',id:'101',reference:rv,class:'operative',priority:'A',queue:'Test',errorClass:''};const alias={source:'LW_005',field:'TARIF',raw:'Test-Tarif',dimension:'product',code:'test',label:'Test'};const cfg={status:[r],aliases:[alias],boards:{clarification:[placement]}};
 const d=await writeLwSettings(s,'','draft','',cfg);assert.equal(d.active,'');assert.equal(resolveLwClass(d.settings,'LW_002',r.field,'101',rv,'zugeordnet'),'unclassified');await assert.rejects(writeLwSettings(s,'','draft','',cfg),/geändert/);const a=await writeLwSettings(s,d.latest,'approve',d.draft);assert.equal(resolveLwClass(a.settings,'LW_002',r.field,'101',rv,'zugeordnet'),'operative');assert.equal(resolveLwClass(a.settings,'LW_003',r.field,'101',rv,'zugeordnet'),'unclassified');assert.equal(resolveLwClass(a.settings,'LW_002',r.field,'101',rv,'Konflikt'),'unclassified');assert.equal(resolveLwAlias(a.settings,'LW_005','TARIF','product','Test-Tarif').code,'test');assert.equal(resolveLwAlias(a.settings,'LW_005','TARIF_LT_AUFTRAG','product','Test-Tarif'),null);assert.equal(resolveLwAlias(a.settings,'LW_005','TARIF','product','test-tarif'),null);
 await assert.rejects(writeLwSettings(s,a.latest,'draft','',{...cfg,status:[{...r,id:'999'}]}),/fehlt/);assert.throws(()=>checkedLwSettings({...cfg,status:[r,r]}));assert.throws(()=>checkedLwSettings({...cfg,status:[{...r,id:'11002361'}]}));
 const d2=await writeLwSettings(s,a.latest,'draft','',emptyLwSettings());const a2=await writeLwSettings(s,d2.latest,'approve',d2.draft);assert.deepEqual(a2.settings,emptyLwSettings());const r2=await writeLwSettings(s,a2.latest,'rollback',a.active);assert.deepEqual(r2.settings,cfg);
 await ingest(s,make('LW_002',[{FXPROZESSSTATUSID:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10'}]),{version:rv,rows:[ref]});await refreshLwHistory(s);const k=(await observedLwMetrics(s)).find(x=>x.id==='LW-M004');assert.equal(k.value,1);assert.equal(k.ruleVersion,r2.active);
 const b=store(),out=store();await fullBackup(s,undefined,b,'0.6.0-alpha.3');await fullRestore(b,out);assert.deepEqual((await readLwSettings(out)).settings,cfg);assert.deepEqual(await observedLwMetrics(out),await observedLwMetrics(s));
});

const {acquisitionMetrics,checkedAcquisitionScope}=require('../dist/ka/test/lw-acquisition.cjs');
const metricMap=async(s,filter={})=>Object.fromEntries((await acquisitionMetrics(s,filter)).map(v=>[v.id,v]));
test('beta1 acquisition cohort, attempts and positive answers are independently deduplicated',async()=>{
 const s=store();
 await ingest(s,make('LW_005',[
 {CRMAUFTRAGSID:'001',CRM_ANGELEGTAM:'01.10.2026 10:00:00',ANMELDUNG_ID:'100',ANMELDUNG_ANTWORT_ID:'201',AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:'01.11.2026',ALTLIEFKUENDIGUNG:'-1',KUENDIGUNG_ID:'301'},
 {CRMAUFTRAGSID:'001',CRM_ANGELEGTAM:'01.10.2026 10:00:00',ANMELDUNG_ID:'100',ANMELDUNG_ANTWORT_ID:'201',AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:'01.11.2026',ALTLIEFKUENDIGUNG:'-1',KUENDIGUNG_ID:'301'},
 {CRMAUFTRAGSID:'001',CRM_ANGELEGTAM:'01.10.2026 10:00:00',ANMELDUNG_ID:'101',ALTLIEFKUENDIGUNG:'-1',KUENDIGUNG_ID:'301'},
 {CRMAUFTRAGSID:'002',CRM_ANGELEGTAM:'01.11.2026 10:00:00',SPARTE:'Gas',ANMELDUNG_ID:'102',ANMELDUNG_ANTWORT_ID:'202',AA_STATUS_ID:'11000480',AA_GEMELDETER_BEGINN:'01.01.2027'},
 {CRMAUFTRAGSID:'003',CRM_ANGELEGTAM:'01.11.2026 10:00:00'}
 ]));
 await ingest(s,make('LW_005',[{CRMAUFTRAGSID:'001',CRM_ANGELEGTAM:'01.10.2026 10:00:00',ANMELDUNG_ID:'101',ALTLIEFKUENDIGUNG:'-1'}],{day:'2026-12-08',base:false}));
 let v=await metricMap(s);
 for(const [id,n] of Object.entries({'LW-M015':3,'LW-M016':2,'LW-M017':3,'LW-M018':2,'LW-M020':1,'LW-M021':1,'LW-M027':1,'LW-M041':1,'LW-M042':1}))assert.equal(v[id].value,n,id);
 assert.equal(v['LW-M052'].value,1);assert.deepEqual({...v['LW-M052'].groups},{31:1});
 assert.equal(v['LW-M019'].value,200/3);assert.equal(v['LW-M027'].groups['2026-11'],1);assert.equal(v['LW-M041'].groups['2026-10'],1);
 v=await metricMap(s,{from:'2026-11-01',to:'2026-11-30',sector:'Gas',knowledge:'2026-12-01'});
 assert.equal(v['LW-M052'].value,null);
 assert.equal(v['LW-M015'].value,1);assert.equal(v['LW-M018'].value,1);assert.equal(v['LW-M019'].value,100);assert.equal(v['LW-M042'].value,1);
 v=await metricMap(s,{knowledge:'2026-11-30'});assert.ok(Object.values(v).every(x=>x.value===null));
 v=await metricMap(s,{from:'2026-01-01',to:'2026-01-31'});assert.equal(v['LW-M015'].value,0);assert.equal(v['LW-M019'].value,null);
 assert.throws(()=>checkedAcquisitionScope({from:'2026-02-30'}));assert.throws(()=>checkedAcquisitionScope({from:'2026-03-01',to:'2026-01-01'}));
});
test('beta1 acquisition uses latest observation of the same answer and does not invent a delivery date',async()=>{
 const s=store();
 await ingest(s,make('LW_005',[
 {CRMAUFTRAGSID:'001',ANMELDUNG_ID:'100',ANMELDUNG_ANTWORT_ID:'201',AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:'01.11.2026'},
 {CRMAUFTRAGSID:'002',ANMELDUNG_ID:'102',ANMELDUNG_ANTWORT_ID:'202',AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:'01.11.2026'},
 {CRMAUFTRAGSID:'002',ANMELDUNG_ID:'103',ANMELDUNG_ANTWORT_ID:'203',AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:'01.12.2026'}
 ]));
 await ingest(s,make('LW_005',[{CRMAUFTRAGSID:'001',ANMELDUNG_ID:'100',ANMELDUNG_ANTWORT_ID:'201',AA_STATUS_ID:'999',AA_GEMELDETER_BEGINN:'01.11.2026'}],{day:'2026-12-08',base:false}));
 let v=await metricMap(s,{knowledge:'2026-12-01'});assert.equal(v['LW-M018'].value,2);assert.equal(v['LW-M027'].value,1);
 v=await metricMap(s);assert.equal(v['LW-M018'].value,1);assert.equal(v['LW-M027'].value,0);assert.equal(v['LW-M042'].value,0);assert.match(v['LW-M027'].detail,/1 positive Aufträge ohne eindeutig/);
});
test('beta1 acquisition fails closed on an attempt ID reused by a different parent',async()=>{
 const s=store();
 await ingest(s,make('LW_005',[{CRMAUFTRAGSID:'001',ANMELDUNG_ID:'100'}]));
 await ingest(s,make('LW_005',[{CRMAUFTRAGSID:'002',ANMELDUNG_ID:'100'}],{day:'2026-12-08',base:false}));
 await assert.rejects(acquisitionMetrics(s),/widersprüchliche Zuordnung/);
});

test('beta1 shared scope, historical status, role counts and E02 reason',async()=>{
 const s=store();
 await ingest(s,make('LW_003',[{GPKUWECHSELID:'01',FXPROZESSSTATUSID:'101',SENDER:'A',SENDER_ROLLE:'LF'},{GPKUWECHSELID:'02',SPARTE:'Gas'}]));
 await ingest(s,make('LW_003',[{GPKUWECHSELID:'01',FXPROZESSSTATUSID:'102'}],{day:'2026-12-08',base:false}));
 await ingest(s,make('LW_006',[{CRM_GRUND:'abc'},{CRM_KATEGORIE:'E01'},{SPARTE:'Gas'}]));
 await refreshLwHistory(s);
 const read=async q=>Object.fromEntries((await observedLwMetrics(s,undefined,undefined,q)).map(x=>[x.id,x]));
 const v=await read({knowledge:'2026-12-02',sector:'Strom'});
 assert.equal(v['LW-M012'].groups['101'],1);
 assert.equal(v['LW-M014'].groups['SENDER · LF · A'],1);
 assert.equal(v['LW-M013'].value,null);
 assert.equal(v['LW-M023'].groups.ABC,1);
 assert.equal(v['LW-M023'].value,1);
 assert.equal((await read({}))['LW-M012'].groups['102'],1);
 assert.equal((await read({knowledge:'2025-01-01'}))['LW-M012'].value,null);
 assert.equal((await read({from:'2026-02-01'}))['LW-M011'].value,0);
});
test('LW snapshots require an attested pair and count exact changes', async()=>{
 const s=store();
 for(const [day,ids] of [['2026-12-01',['01','02']],['2026-12-08',['02','03','03']]]){
  await ingest(s,make('LW_002',ids.map(GPKUWECHSELID=>({GPKUWECHSELID})),{day,base:day.endsWith('01')}));
 }
 await refreshLwHistory(s);
 for(const [snapshotPair,expected] of [['',null],['2026-12-01/2026-12-08',1]]){
  const v=await observedLwMetrics(s,undefined,undefined,{snapshotPair});
  for(const id of ['LW-M008','LW-M009','LW-M010'])assert.equal(v.find(x=>x.id===id).value,expected);
 }
});
test('order delta uses matching sources and periods, unsupported company selection stays null',async()=>{
 const s=store();
 await ingest(s,make('LW_005',[{TARIF:'A',LIEFERANTCODENR:'0001'},{TARIF:'B'}]));
 await ingest(s,make('LW_006',[{TARIF:'A'},{CRM_KATEGORIE:'E01'}]));
 await refreshLwHistory(s);
 const read=async q=>Object.fromEntries((await observedLwMetrics(s,undefined,undefined,q)).map(x=>[x.id,x]));
 const window={from:'2026-01-01',to:'2026-01-31'};
 assert.equal((await read({}))['LW-M048'].value,null);
 assert.equal((await read(window))['LW-M048'].value,1);
 assert.equal((await read({...window,tariff:'A'}))['LW-M048'].value,0);
 const v=await read({...window,company:'0001'});
 assert.equal(v['LW-M015'].value,1);assert.equal(v['LW-M022'].value,null);assert.equal(v['LW-M048'].value,null);
});

test('LW007 M025 matches explicit PI/reason pairs on distinct latest parents, not rows or generic text',async()=>{
 const s=store();
 await ingest(s,make('LW_007',[
  {GPKUWECHSELID:'01',PRUEFIDENT_EINGANG:'12345',NATRANSAKTIONSGRUND:'Z01',ANTWORT_ID:'201'},
  {GPKUWECHSELID:'01',PRUEFIDENT_EINGANG:'12345',NATRANSAKTIONSGRUND:'Z01',ANTWORT_ID:'202'},
  {GPKUWECHSELID:'02',PRUEFIDENT_EINGANG:'12345',NATRANSAKTIONSGRUND:'Z02'},
  {GPKUWECHSELID:'03',PRUEFIDENT_EINGANG:'12345',NATRANSAKTIONSGRUND:'Z01',SPARTE:'Gas'}
 ]));await refreshLwHistory(s);
 const q=async opts=>(await observedLwMetrics(s,undefined,undefined,opts)).find(v=>v.id==='LW-M025');
 assert.equal((await q({})).value,null);
 assert.equal((await q({infoPairs:''})).value,null);
 assert.equal((await q({infoPairs:'12345:z01'})).value,2);
 assert.equal((await q({infoPairs:'12345:Z01',sector:'Strom'})).value,1);
 assert.equal((await q({infoPairs:'12345:Z99'})).value,0);
 await ingest(s,make('LW_007',[{GPKUWECHSELID:'02',PRUEFIDENT_EINGANG:'',NATRANSAKTIONSGRUND:'Z02'}],{day:'2026-12-08',base:false}));await refreshLwHistory(s);
 assert.equal((await q({infoPairs:'12345:Z01'})).value,null);
 assert.equal((await q({infoPairs:'12345:Z01',knowledge:'2026-12-01'})).value,2);
 assert.throws(()=>checkedAcquisitionScope({snapshotPair:'2026-02-30/2026-12-01'}));
 assert.throws(()=>checkedAcquisitionScope({snapshotPair:'2026-12-08/2026-12-01'}));
 assert.throws(()=>checkedAcquisitionScope({infoPairs:'12345:Z01,invalid'}));
});
test('approved company target code filters both CRM sources; ambiguous, missing and draft mappings fail closed',async()=>{
 const s=store();const cfg={status:[],boards:{},aliases:[
  {source:'LW_005',field:'LIEFERANTCODENR',raw:'001',dimension:'company',code:'A',label:'Gesellschaft A'},
  {source:'LW_005',field:'LIEFERANTCODENR',raw:'002',dimension:'company',code:'B',label:'Gesellschaft B'},
  {source:'LW_006',field:'ABSENDER_ID',raw:'10',dimension:'company',code:'A',label:'Gesellschaft A'},
  {source:'LW_006',field:'EMPFAENGER_ID',raw:'20',dimension:'company',code:'B',label:'Gesellschaft B'}
 ]};
 await ingest(s,make('LW_005',[{LIEFERANTCODENR:'001'},{LIEFERANTCODENR:'002'}]));
 await ingest(s,make('LW_006',[{ABSENDER_ID:'10'},{ABSENDER_ID:'10',EMPFAENGER_ID:'20'},{ABSENDER_ID:'99'}]));await refreshLwHistory(s);
 const read=async q=>Object.fromEntries((await observedLwMetrics(s,undefined,undefined,q)).map(v=>[v.id,v]));
 const q={companyCode:'A',from:'2026-01-01',to:'2026-01-31'};
 const draft=await writeLwSettings(s,'','draft','',cfg);assert.equal((await read(q))['LW-M015'].value,null);
 const active=await writeLwSettings(s,draft.latest,'approve',draft.draft);const r=await read(q);
 assert.equal(r['LW-M015'].value,1);assert.equal(r['LW-M022'].value,1);assert.equal(r['LW-M022'].uncertain,2);assert.equal(r['LW-M048'].value,null);assert.equal(r['LW-M022'].ruleVersion,active.active);
 assert.equal((await read({...q,companyCode:'B'}))['LW-M015'].value,1);assert.equal((await read({...q,companyCode:'B'}))['LW-M022'].value,null);
});
test('M050 separates E03 acquisition partners from incoming cancellations and does not invent a total',async()=>{
 const s=store();await ingest(s,make('LW_005',[{KATEGORIE_CODE:'E03',ALTLIEFCODE:'0001'},{KATEGORIE_CODE:'E03',ALTLIEFCODE:'0001'},{KATEGORIE_CODE:'E02',ALTLIEFCODE:'0001'}]));
 await ingest(s,make('LW_007',[{GPKUWECHSELID:'01',ABSENDER:'Test LF',IST_KUENDIGUNG:'1',ANTWORT_ID:'21'},{GPKUWECHSELID:'01',ABSENDER:'Test LF',IST_KUENDIGUNG:'1',ANTWORT_ID:'22'},{GPKUWECHSELID:'02',ABSENDER:'Test LF',IST_KUENDIGUNG:'0'}]));await refreshLwHistory(s);
 const v=(await observedLwMetrics(s)).find(v=>v.id==='LW-M050');assert.equal(v.value,null);assert.equal(v.state,'observed-incomplete');assert.equal(v.groups['E03-Aufträge nach Altlieferant'],2);assert.equal(v.groups['LW007-Kündigungseingänge'],1);assert.equal(v.dimensions.Altlieferant['0001'],2);assert.equal(v.dimensions.Absender['Test LF'],1);
});

test('M040 distinguishes missing, empty and repeated deliveries at knowledge date',async()=>{
 const s=store();
 await ingest(s,make('LW_003',[{GPKUWECHSELID:'01'},{GPKUWECHSELID:'01'}]));
 await ingest(s,make('LW_003',[],{day:'2026-12-08',base:false}));
 await refreshLwHistory(s);
 const read=async knowledge=>(await observedLwMetrics(s,undefined,undefined,{knowledge})).find(x=>x.id==='LW-M040');
 const a=await read('2026-12-01'),b=await read('2026-12-08');
 assert.equal(a.dimensions.Lieferungen.LW_003,1);
 assert.equal(a.dimensions['Letzte Zeilenzahl'].LW_003,2);
 assert.equal(a.dimensions['Letzte eindeutige IDs'].LW_003,1);
 assert.equal(b.dimensions.Lieferungen.LW_003,2);
 assert.equal(b.dimensions['Letzte Zeilenzahl'].LW_003,0);
 assert.equal(b.dimensions['Letzte Zeilenzahl'].LW_005,undefined);
 assert.equal(b.value,null);assert.match(b.detail,/leere Lieferung/);
});
test('M013 counts only approved errors in exact REF and excludes process conflicts',async()=>{
 const s=store(),ref={id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]};
 await saveRef(s,[ref],'');const rv=(await versions(s))[0];
 const row={FXPROZESSSTATUSID:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10'};
 await ingest(s,make('LW_003',[row,{...row,FXPROZESSID:'12'}]),{version:rv,rows:[ref]});await refreshLwHistory(s);
 const read=async()=> (await observedLwMetrics(s)).find(x=>x.id==='LW-M013');
 const d=await writeLwSettings(s,'','draft','',{...emptyLwSettings(),status:[{source:'LW_003',field:'FXPROZESSSTATUSID',id:'101',reference:rv,class:'operative',priority:'A',queue:'Test',errorClass:'Prüffall'}]});
 assert.equal((await read()).value,null);await writeLwSettings(s,d.latest,'approve',d.draft);
 const v=await read();assert.equal(v.value,1);assert.equal(v.groups['Prüffall'],1);assert.deepEqual(v.referenceVersions,[rv]);
});

test('M052 counts one elapsed calendar interval per order and excludes ambiguous or reversed pairs',async()=>{
 const s=store();
 const row=(order,id,start)=>({
  CRMAUFTRAGSID:order,CRM_ANGELEGTAM:'28.03.2026 10:00:00',
  ANMELDUNG_ID:id,ANMELDUNG_ANTWORT_ID:'2'+id,AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:start
 });
 await ingest(s,make('LW_005',[
  row('01','11','30.03.2026'),row('01','12','30.03.2026'),
  row('02','13','28.03.2026'),row('03','14','27.03.2026'),
  row('04','15','01.04.2026'),row('04','16','02.04.2026'),
  row('05','17',''),row('06','18','01.01.2027')
 ]));
 const m=(await metricMap(s))['LW-M052'];
 assert.equal(m.value,2);
 assert.deepEqual({...m.groups},{0:1,2:1});
 assert.match(m.detail,/Ohne verwertbares Zeitpaar: 4/);
});

test('private LW confirmation evidence binds exact selection and input, survives restore, never auto-consents',async()=>{
 const s=store();
 await ingest(s,make('LW_007',[{PRUEFIDENT_EINGANG:'12345',NATRANSAKTIONSGRUND:'Z01'}]));
 await refreshLwHistory(s);
 const read=async(folder,scope)=>(await observedLwMetrics(folder,undefined,undefined,scope)).find(x=>x.id==='LW-M025');
 const q={infoPairs:'12345:Z01'};
 const proof=(await read(s,q)).confirmation;
 assert.match(proof,/^ka-lw-confirmation-[a-f0-9]{64}\.json$/);
 assert.equal((await read(s,{infoPairs:'12345:z01'})).confirmation,proof);
 assert.notEqual((await read(s,{...q,sector:'Strom'})).confirmation,proof);
 assert.notEqual((await read(s,{infoPairs:'12345:Z02'})).confirmation,proof);
 const b=store(),restored=store();
 await fullBackup(s,undefined,b,'0.6.0-alpha.3');
 await fullRestore(b,restored);
 assert.equal(await restored.read(proof),await s.read(proof));
 assert.equal((await read(restored,{})).value,null);
 s.files.set(proof,'{}');
 await assert.rejects(read(s,q),/Bestätigung/);
});

test('Revision 8 matrix matches all 49 widgets, metric bindings and 57 collision-free placements',()=>{
 const {defaultLwLayout}=require('../dist/ka/test/lw-layouts.cjs');
 const {lwWidgetReservations}=require('../dist/ka/test/lw-kpi-catalog.cjs');
 const matrix=require('node:fs').readFileSync(require('node:path').join(__dirname,'../../docs/P5A_LW_ABNAHME.md'),'utf8');
 const lines=matrix.split('\n').filter(line=>line.startsWith('| LW-W'));
 const boards={'Management Cockpit':'management','Klärfallmanagement':'clarification',Prozessmonitor:'process',Neukundengewinnung:'acquisition',Kundenabwanderung:'cancellation',Einsatzplanung:'staffing',Versorgungskarte:'geo'};
 const layouts=Object.fromEntries(Object.values(boards).map(b=>[b,defaultLwLayout(b)]));
 assert.equal(lines.length,49);
 assert.equal(Object.values(layouts).flat().length,57);
 const seen=new Set();
 for(const line of lines){
  const [,id,,metrics,,size,slots]=line.split('|').map(v=>v.trim());
  const widget=lwWidgetReservations.find(w=>w.id===id);
  assert.deepEqual(widget.metrics,metrics.split(', '),id);
  assert.equal(widget.disabled,id==='LW-W031');
  if(widget.disabled)continue;
  const [minW,minH]=size.split('×').map(Number);
  for(const slot of slots.split(', ')){
   const [,name,x,y,w,h]=slot.match(/^(.+) (\d+)\/(\d+)\/(\d+)\/(\d+)$/);
   const p=layouts[boards[name]].find(item=>item.widgetId===id);
   assert.deepEqual([p.x,p.y,p.w,p.h],[x,y,w,h].map(Number),id);
   assert.ok(p.w>=minW&&p.h>=minH,id);
   seen.add(p.instanceId);
  }
 }
 assert.equal(seen.size,57);
});

test('Revision 8: cross-check each of the 53 metric decisions with one five-source cohort',async()=>{
 const s=store(),day='2026-12-08';
 const ref={id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]};
 await saveRef(s,[ref],'');
 const reference=(await versions(s))[0],index={version:reference,rows:[ref]};
 const match={FXPROZESSSTATUSID:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10'};
 await ingest(s,make('LW_002',[{GPKUWECHSELID:'01'},{GPKUWECHSELID:'02'}]),index);
 await ingest(s,make('LW_002',[{...match,GPKUWECHSELID:'02'},{GPKUWECHSELID:'03',FXPROZESSSTATUSID:'11002361'}],{day,base:false}),index);
 await ingest(s,make('LW_003',[{...match,PRUEFIDENT:'12345',SENDER_ROLLE:'LF',EMPFAENGER_ROLLE:'NB'},{}],{day}),index);
 await ingest(s,make('LW_005',[
  {CRMAUFTRAGSID:'01',KATEGORIE_CODE:'E03',ALTLIEFCODE:'0001',ALTLIEFKUENDIGUNG:'-1',KUENDIGUNG_ID:'301',ANMELDUNG_ID:'101',ANMELDUNG_ANTWORT_ID:'201',AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:'02.01.2026'},
  {CRMAUFTRAGSID:'02',KATEGORIE_CODE:'E01',ALTLIEFKUENDIGUNG:'0'}
 ],{day}));
 await ingest(s,make('LW_006',[{CRM_KATEGORIE:'E02',CRM_GRUND:'Z01'},{CRM_KATEGORIE:'E01',CRM_GRUND:'Z02'}],{day}));
 await ingest(s,make('LW_007',[{PRUEFIDENT_EINGANG:'12345',NATRANSAKTIONSGRUND:'Z01',ABSENDER:'Test LF'}],{day}));
 await refreshLwHistory(s);
 const draft=await writeLwSettings(s,'','draft','',{...emptyLwSettings(),status:['LW_002','LW_003'].map(source=>({
  source,field:'FXPROZESSSTATUSID',id:'101',reference,class:'operative',priority:'A',queue:'Test',errorClass:'Prüffall'
 }))});
 const active=await writeLwSettings(s,draft.latest,'approve',draft.draft);
 const query={from:'2026-01-01',to:day,knowledge:day,sector:'Strom',snapshotPair:'2026-12-01/'+day,infoPairs:'12345:Z01'};
 const values=await observedLwMetrics(s,undefined,undefined,query);
 const byId=new Map(values.map(v=>[v.id,v]));
 assert.equal(values.length,byId.size);
 const expected={
  1:2,2:1,3:1,4:1,5:'unavailable',6:2,7:'unavailable',8:1,9:1,10:1,
  11:2,12:2,13:1,14:2,15:2,16:1,17:1,18:1,19:50,20:1,
  21:1,22:1,23:1,24:1,25:1,26:'unavailable',27:1,28:'unavailable',29:'unavailable',30:'unavailable',
  31:'unavailable',32:'unavailable',33:'unavailable',34:'unavailable',35:'scenario',36:'scenario',37:'scenario',38:'scenario',39:'reserved',40:null,
  41:1,42:0,43:'unavailable',44:'unavailable',45:'scenario',46:'disabled',47:null,48:1,49:'reserved',50:null,
  51:2,52:1,53:'reserved'
 };
 const report=[];
 for(let i=1;i<=53;i++){
  const id='LW-M'+String(i).padStart(3,'0'),d=lwMetricDefinitions.find(x=>x.id===id),v=byId.get(id),target=expected[i];
  if(typeof target==='string'){
   assert.equal(d.implementation,target,id);
   assert.equal(v,undefined,id);
   assert.ok(d.rule.length,id);
  }else{
   assert.equal(d.implementation,'observed',id);
   assert.equal(v.value,target,id);
   assert.equal(v.ruleVersion,active.active,id);
   assert.equal(v.coverage,'NOT_PROVEN',id);
   if([4,13].includes(i))assert.deepEqual(v.referenceVersions,[reference]);
   if([8,9,10,25].includes(i))assert.match(v.confirmation,/^ka-lw-confirmation-/);
  }
  report.push([id,d.sources.join(', ')||'—',d.grain,d.timeBasis,target===null?'kein Gesamtwert':target,v?(v.value??'kein Gesamtwert'):d.implementation]);
 }
 const m=id=>byId.get('LW-M'+String(id).padStart(3,'0'));
 assert.equal(m(21).groups['E03 / Flag 1 / ID beobachtet'],1);
 assert.equal(m(21).groups['E01 / Flag 0 / keine ID beobachtet'],1);
 assert.deepEqual({...m(23).groups},{Z01:1});
 assert.equal(m(40).dimensions.Lieferungen.LW_002,2);
 assert.equal(m(47).state,'not-available');
 assert.equal(m(50).dimensions.Altlieferant['0001'],1);
 assert.equal(m(50).dimensions.Absender['Test LF'],1);
 assert.equal(m(52).groups['1'],1);
 for(const months of [3,6,12]){
  const plan=lwScenario({months,stock:m(4).value,fte:1,days:10,hoursPerDay:8,productiveShare:.5,casesPerProductiveDay:2,minutesPerCase:60,inflow:11});
  assert.equal(plan.capacity,10);
  assert.equal(plan.productiveHours,40);
  assert.equal(plan.periods.length,months);
  assert.equal(plan.periods[0].requiredHours,12);
  assert.equal(plan.periods[0].requiredFte,0.3);
  assert.equal(plan.periods.at(-1).stock,months+1);
 }
 if(process.env.EWD_LW_MATRIX)require('node:fs').writeFileSync(process.env.EWD_LW_MATRIX,report.map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n',{flag:'wx'});
});

test('LW full backup accepts beta version metadata and rejects malformed versions before writing',async()=>{
 const source=store();
 await source.create('ewd-p2-ordner.json',JSON.stringify({format:'ewd-p2-folder-1',role:'workspace'}));
 await ingest(source,make('LW_003'));
 await refreshLwHistory(source);
 for(const version of ['0.6.0-alpha.3','0.6.0-beta.3','0.4.12']){
  const backup=store(),restored=store();
  await fullBackup(source,undefined,backup,version);
  await fullRestore(backup,restored);
  assert.deepEqual(restored.files,source.files);
 }
 const rejected=store();
 await assert.rejects(fullBackup(source,undefined,rejected,'0.6.0-beta.3/invalid'),/Programmversion/);
 assert.equal(rejected.files.size,0);
});

test('M047 accepts only exclusively negative attempts in the approved REF revision',async()=>{
 const s=store();
 const ref={id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]};
 await saveRef(s,[ref],'');
 const reference=(await versions(s))[0];
 const attempt=(a,r,status)=>({CRMAUFTRAGSID:'01',ANMELDUNG_ID:a,ANMELDUNG_ANTWORT_ID:r,AA_STATUS_ID:status});
 await ingest(s,make('LW_005',[
  attempt('01','11','101'),attempt('01','11','101'),attempt('01','12','101'),
  attempt('02','21','101'),attempt('02','22','11003237'),
  attempt('03','31','102')
 ]),{version:reference,rows:[ref]});
 await refreshLwHistory(s);
 const read=async()=> (await observedLwMetrics(s)).find(v=>v.id==='LW-M047');
 const d=await writeLwSettings(s,'','draft','',{...emptyLwSettings(),status:[{
  source:'LW_005',field:'AA_STATUS_ID',id:'101',reference,class:'operative',priority:'A',queue:'Test',errorClass:'Anmeldung abgelehnt'
 }]});
 assert.equal((await read()).value,null);
 await writeLwSettings(s,d.latest,'approve',d.draft);
 assert.equal((await read()).value,1);
 const changed={...ref,name:'Anderer Stand'};
 await saveRef(s,[changed],reference);
 const other=(await versions(s)).find(v=>v!==reference);
 assert.ok(other);
 await ingest(s,make('LW_005',[attempt('04','41','101')],{day:'2026-12-08',base:false}),{version:other,rows:[changed]});
 await refreshLwHistory(s);
 assert.equal((await read()).value,null);
});

test('approved role and party mappings preserve direction, raw names and unresolved cases',async()=>{
 const s=store();
 const ref={id:'101',name:'Test',short:'Test',key:'A',processId:'11',process:'Test',groupId:'10',group:'Test',tableId:'12',table:'Test',flags:[]};
 await saveRef(s,[ref],'');
 const reference=(await versions(s))[0];
 const row={FXPROZESSSTATUSID:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10',SENDER:'Alpha',EMPFAENGER:'Alpha',SENDER_ROLLE:'A',EMPFAENGER_ROLLE:'B'};
 await ingest(s,make('LW_003',[row,{...row,SENDER_ROLLE:'B'},{...row,FXPROZESSID:'12'}]),{version:reference,rows:[ref]});
 await ingest(s,make('LW_005',[{KATEGORIE_CODE:'E03',ALTLIEFCODE:'0001',TARIF:'Tarif A'}]));
 await refreshLwHistory(s);
 const aliases=[
  ['LW_003','SENDER_ROLLE','role','A','NB','Netzbetreiber'],
  ['LW_003','EMPFAENGER_ROLLE','role','B','LF','Lieferant'],
  ['LW_003','SENDER','partner','Alpha','P1','Testnetz'],
  ['LW_005','TARIF','product','Tarif A','T1','Testprodukt'],
  ['LW_005','TARIF','generation','Tarif A','G1','Testgeneration'],
  ['LW_005','ALTLIEFCODE','partner','0001','P2','Testlieferant']
 ].map(([source,field,dimension,raw,code,label])=>({source,field,dimension,raw,code,label}));
 const cfg={...emptyLwSettings(),aliases,status:[{source:'LW_003',field:'FXPROZESSSTATUSID',id:'101',reference,class:'operative',priority:'A',queue:'Test',errorClass:'Prüffall'}]};
 assert.throws(()=>checkedLwSettings({...cfg,aliases:[{...aliases[0],code:'OTHER'}]}));
 const draft=await writeLwSettings(s,'','draft','',cfg);
 const read=async()=>Object.fromEntries((await observedLwMetrics(s)).map(m=>[m.id,m]));
 assert.equal((await read())['LW-M015'].dimensions.products['Nicht zugeordnet'],1);
 await writeLwSettings(s,draft.latest,'approve',draft.draft);
 const v=await read(),errors=v['LW-M013'],orders=v['LW-M015'].dimensions;
 assert.equal(errors.value,2);
 assert.deepEqual({...errors.dimensions.byNetwork},{'SENDER · P1 · Testnetz':1});
 assert.deepEqual({...errors.dimensions.bySupplier},{'EMPFAENGER · Rohwert · Alpha':2});
 assert.deepEqual({...errors.dimensions.unmappedRoles},{SENDER:1});
 assert.equal(v['LW-M014'].groups['EMPFAENGER · B · Alpha'],3);
 assert.equal(orders.products['T1 · Testprodukt'],1);
 assert.equal(orders.generations['G1 · Testgeneration'],1);
 assert.equal(orders.mappedSuppliers['P2 · Testlieferant'],1);
 assert.equal(orders.tariffs['Tarif A'],1);
});

test('LW viewer checks aggregates before commit, rejects private fields, restores exact releases',async()=>{
 const {publicLwMetrics,checkedLwRelease,publishLw,lwReleases}=require('../dist/ka/test/lw-release.cjs');
 const s=store(),out=store();
 await ingest(s,make('LW_003',[{SENDER:'Geheimer Rohwert',EMPFAENGER:'Privat',SENDER_ROLLE:'Privat',FXPROZESSSTATUSID:'101'}]));
 await refreshLwHistory(s);
 const v=publicLwMetrics(await observedLwMetrics(s),{},emptyLwSettings(),0,false);
 assert.doesNotMatch(JSON.stringify(v),/Geheimer|Privat|ka-lw-|GPKUWECHSELID/);
 assert.equal(v.metrics.find(m=>m.id==='LW-M012').groups['101'],1);
 assert.equal(v.metrics.find(m=>m.id==='LW-M014').dimensions.roles['SENDER · Unbekannt'],1);
 for(const mutate of [
  r=>r.private='x',r=>r.metrics[0].raw='secret',r=>r.metrics[0].dimensions.raw={x:1},
  r=>r.metrics[0].groups.customer=1,r=>r.metrics[0].id='LW-M046',r=>r.metrics[0].value=-1,
  r=>r.filters.company='private raw name',r=>r.metrics.pop(),
  r=>r.boards.management=[{...placement,instanceId:'raw'}],
  r=>r.metrics.find(m=>m.id==='LW-M019').value=50
 ]){
  const copy=structuredClone(v);mutate(copy);assert.throws(()=>checkedLwRelease(copy));
 }
 await assert.rejects(publishLw(out,{...v,pilot:true}));
 const failed=store(),create=failed.create;
 failed.create=async(n,t)=>{if(n.endsWith('.ok.json'))throw Error('quota');await create(n,t);};
 await assert.rejects(publishLw(failed,v),/quota/);
 assert.deepEqual(await lwReleases(failed),[]);
 assert.equal(await publishLw(out,v),true);
 assert.equal(await publishLw(out,v),false);
 const b=store(),restored=store();
 await fullBackup(s,out,b,'0.6.0-beta.3');await fullRestore(b,store(),restored);
 assert.equal(JSON.stringify(await lwReleases(restored)),JSON.stringify([v]));
 out.files.set([...out.files.keys()].find(n=>!n.endsWith('.ok.json')),'{}');
 await assert.rejects(lwReleases(out),/beschädigt/);
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {previewLw,previewDeliveryGroups}=require('../dist/ka/test/lw-preview.cjs');
const {lwProfiles,identifyExport,exportContracts,lwStagingCatalog}=require('../dist/ka/test/export-contract.cjs');
const {parseRef}=require('../dist/ka/test/ref001.cjs');
const profile=id=>lwProfiles.find(p=>p.id===id);
const quote=s=>/[;"\r\n]/.test(String(s))?'"'+String(s).replaceAll('"','""')+'"':String(s);
function fixture(id,rows,opts={}){
 const p=profile(id),rev=p.revisions.find(r=>r.revision===opts.revision)||p.revisions[0];
 const header=opts.header||rev.columns;
 const base={[p.key]:'000001',[p.creationField]:p.dateFormat==='ISO'?'2026-01-01':'01.01.2026 12:00:00',SPARTE:'Strom'};
 const text=[header.join(';'),...rows.map(r=>rev.columns.map(c=>quote({...base,...r}[c]??'')).join(';'))].join('\r\n')+(opts.noFinalNewline?'':'\r\n');
 const data=opts.cp1252?Buffer.from(text,'latin1'):Buffer.from(text);
 const content=opts.bom?Buffer.concat([Buffer.from([239,187,191]),data]):data;
 return new File([content],opts.name||p.exportName+'_BASE_2026-12-01.csv',{type:'text/csv'});
}
const refHeader='ProzessStatus_ID;Prozess-Status_FS;Kurzbezeichnung;Identkey;Prozess_ID;Prozess;ProzessGruppen_ID;Prozess-Gruppe;Tabellen-ID;Tabelle;Anfangsstatus;freigegeben;wartet_auf_extern;wartet_auf_intern;kritisch;Klärfall;verworfen;beendet_positiv;beendet_negativ;beendet';
const refRow='101;SYN;Kurz;A;11;Test;10;Team;12;Tabelle;False;False;True;False;True;True;False;False;False;False';
const reference={version:'synthetic-ref',rows:parseRef(new TextEncoder().encode(refHeader+'\r\n'+refRow).buffer).rows};
const states=(r,f)=>r.status.find(s=>s.field===f);
const link=(r,role)=>r.relations.find(s=>s.role===role);
const verify=async(file,ref)=>previewLw(file,ref,()=>{},{chunkBytes:13});
test('20 native central filename catalog isolates existing KA and LW previews',async()=>{
 assert.deepEqual(Object.keys(exportContracts),['KA_001','KA_003','KA_005','KA_006']);
 for(const p of lwProfiles){const file=fixture(p.id,[{}]);assert.equal(identifyExport(file.name),null);assert.equal(identifyExport(file.name,lwStagingCatalog).id,p.id);const r=await verify(file);assert.equal(r.source,p.id);assert.equal(r.readRows,1);assert.equal(r.distinctParents,1);assert.equal(r.columns,p.revisions[0].columns.length);assert.equal(r.revision,p.revisions[0].revision);assert.equal(r.sha256,createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex'));assert.equal(r.completeness,'NOT_PROVEN');assert.equal(r.referenceVersion,null);}
});
test('21 native REF_001 status, process and group match, unknown, conflict, missing and no reference',async()=>{
 const file=fixture('LW_002',[{GPKUWECHSELID:'01',FXPROZESSSTATUSID:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10'},{GPKUWECHSELID:'02',FXPROZESSSTATUSID:'101',FXPROZESSID:'12'},{GPKUWECHSELID:'03',FXPROZESSSTATUSID:'999'},{GPKUWECHSELID:'04'}]);
 const r=await verify(file,reference);assert.equal(r.strategy,'SNAPSHOT');assert.equal(r.referenceVersion,reference.version);assert.deepEqual(states(r,'FXPROZESSSTATUSID'),{field:'FXPROZESSSTATUSID',notCollected:0,missing:1,noReference:0,unknown:1,conflict:1,matched:1});
 const without=await verify(file);assert.equal(states(without,'FXPROZESSSTATUSID').noReference,3);assert.equal(states(without,'FXPROZESSSTATUSID').unknown,0);
 const regular=fixture('LW_003',[{}],{name:profile('LW_003').exportName+'_2026-12-01 (1).CSV'});const period=await verify(regular);assert.equal(period.role,'REGULAR');assert.equal(period.strategy,'DELTA_UPSERT');
});
test('22 schema revisions 89/93/94 and status absence are not empty values',async()=>{
 for(const rev of profile('LW_007').revisions){const r=await verify(fixture('LW_007',[{}],{revision:rev.revision}),reference);assert.equal(r.columns,rev.columns.length);const state=states(r,'EINGANG_PROZESSSTATUSID');assert.equal(state.notCollected,rev.revision===3?0:1);assert.equal(state.missing,rev.revision===3?1:0);}
});
test('23 LW007 repeated parent and response, valid plus blank GEO, conflicting GEO, missing pairs',async()=>{
 const r=await verify(fixture('LW_007',[{GPKUWECHSELID:'01',ANTWORT_ID:'11'},{GPKUWECHSELID:'01',ANTWORT_ID:'11',LIEFERSTELLE_PLZ:'01234',LIEFERSTELLE_ORT:'Teststadt'},{GPKUWECHSELID:'01',ANTWORT_ID:'12',LIEFERSTELLE_PLZ:'01234',LIEFERSTELLE_ORT:'teststadt'},{GPKUWECHSELID:'02',ANTWORT_ID:'21',LIEFERSTELLE_PLZ:'00001',LIEFERSTELLE_ORT:'Test A'},{GPKUWECHSELID:'02',ANTWORT_ID:'21',LIEFERSTELLE_PLZ:'00002',LIEFERSTELLE_ORT:'Test B'},{GPKUWECHSELID:'03',LIEFERSTELLE_PLZ:'123'}]),reference);
 assert.equal(r.readRows,6);assert.equal(r.distinctParents,3);assert.equal(r.repeatedParentRows,3);assert.equal(r.conflictingParents,0);assert.equal(link(r,'response').links,3);assert.deepEqual(r.geo,{collected:true,unique:1,conflicting:1,withoutValidPair:1,invalidPairRows:1});assert.equal(r.geo.unique+r.geo.conflicting+r.geo.withoutValidPair,r.distinctParents);
 // No raw parent/child IDs, addresses or rows are returned as results.
 assert.ok(!JSON.stringify(r).includes('Teststadt'));assert.ok(!('rows'in r));assert.ok(!('partition'in r));
});
test('24 LW005 and LW006 relations are scoped to parent and outgoing, orphan response flagged',async()=>{
 const a=await verify(fixture('LW_005',[{CRMAUFTRAGSID:'01',ANMELDUNG_ID:'10',ANMELDUNG_ANTWORT_ID:'20'},{CRMAUFTRAGSID:'01',ANMELDUNG_ID:'10',ANMELDUNG_ANTWORT_ID:'21'},{CRMAUFTRAGSID:'01',ANMELDUNG_ID:'11',ANMELDUNG_ANTWORT_ID:'20'},{CRMAUFTRAGSID:'02',ANMELDUNG_ANTWORT_ID:'99'}]));
 assert.equal(a.distinctParents,2);assert.equal(link(a,'registration').links,2);assert.equal(link(a,'registration_response').links,3);assert.equal(link(a,'registration_response').missingParentRows,1);
 const b=await verify(fixture('LW_006',[{CRMAUFTRAGSID:'01',KUENDIGUNG_ID:'10',ANTWORT_ID:'20',CRM_KATEGORIE:'E02'},{CRMAUFTRAGSID:'01',KUENDIGUNG_ID:'10',ANTWORT_ID:'21',CRM_KATEGORIE:'E02'},{CRMAUFTRAGSID:'01',KUENDIGUNG_ID:'10',ANTWORT_ID:'bad',CRM_KATEGORIE:'E02'},{CRMAUFTRAGSID:'02',ANTWORT_ID:'20',CRM_KATEGORIE:'E02'}]));
 assert.equal(b.distinctParents,2);assert.equal(link(b,'output').links,1);assert.equal(link(b,'response').links,2);assert.equal(link(b,'response').invalidIdRows,1);assert.equal(link(b,'response').missingParentRows,1);
});
test('25 dates, later delivery date and conflicting parent fields are separate from as-of',async()=>{
 const r=await verify(fixture('LW_005',[{CRMAUFTRAGSID:'01',CRM_ANGELEGTAM:'01.01.2026 10:15:00',AA_GEMELDETER_BEGINN:'01.02.2027'},{CRMAUFTRAGSID:'01',CRM_ANGELEGTAM:'03.12.2026 00:01:00'},{CRMAUFTRAGSID:'02',CRM_ANGELEGTAM:'31.02.2026'},{CRMAUFTRAGSID:'03',CRM_ANGELEGTAM:''}]));
 assert.equal(r.asOf,'2026-12-01');assert.equal(r.conflictingParents,1);assert.deepEqual(r.dateRoles.created,{first:'2026-01-01',last:'2026-12-03',valid:2,missing:1,invalid:1,future:1});assert.equal(r.dateRoles.reportedStart.future,1);assert.equal(r.dateRoles.reportedStart.invalid,0);
});
test('26 missing and invalid key, wrong header/filename, corrupt width/quote reject, empty registered header distinct',async()=>{
 const p=profile('LW_005');
 await assert.rejects(verify(fixture(p.id,[{CRMAUFTRAGSID:''}])),/Pflichtschlüssel/);
 await assert.rejects(verify(fixture(p.id,[{CRMAUFTRAGSID:'abc'}])),/Pflichtschlüssel/);
 await assert.rejects(verify(fixture(p.id,[{}],{header:[...p.revisions[0].columns].reverse()})),/Kopfzeile/);
 await assert.rejects(verify(fixture(p.id,[{}],{name:p.exportName+'_BASE.csv'})),/Dateiname/);
 await assert.rejects(verify(new File([p.revisions[0].columns.join(';')+'\r\n1;2'],p.exportName+'_BASE_2026-12-01.csv')),/Spaltenzahl/);
 await assert.rejects(verify(new File([p.revisions[0].columns.join(';')+'\r\n"abc'],p.exportName+'_BASE_2026-12-01.csv')),/Anführungszeichen/);
 const r=await verify(fixture(p.id,[]));assert.equal(r.readRows,0);assert.ok(r.warnings.some(w=>w.includes('Nur Kopfzeile')));
});
test('27 CP1252, BOM, multiline quoted field, leading zero ID and PLZ, no terminal newline',async()=>{
 const rows=[{CRMAUFTRAGSID:'00001',LIEFERSTELLE_PLZ:'01234',LIEFERSTELLE_ORT:'Süd',EBD_ANTWORTGRUND:'"Text;\r\nTest"'},{CRMAUFTRAGSID:'1',LIEFERSTELLE_PLZ:'01234',LIEFERSTELLE_ORT:'Süd'}];
 for(const opts of [{cp1252:true},{bom:true},{noFinalNewline:true}]){const r=await verify(fixture('LW_006',rows,opts));assert.equal(r.readRows,2);assert.equal(r.distinctParents,2);assert.equal(r.geo.unique,2);assert.equal(r.encoding,opts.cp1252?'Windows-1252':opts.bom?'UTF-8 mit BOM':'UTF-8');}
});
test('28 abort, expected hash and source limits reject before preview',async()=>{
 const file=fixture('LW_007',[{}]);const abort=new AbortController();abort.abort();await assert.rejects(previewLw(file,reference,()=>{},{signal:abort.signal}),{name:'AbortError'});await assert.rejects(previewLw(file,reference,()=>{},{expectedSha256:'0'.repeat(64)}),/Original/);
 const tooLarge={name:file.name,size:97*1024*1024,slice(){throw Error('must not read oversized file');}};await assert.rejects(previewLw(tooLarge),/Profilgrenze/);
});
test('29 actual worker dispatcher: LW read-only result and unchanged KA route',async()=>{
 const sent=[];let handler;global.self={addEventListener(type,fn){assert.equal(type,'message');handler=fn;},postMessage(msg){sent.push(msg);}};
 try{require('../dist/ka/test/worker.cjs');const file=fixture('LW_002',[{FXPROZESSSTATUSID:'101',FXPROZESSID:'11',FXPROZESSGRUPPENID:'10'}]);await handler({data:{previewLwFile:file,reference}});const result=sent.at(-1).result;assert.equal(result.source,'LW_002');assert.equal(result.distinctParents,1);assert.equal(result.status[0].matched,1);assert.ok(sent.some(x=>x.progress));assert.ok(!('partition'in result));assert.ok(!('payload'in result));
 const {csv,name,values}=require('../scripts/fixtures-ka.cjs');sent.length=0;await handler({data:{file:new File([csv('KA_003',[values.order('SYN-A','SYN-B')])],name('KA_003','2026-12-01'))}});assert.equal(sent.at(-1).result.parsed.partition.kind,'KA_003');assert.equal(sent.at(-1).result.parsed.partition.rows.length,1);assert.ok(typeof sent.at(-1).result.payload==='string');
 sent.length=0;await handler({data:{previewLwFile:fixture('LW_002',[{GPKUWECHSELID:''}])}});assert.match(sent.at(-1).error,/Pflichtschlüssel/);assert.equal(sent.at(-1).system,false);
 }finally{delete global.self;}
});

test('30 source-scope classification preserves distinct E02 and actual incoming cancellations',async()=>{
 const a=await verify(fixture('LW_006',[{CRMAUFTRAGSID:'01',CRM_KATEGORIE:'E02'},{CRMAUFTRAGSID:'01',CRM_KATEGORIE:'e02'},{CRMAUFTRAGSID:'02',CRM_KATEGORIE:'E01'},{CRMAUFTRAGSID:'03',CRM_KATEGORIE:''},{CRMAUFTRAGSID:'04',CRM_KATEGORIE:'E02'},{CRMAUFTRAGSID:'04',CRM_KATEGORIE:'E01'},{CRMAUFTRAGSID:'05',CRM_KATEGORIE:'E02'},{CRMAUFTRAGSID:'05',CRM_KATEGORIE:''}]));
 assert.deepEqual(a.scope,{field:'CRM_KATEGORIE',eligible:1,other:1,unknown:2,conflicting:1});
 const b=await verify(fixture('LW_007',[{GPKUWECHSELID:'01',IST_KUENDIGUNG:'1'},{GPKUWECHSELID:'01',IST_KUENDIGUNG:'1'},{GPKUWECHSELID:'02',IST_KUENDIGUNG:'0'},{GPKUWECHSELID:'03',IST_KUENDIGUNG:'1'},{GPKUWECHSELID:'03',IST_KUENDIGUNG:'0'},{GPKUWECHSELID:'04',IST_KUENDIGUNG:''}]));
 assert.deepEqual(b.scope,{field:'IST_KUENDIGUNG',eligible:1,other:1,unknown:1,conflicting:1});
});

test('31 batch selection same source/date conflict, identical hash and different date preserved',async()=>{
 const a=await verify(fixture('LW_002',[{}])),b=await verify(fixture('LW_002',[{GPKUWECHSELID:'02'}]));
 const c=await verify(fixture('LW_002',[{}],{name:profile('LW_002').exportName+'_2026-12-02.csv'}));
 const d=await verify(fixture('LW_003',[{}]));
 assert.equal(a.sha256,c.sha256);assert.deepEqual(previewDeliveryGroups([a,c,d]),[]);
 assert.deepEqual(previewDeliveryGroups([a,a,c]),[{source:'LW_002',asOf:'2026-12-01',count:2,distinctHashes:1,state:'identisch'}]);
 assert.deepEqual(previewDeliveryGroups([a,b,a,c]),[{source:'LW_002',asOf:'2026-12-01',count:3,distinctHashes:2,state:'Konflikt'}]);
});

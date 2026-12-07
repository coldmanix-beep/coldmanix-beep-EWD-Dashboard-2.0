'use strict';
const{test}=require('node:test'),assert=require('node:assert/strict');
const out=name=>require('../dist/ka/test/'+name+'.cjs');
const{exportContracts,identifyExport,validateExportContract,checkedDelivery}=out('export-contract');
const{parseCSV,identity,types}=out('schema');
const{KaLedger,encodePartition}=out('ledger');
const{kpiSession}=out('kpi');
const{csv,name,values}=require('../scripts/fixtures-ka.cjs');
const baseName=(kind,day)=>name(kind,day).replace('_'+day,'_BASE_'+day);
const parse=async(kind,day,rows,base=true)=>(await parseCSV(base?baseName(kind,day):name(kind,day),new TextEncoder().encode(csv(kind,rows)).buffer));
function memory(){const files=new Map();return{files,names:async()=>[...files.keys()],read:async name=>{if(!files.has(name))throw Error('missing');return files.get(name);},create:async(name,text)=>{if(files.has(name))throw Error('exists');files.set(name,text);}};}
const sample=kind=>kind==='KA_001'?[values.invoice('PRIVATE-R','PRIVATE-A','PRIVATE-V','01.01.2020',{EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht'})]:kind==='KA_003'?[values.order('PRIVATE-A','PRIVATE-V')]:kind==='KA_005'?[values.forecast(7,'zum Monatsende',{VERTRAGSART:'Belief_S',VERTRAGSENDE:'31.12.4999'})]:[{...values.invoice('PRIVATE-R','PRIVATE-A','PRIVATE-V','01.01.2020'),EXPORT_TYP:'SNAPSHOT',RECHNUNGSSTATUS:'Prognose',FEHLERGRUND:''}];
test('Zentraler Vertrag erkennt vier Langnamen, BASE/laufend, Case, Kopien und gültige ISO-Tage',async()=>{
 for(const kind of types){
  for(const base of[true,false])for(const suffix of['',' (1)','(2)']){
   const n=(base?baseName(kind,'2028-02-29'):name(kind,'2028-02-29')).replace('.csv',suffix+'.CSV').toLowerCase();
   const id=identifyExport(n);assert.equal(id.id,kind);assert.equal(id.asOf,'2028-02-29');assert.equal(id.filenameRole,base?'BASE':'REGULAR');
   const parsed=await parseCSV(n,new TextEncoder().encode(csv(kind,sample(kind))).buffer);assert.equal(parsed.partition.source.baseAsOf,base||kind==='KA_001'?'2028-02-29':null);
  }
  for(const bad of[baseName(kind,'2027-02-29'),baseName(kind,'2028-13-01'),baseName(kind,'2028.01.01'),name(kind,'2028-01-01').replace('_2028-01-01','_BASE')])assert.equal(identity(bad),null);
 }
 assert.equal(identifyExport('LW_001_FIKTIV_BASE_2028-01-01.csv'),null);
 const contract={...exportContracts.KA_003,id:'LW_001',board:'LW',exportName:'LW_001_NUR_SYNTHETISCH',mode:'MULTI_SNAPSHOT',base:'EXPLICIT_OBSERVATIONS'};
 assert.throws(()=>validateExportContract(contract));
 const explicit={...contract,columns:[...contract.columns,'BEOBACHTET_AM'],observationField:'BEOBACHTET_AM',keyColumns:['BEOBACHTET_AM','AbrechnungID']};assert.doesNotThrow(()=>validateExportContract(explicit));
 assert.equal(identifyExport('LW_001_NUR_SYNTHETISCH_BASE_2028-01-01.csv',{LW_001:explicit}).id,'LW_001');
 assert.throws(()=>validateExportContract({...explicit,mode:'EVENT_HISTORY',base:'EXPLICIT_EVENTS',eventTimeField:null}));
});
test('BASE-Inhalt, Legacy-BASE, gemischte Typen, Vordatierung und belegte Min/Max ohne falsche Vollständigkeit',async()=>{
 const rows=[...sample('KA_001'),values.invoice('PRIVATE-FUTURE','PRIVATE-B','PRIVATE-W','01.01.2030',{EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht'})];
 const parsed=await parse('KA_001','2028-01-03',rows);const d=parsed.partition.source;
 assert.equal(d.role,'BASE');assert.equal(d.sourceAsOf,'2028-01-03');assert.equal(d.technicalExecutedAt,null);assert.equal(d.completeness,'NOT_PROVEN');
 assert.deepEqual(d.dates.invoice,{first:'2020-01-01',last:'2030-01-01',values:2,missing:0,invalid:0,future:1,unit:'day'});
 assert.equal((await parse('KA_001','2028-01-03',rows,false)).partition.source.role,'LEGACY_BASE');
 await assert.rejects(parse('KA_001','2028-01-03',rows.map(r=>({...r,EXPORT_TYP:'DELTA'}))),/BASE-Dateiname/);
 await assert.rejects(parse('KA_001','2028-01-03',[rows[0],{...rows[1],EXPORT_TYP:'DELTA'}],false),/gemischt/);
 await assert.rejects(parse('KA_006','2028-01-03',[{...sample('KA_006')[0],EXPORT_TYP:'BASE'}]),/widersprechen/);
 assert.throws(()=>checkedDelivery({...d,baseAsOf:'2020-01-01'},exportContracts.KA_001,d.sourceAsOf));
});
test('Verspäteter BASE überschreibt keine neueren Rechnungen; As-of kennt historische Werte erst am Quellstichtag',async()=>{
 const folder=memory(),ledger=await new KaLedger(folder).open();
 const row=(id,total,mode,date='01.01.2020')=>values.invoice(id,'PRIVATE-A','PRIVATE-V',date,{EXPORT_TYP:mode,RECHNUNGSSTATUS:'Gebucht',GESAMTRECHNUNG:total,RESTBETRAG:'-5,00'});
 await ledger.import(await parse('KA_001','2028-01-10',[row('PRIVATE-R','20,00','DELTA')],false),false);
 await ledger.import(await parse('KA_001','2028-01-03',[row('PRIVATE-R','10,00','BASE'),row('PRIVATE-B','30,00','BASE'),row('PRIVATE-FUTURE','100,00','BASE','01.01.2030')]),false);
 const calculate=async(asOf)=>{const s=kpiSession({},{asOf});for(const entry of ledger.active())s.add([await ledger.load(entry)]);return s.finish().report;};
 const latest=await calculate('2028-01-10');assert.equal(latest.series.outputYear[0].values.issued,2);assert.equal(latest.series.outputYear[0].values.volumeCents,5000);assert.equal(latest.cube.sources.KA_001.future,1);
 assert.equal((await calculate('2028-01-03')).series.outputYear[0].values.volumeCents,4000);
 assert.equal((await calculate('2024-01-01')).cube.sources.KA_001,undefined);
 const after=await parse('KA_001','2028-01-17',[row('PRIVATE-R','25,00','BASE')]);await ledger.import(after,false);
 assert.equal((await calculate('2028-01-17')).series.outputYear[0].values.volumeCents,5500);
 assert.equal((await ledger.import(after,false)).state,'duplicate');
 await assert.rejects(ledger.import(await parse('KA_001','2028-01-17',[row('PRIVATE-R','40,00','BASE')]),false),/Korrektur/);
 const prior=[...folder.files];const reopened=await new KaLedger(folder).open();assert.equal(reopened.rejected,0);assert.deepEqual([...folder.files],prior);
 const restore=new KaLedger(memory());await restore.restore(await reopened.backup());assert.equal(restore.entries.length,3);assert.ok(restore.entries.every(e=>e.source));
});
test('SNAPSHOT und gewichteter Snapshot bleiben eine Beobachtung pro Stichtag, auch bei identischen Originalbytes',async()=>{
 for(const kind of['KA_003','KA_005','KA_006']){
  const ledger=await new KaLedger(memory()).open(),first=await parse(kind,'2028-01-03',sample(kind));
  await ledger.import(first,false);const second=await parse(kind,'2028-01-17',sample(kind),false);
  assert.equal(first.hash,second.hash);await ledger.import(second,false);assert.equal(ledger.active().length,2);
  const s=kpiSession();for(const e of ledger.active())s.add([await ledger.load(e)]);const r=s.finish().report;
  assert.deepEqual(r.cube.sources[kind].observed,['2028-01-03','2028-01-17']);assert.equal(r.cube.sources[kind].coverage.baseDates[0],'2028-01-03');assert.equal(r.cube.sources[kind].coverage.completeness,'NOT_PROVEN');
  if(kind==='KA_005')assert.equal(out('cube').queryCube(r.cube.sources[kind],{origin:'2028-01-17',from:'2028-01-01',to:'2028-12-31'}).weight,7);
  else assert.equal(out('cube').queryCube(r.cube.sources[kind],{from:'2028-01-17',to:'2028-01-17'}).count,1);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE-|\.csv|originalName/);
 }
});
test('CSV-Spannenparser erhält Quotes, CRLF und exakte Feldgrenzen ohne Textverkettung',async()=>{
 const raw='Synthetisch; erste Zeile\r\nzweite "Zeile"';
 const parsed=await parse('KA_003','2028-01-03',[values.order('SYN-A','SYN-V',{Fehlergrund:raw})]);
 assert.equal(out('schema').cell('KA_003',parsed.partition.rows[0],'Fehlergrund'),raw);
 assert.equal((await parse('KA_003','2028-01-03',[values.order('SYN-A','SYN-V',{Fehlergrund:'S'.repeat(65536)})])).partition.rows.length,1);
 await assert.rejects(parse('KA_003','2028-01-03',[values.order('SYN-A','SYN-V',{Fehlergrund:'S'.repeat(65537)})]),/zu lang/);
 const broken=csv('KA_003',[values.order('SYN-A','SYN-V',{Fehlergrund:'"quote"'})]).replace('"""quote"""','"quote" x');
 await assert.rejects(parseCSV(baseName('KA_003','2028-01-03'),new TextEncoder().encode(broken).buffer),/Anführungszeichen/);
});
test('Unbelegte Provenienz wird vor dem Registermarker gesperrt; leere BASE-Snapshots bleiben echte Nullbeobachtungen',async()=>{
 const folder=memory(),ledger=await new KaLedger(folder).open(),parsed=await parse('KA_001','2028-01-03',sample('KA_001'));
 parsed.partition.source.dates.invoice.first='1900-01-01';await assert.rejects(ledger.import(parsed,false),/widersprechen/);assert.equal(folder.files.size,0);
 for(const kind of types){const empty=await parse(kind,'2028-01-03',[]);assert.equal(empty.partition.source.role,'BASE');assert.equal(empty.partition.source.content,'EMPTY');const s=kpiSession();s.add([empty.partition]);const r=s.finish().report;assert.deepEqual(r.cube.sources[kind].observed,['2028-01-03']);assert.deepEqual(r.cube.sources[kind].coverage.baseDates,['2028-01-03']);}
});
test('0.4.7-Partition ohne Exportbeleg bleibt bytegleich und kann Legacy-BASE ohne Originalname rekonstruieren',async()=>{
 const folder=memory(),ledger=await new KaLedger(folder).open(),parsed=await parse('KA_001','2028-01-03',sample('KA_001'),false);delete parsed.partition.source;
 await ledger.import(parsed,false);const before=[...folder.files];const reopened=await new KaLedger(folder).open(),s=kpiSession();for(const e of reopened.active())s.add([await reopened.load(e)]);
 const r=s.finish().report;assert.deepEqual(r.cube.sources.KA_001.coverage.legacyBaseDates,['2028-01-03']);assert.deepEqual([...folder.files],before);assert.doesNotMatch(JSON.stringify(r),/\.csv|PRIVATE/);
});

test('KA_003 speichert die 18. Feldrevision positionssicher neben bestehenden 17-Feld-Daten',async()=>{
 const {cell,availability}=out('schema');
 const {backlogDeadline,backlogHeader}=out('export-contract');
 const filename=name('KA_003','2026-12-07'), legacy=await parse('KA_003','2026-12-07',sample('KA_003'));
 const valuesByName=sample('KA_003')[0];
 const fields=backlogHeader.map(field=>field===backlogDeadline?'Turnus':valuesByName[field]??'');
 const bytes=new TextEncoder().encode(backlogHeader.join(';')+'\r\n'+fields.join(';')).buffer;
 const parsed=await parseCSV(filename,bytes),folder=memory(),ledger=await new KaLedger(folder).open();
 await ledger.import(parsed,false);
 const reopened=await new KaLedger(folder).open(),part=await reopened.load(reopened.active()[0]);
 assert.deepEqual(part.rows[0].slice(0,17),legacy.partition.rows[0]);
 assert.equal(cell('KA_003',part.rows[0],backlogDeadline),'Turnus');
 assert.equal(availability(legacy.partition,legacy.partition.rows[0],backlogDeadline),'NOT_COLLECTED');
 assert.equal(availability(part,part.rows[0],backlogDeadline),'VALID');
});

test('EWD_001 erkennt beide Kontaktverträge ohne P6-Registrierung',()=>{
 const {contactAssignments}=out('schema');
 const parse=text=>[...contactAssignments(text)];
 const old='Anzahl;Fachbereich;ältester Vorgang;Prio;KONTAKTID';
 const next='ANZAHL;Fachbereich;THEMENBEREICH;ältester Vorgang;Prio;KONTAKTID';
 assert.equal(parse(old+'\n2;Test;;1;0007')[0].KONTAKTID,'0007');
 assert.equal(parse(next+'\n2;"Test;Team";;;1;0008')[0].THEMENBEREICH,null);
 assert.throws(()=>parse(next.replace('THEMENBEREICH','THEMA')+'\n2;Test;;;;0008'),/Kopfzeile/);
 assert.throws(()=>parse(old+'\n2;Test;;1;'),/KONTAKTID/);
 assert.equal(exportContracts.EWD_001,undefined);
});

test('K053 · Alle im Importkatalog angebotenen Revisionen und Dateinamen werden angenommen',async()=>{
 const {headerRevisions,filenamePatterns,sourceStrategy,filenameDiagnostic}=out('export-contract');
 for(const [kind,contract] of Object.entries(exportContracts)){
   const filename=kind==='REF_001'?'Prozess-Status_20261207_120000.csv':contract.exportName+'_2026-12-07.csv';
   for(const fields of headerRevisions(kind)){
     const parsed=await parseCSV(filename,new TextEncoder().encode(fields.join(';')+'\r\n').buffer);
     assert.equal(parsed.partition.kind,kind);
   }
   for(const pattern of filenamePatterns(kind)){
     for(const role of ['','BASE_']){
       const n=pattern.replace('[BASE_]',role).replace('JJJJ-MM-TT','2026-12-07').replace('JJJJMMTT_HHmmss','20261207_120000').replace('PARTnn_OFnn','PART01_OF02');
       assert.equal(identifyExport(n)?.id,kind,n);
     }
   }
   assert.equal(identifyExport(contract.exportName+'_2026-02-31.csv'),null);
   assert.match(filenameDiagnostic(contract.exportName+'_2026-02-31.csv'),new RegExp(kind));
 }
 assert.match(sourceStrategy('REF_001'),/^Systemreferenz/);
 assert.match(sourceStrategy('LW_003'),/^Historisches Vorgangsregister/);
 assert.match(sourceStrategy('KA_001'),/^Rechnungsregister/);
 assert.deepEqual(headerRevisions('LW_005').map(h=>h.length),[175]);
 const fields=[...headerRevisions('LW_003')[0]];fields[1]=fields[0];fields[2]='UNBEKANNT';
 await assert.rejects(parseCSV('LW_003_VERSORGERWECHSEL_2026-12-07.csv',new TextEncoder().encode(fields.join(';')).buffer),/Fehlend: .*Zusätzlich: UNBEKANNT.*Doppelt:/);
 assert.match(filenameDiagnostic('EWD_001_test.csv'),/nicht freigeschaltet/);
});

'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseCSV } = require('../dist/ka/test/schema.cjs');
const { cubeSession, queryCube, groupCube, availableCube, movementCube, checkedCube } = require('../dist/ka/test/cube.cjs');
const { csv, name, values } = require('../scripts/fixtures-ka.cjs');
const part = async (kind, day, rows) => (await parseCSV(name(kind, day), new TextEncoder().encode(csv(kind, rows)).buffer)).partition;
const make = async parts => { const session = cubeSession(); for (const p of await Promise.all(parts)) session.add([p]); return session.finish(); };

test('Gemeinsame Output-Population: AND/OR, zwei Gruppen, Distinct über Tage, echte Median/P90 und Centwerte', async () => {
  const rows = Array.from({length: 12}, (_, i) => values.invoice('PRIVATE-R'+i, 'PRIVATE-A'+i, 'PRIVATE-V'+(i%3), (i%2 ? '09' : '03')+'.01.2028', {
    BIS:'01.01.2028', RECHNUNGSSTATUS:'Gebucht', EXPORT_TYP:'BASE', LIEFERANT:'Gesellschaft '+(i%6), VERTRAGSART: i%2 ? 'Belief_G' : 'Belief_S', VERTRAGSVERSION:'Version '+(i%5),
    RECHNUNGSART:i%2 ? 'SR' : 'JVA', GESAMTRECHNUNG:'10,00', RESTBETRAG:i%2 ? '3,00' : '-4,00', 'Gutschrift/Forderung':i%2 ? 'Guthaben' : 'Forderung'
  }));
  const cube = await make([part('KA_001','2028-01-10', rows)]), source = cube.sources.KA_001;
  const all = queryCube(source); assert.equal(all.count,12); assert.equal(all.contracts,3); assert.equal(all.median,5); assert.equal(all.p90,8);
  assert.equal(all.volume,12000); assert.equal(all.receivable,2400); assert.equal(all.credit,1800);
  const q = { filters:{company:['Gesellschaft 0','Gesellschaft 2'],sector:['Strom']} };
  const filtered = queryCube(source,q); assert.equal(filtered.count,4); assert.equal(filtered.contracts,2); assert.equal(filtered.median,2); assert.equal(filtered.volume,4000);
  assert.deepEqual(availableCube(source,q,'invoice'),['Turnusrechnung']);
  assert.equal(availableCube(source,{},'company').length,6);
  const groups = groupCube(source,{},['company','version']); assert.equal(groups.reduce((n,g)=>n+g.values.count,0),12);
  assert.throws(()=>groupCube(source,{},['company','company']));
  const text=JSON.stringify(cube); assert.doesNotMatch(text,/PRIVATE-|RECHNUNGSID|VERTRAGSID|ABRAUFTRAGID/);
  assert.deepEqual(checkedCube(JSON.parse(text)),cube);
});
test('Snapshot-Paare unterscheiden Zugänge und Filterwechsel; mehrere Verträge nie addieren; Nullstand bleibt beobachtet',async()=>{
  const a=values.order('PRIVATE-A','PRIVATE-V',{Gesellschaft:'Nord',Sparte:'Strom'});
  const b=values.order('PRIVATE-B','PRIVATE-V',{Gesellschaft:'Süd',Sparte:'Gas'});
  const cube=await make([part('KA_003','2028-01-03',[a,b]),part('KA_003','2028-01-10',[{...a,Gesellschaft:'Süd'}, values.order('PRIVATE-C','PRIVATE-W',{Gesellschaft:'Nord',Sparte:'Strom'})]),part('KA_003','2028-01-17',[])]);
  const source=cube.sources.KA_003;
  assert.equal(queryCube(source,{from:'2028-01-03',to:'2028-01-03'}).contracts,1);
  const m=movementCube(source,{filters:{company:['Nord']}},'2028-01-03','2028-01-10');
  assert.equal(m.incoming,1); assert.equal(m.outgoing,1); assert.equal(m.filterOut,1); assert.equal(m.removedIds,0); assert.equal(m.newIds,1); assert.equal(m.net,0);
  const zero=queryCube(source,{from:'2028-01-17',to:'2028-01-17'}); assert.equal(zero.present,true); assert.equal(zero.count,0);
  assert.equal(queryCube(source,{from:'2028-01-18',to:'2028-01-18'}).present,false);
  assert.equal(movementCube(source,{},'2028-01-18','2028-01-17'),null);
});
test('Forecast behält Gewichte exakt einmal je Zeitraum, separates Planjahr, 4999, FIX/SA, unendlich und private Fehler',async()=>{
  const rows=[values.forecast(7,'zum Monatsende',{VERTRAGSENDE:'31.12.4999',VERTRAGSART:'Belief_S'}),values.forecast(3,'FIX zum 31.03.',{VERTRAGSENDE:'31.12.4999',VERTRAGSART:'Belief_G'}),values.forecast(4,'SA zum 31.03.',{VERTRAGSENDE:'31.12.4999',VERTRAGSART:'Belief_G'}),values.forecast(5,'unendlich')];
  const cube=await make([part('KA_005','2028-01-03',rows)]),source=cube.sources.KA_005;
  const q={origin:'2028-01-03',from:'2028-01-01',to:'2028-12-31'}, result=queryCube(source,q);
  assert.equal(result.count,91); assert.equal(result.weight,14); assert.equal(result.invalidRule,5);
  assert.equal(queryCube(source,{...q,from:'2028-01-01',to:'2028-03-31',filters:{sector:['Strom']}}).weight,7);
  assert.equal(result.annual,7);assert.equal(result.monthly,84);assert.ok(source.cells.every(c=>c.date<'2031-01-01'));
  const errorCube=await make([part('KA_003','2028-01-03',[values.order('PRIVATE-A','PRIVATE-V',{Fehlergrund:'PRIVATE person@example.org'})])]);
  assert.doesNotMatch(JSON.stringify(errorCube),/PRIVATE|example.org/);
});
test('Releasevalidator sperrt unbekannte Felder, IDs, falsche Kohorten und unsichere Labels',async()=>{
  const cube=await make([part('KA_003','2028-01-03',[values.order('PRIVATE-A','PRIVATE-V')])]);
  for(const change of [c=>c.sources.KA_003.cells[0].dims.customer='PRIVATE',c=>c.sources.KA_003.cells[0].sums.secret=1,c=>c.sources.KA_003.contracts[0].cells.push(999),c=>c.sources.KA_003.cells[0].dims.company='x@example.org']){
    const bad=structuredClone(cube);change(bad);assert.throws(()=>checkedCube(bad));
  }
});
test('Nicht freigegebene Fehler wechseln ohne Textfreigabe; Lifecycle benutzt historisch passende Buchungsindizien',async()=>{
 const {lifecycleCube}=require('../dist/ka/test/cube.cjs');
 const a=values.order('PRIVATE-A','PRIVATE-V',{Fehlergrund:'PRIVATE Grund eins'}),b={...a,Fehlergrund:'PRIVATE Grund zwei'};
 const cube=await make([part('KA_003','2028-01-03',[a]),part('KA_001','2028-01-10',[values.invoice('PRIVATE-R','PRIVATE-A','PRIVATE-V','08.01.2028',{RECHNUNGSSTATUS:'Gebucht',EXPORT_TYP:'BASE'})]),part('KA_003','2028-01-10',[b]),part('KA_003','2028-01-17',[])]);
 const source=cube.sources.KA_003;
 assert.equal(movementCube(source,{},'2028-01-03','2028-01-10').errorChanges,0);
 assert.equal(movementCube(source,{},'2028-01-03','2028-01-10').rawTextChanges,1);
 assert.deepEqual(lifecycleCube(source,{},'2028-01-03'),{ever:1,open:1,withEvidence:0,disappearedUnknown:0,openWithEvidence:0});
 assert.deepEqual(lifecycleCube(source,{},'2028-01-17'),{ever:1,open:0,withEvidence:1,disappearedUnknown:0,openWithEvidence:0});
 assert.doesNotMatch(JSON.stringify(cube),/PRIVATE|Grund eins|Grund zwei/);
});
test('Dynamische Freigaben erhalten mehr als vier Originalkategorien; gesperrte Werte bleiben privat',async()=>{
 const {approvedMap}=require('../dist/ka/test/mappings.cjs');
 const rules=Array.from({length:6},(_,i)=>approvedMap({kind:'KA_003',dimension:'error',raw:'PRIVATE-'+i,code:'approved',label:'Freigegebener Grund '+i}));
 const session=cubeSession(rules);
 session.add([await part('KA_003','2028-01-03',Array.from({length:7},(_,i)=>values.order('PRIVATE-A'+i,'PRIVATE-V'+i,{Fehlergrund:'PRIVATE-'+i, Gesellschaft:'Gesellschaft '+i, VertragVersion:'Version '+i,Sparte:'Dienstleistung',Rechnungsart:i%2?'JVA':'SR'})))]);
 const cube=session.finish(),source=cube.sources.KA_003;
 assert.equal(availableCube(source,{},'error').length,7);assert.equal(availableCube(source,{},'company').length,7);
 assert.equal(queryCube(source,{filters:{error:['Freigegebener Grund 4'],sector:['Dienstleistung']}}).count,1);
 assert.doesNotMatch(JSON.stringify(cube),/PRIVATE-/);
 assert.throws(()=>approvedMap({kind:'KA_003',dimension:'meter',raw:'a',code:'a'}));
 assert.throws(()=>approvedMap({kind:'KA_003',dimension:'error',raw:'PRIVATE',code:'approved',label:'kundin@example.org'}));
});

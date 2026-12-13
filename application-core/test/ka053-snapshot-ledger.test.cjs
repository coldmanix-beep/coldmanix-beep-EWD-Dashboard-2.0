'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const out=name=>require('../dist/ka/test/'+name+'.cjs');
const {csv,name,values}=require('../scripts/fixtures-ka.cjs'),{scratch}=require('./fs-scratch.cjs');
const memory=()=>{const files=new Map();return {files,names:async()=>[...files.keys()],read:async name=>{assert.ok(files.has(name),name);return files.get(name);},create:async(name,text)=>{assert.ok(!files.has(name));files.set(name,text);},completeEmpty:async(name,text)=>{assert.equal(files.get(name),'');files.set(name,text);}};};
test('KA003: Ledgerabschnitte, geprüfte Ergebnisblöcke und historische Bewegungen entsprechen Referenz',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-snapshot-ledger-'));
 try{
  const days=['2026-11-02','2026-11-09','2026-11-16'];
  const item=(id,contract,detail={})=>values.order('PRIVATE-ORDER-'+id,'PRIVATE-CONTRACT-'+contract,{Sparte:'Strom',...detail});
  const rows=[[item('A','1',{Fehlergrund:'Text A'}),item('B','2')],[item('A','1',{Fehlergrund:'Text B'}),item('C','2')],[item('A','1',{Fehlergrund:'Text B'}),item('B','2'),item('D','3')]];
  const data=memory(),ledger=await new (out('ledger').KaLedger)(data).open(),ref=out('cube').cubeSession();
  for(let i=0;i<days.length;i++){
   const parsed=await out('schema').parseCSV(name('KA_003',days[i]),new TextEncoder().encode(csv('KA_003',rows[i])).buffer);
   await ledger.import(parsed);ref.add([parsed.partition]);
  }
  const reference=ref.finish().sources.KA_003,folder=memory();
  const index=await out('ka-snapshot-cube-stream').stageSnapshotCube('KA_003',ledger.active(),ledger,scratch(dir),folder,[],undefined,2048);
  assert.equal(index.format,'ka-snapshot-segments-1');
  await out('cube-blocks').verifyCubeBlocks(folder,index);
  await assert.rejects(out('cube-blocks').hydrateCube(folder,index),/blockweise/);
  assert.ok(index.root.arrays.cells.length>1);
  for(const query of [{},{filters:{sector:['Strom']}},{filters:{sector:['Gas']}}]){
   for(const day of days){const q={...query,from:day,to:day};assert.deepEqual(await out('cube-blocks').queryCubeBlocks(folder,index,q),out('cube').queryCube(reference,q));}
   for(let i=0;i<days.length-1;i++)assert.deepEqual(await out('cube-blocks').querySnapshotMovement(folder,index,query,days[i],days[i+1]),out('cube').movementCube(reference,query,days[i],days[i+1]));
  }
  for(const dimension of ['company','error'])for(const filters of [{},{sector:['Strom']},{error:['Ohne Fehlergrund']}]){
    const query={from:days[1],to:days[1],filters};
    const pairs=rows=>Object.fromEntries(rows.map(row=>[row.label,[row.values.count,row.values.contracts]]));
    const actual=await out('cube-blocks').querySnapshotGroups(folder,index,query,dimension);
    assert.deepEqual(pairs(actual.map(row=>({...row,label:row.labels[0]}))),
      pairs(out('cube').groupCube(reference,query,[dimension]).map(row=>({...row,label:row.dims[dimension]}))));
  }
  const balances=await out('cube-blocks').snapshotBalances(folder,index);
  const legacy=out('snapshots').snapshotSeries('KA_003');
  for(let i=0;i<days.length;i++)legacy.add((await out('schema').parseCSV(name('KA_003',days[i]),new TextEncoder().encode(csv('KA_003',rows[i])).buffer)).partition);
  const fields=['stock','interval','incoming','outgoing','retained','shifts','reentry','newOnly'];
  const expectedBalances=legacy.finish().series.map(({date,values})=>({date,values:Object.fromEntries(fields.map(field=>[field,values[field]]))}));
  assert.deepEqual(balances,{daily:expectedBalances,weekly:expectedBalances});
  const incomplete=structuredClone(index);
  const removed=incomplete.root.arrays.entities.pop();assert.ok(removed);
  incomplete.totalBytes-=removed.bytes;
  await assert.rejects(out('cube-blocks').verifyCubeBlocks(folder,incomplete),/Entitätsmuster widersprechen/);
  for(const text of folder.files.values())assert.doesNotMatch(text,/PRIVATE-(?:ORDER|CONTRACT)/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('KA003: private Ledgerzeilen bewahren Planqualität, Rechnungsarten und Altersprüfung trotz gleicher Cube-Labels',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-snapshot-fields-'));
 try{
  const day='2026-11-16', item=(id,detail)=>values.order('PRIVATE-ORDER-'+id,'PRIVATE-CONTRACT-'+id,{Sparte:'Strom',...detail});
  const rows=[item('A',{Abrechnungsmonat:'',Rechnungsart:'JVA','Überfällig Am':'19.10.2026','Überfälligkeit IN Tagen':'28'}),
    item('B',{Abrechnungsmonat:'ungültig',Rechnungsart:'Turnusrechnung','Überfällig Am':'18.10.2026','Überfälligkeit IN Tagen':'29'}),
    values.order('PRIVATE-ORDER-C','',{Abrechnungsmonat:'2026-10',Rechnungsart:'SR','Überfällig Am':'01.11.2026','Überfälligkeit IN Tagen':'2'})];
  const parsed=await out('schema').parseCSV(name('KA_003',day),new TextEncoder().encode(csv('KA_003',rows)).buffer);
  const data=memory(),ledger=await new (out('ledger').KaLedger)(data).open();await ledger.import(parsed);
  const reference=out('snapshots').snapshotSeries('KA_003');reference.add(parsed.partition);const expected=reference.finish().series[0].values;
  const actual={};await out('ka-snapshot-cube-stream').stageSnapshotCube('KA_003',ledger.active(),ledger,scratch(dir),memory(),[],undefined,2048,undefined,(date,values)=>{
    assert.equal(date,day);for(const [field,count] of Object.entries(values))actual[field]=(actual[field]??0)+count;
  });
  for(const field of ['planMissing','planInvalid','planUnknown','plan_202610','rawType1','rawType2','rawType3','missingContract','ageQuality'])assert.equal(actual[field]??0,expected[field]??0,field);
  for(const field of ['stock','error0after','error1after','overdueCases',...Array.from({length:6},(_,i)=>'age'+i),...Array.from({length:6},(_,i)=>'overdue'+i),...Array.from({length:3},(_,i)=>'lock'+i),...Array.from({length:12},(_,i)=>'ageError'+i),...Array.from({length:36},(_,i)=>'riskNow'+i)])
   assert.equal(actual[field]??0,expected[field]??0,field);
  assert.equal(actual.planMissing,1);assert.equal(actual.planInvalid,1);assert.equal(actual.rawType1,1);assert.equal(actual.rawType3,1);assert.equal(actual.missingContract,1);assert.equal(actual.ageQuality,1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('KA006: fehlende Aufträge und Verträge bleiben als additive Merkmale im Ledgerstrom erhalten',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-snapshot-booking-'));
 try{
  const day='2026-11-16';
  const rows=[values.invoice('PRIVATE-R1','','','02.11.2026',{RECHNUNGSSTATUS:'geprüft hat Fehler',FEHLERGRUND:'Synthetischer Fehler'}),
    values.invoice('PRIVATE-R2','PRIVATE-A2','PRIVATE-V2','03.11.2026',{RECHNUNGSSTATUS:'Entwurf',FEHLERGRUND:''})];
  const parsed=await out('schema').parseCSV(name('KA_006',day),new TextEncoder().encode(csv('KA_006',rows)).buffer);
  const ledger=await new (out('ledger').KaLedger)(memory()).open();await ledger.import(parsed);
  const reference=out('snapshots').snapshotSeries('KA_006');reference.add(parsed.partition);const expected=reference.finish().series[0].values;
  const actual={};await out('ka-snapshot-cube-stream').stageSnapshotCube('KA_006',ledger.active(),ledger,scratch(dir),memory(),[],undefined,2048,undefined,(_day,values)=>{
    for(const [field,count] of Object.entries(values))actual[field]=(actual[field]??0)+count;
  });
  assert.equal(actual.missingContract,expected.missingContract);assert.equal(actual.missingOrder,expected.missingOrder);
  for(const field of ['stock','error0after','error1after','statusError',...Array.from({length:9},(_,i)=>'status'+i),...Array.from({length:6},(_,i)=>'bookingAge'+i)])
   assert.equal(actual[field]??0,expected[field]??0,field);
  assert.equal(actual.missingContract,1);assert.equal(actual.missingOrder,1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('KA003/KA006: private partitionierte Auftragsbeziehungen entsprechen beiden Referenzberechnungen',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-order-relations-'));
 try{
  const day='2026-11-16';
  const orders=[values.order('PRIVATE-A','PRIVATE-C'),values.order('PRIVATE-C','PRIVATE-C'),values.order('PRIVATE-D','')];
  const bookings=[values.invoice('PRIVATE-R1','PRIVATE-A','PRIVATE-C','02.11.2026'),
   values.invoice('PRIVATE-R2','PRIVATE-A','PRIVATE-WRONG','02.11.2026'),values.invoice('PRIVATE-R3','PRIVATE-B','','02.11.2026'),
   values.invoice('PRIVATE-R4','','PRIVATE-C','02.11.2026'),values.invoice('PRIVATE-R5','PRIVATE-D','PRIVATE-C','02.11.2026'),
   values.invoice('PRIVATE-R6',' PRIVATE-A ','PRIVATE-C','02.11.2026')];
  const ledger=await new (out('ledger').KaLedger)(memory()).open(),parts=[];
  for(const [kind,rows] of [['KA_003',orders],['KA_006',bookings]]){
   const parsed=await out('schema').parseCSV(name(kind,day),new TextEncoder().encode(csv(kind,rows)).buffer);
   await ledger.import(parsed);parts.push(parsed.partition);
  }
  const [actual]=await out('order-relations-stream').orderRelations(ledger.active(),ledger,scratch(dir));
  assert.equal(actual.date,day);
  assert.deepEqual(actual.links,out('relations').orderRelation(...parts));
  const {onlyOrders,onlyBookings,qualified,conflicts,missingContract,multiple,...joins}=actual.joins;
  assert.deepEqual(joins,out('snapshots').distinctOrders(...parts));
  assert.deepEqual(actual.links,{orders:3,bookingOrders:4,intersection:2,union:5,withoutOrder:1,onlyOrders:1,onlyBookings:2,qualified:1,conflicts:1,missingContract:1,multiple:1});
  assert.doesNotMatch(JSON.stringify(actual),/PRIVATE-/);
  assert.deepEqual(await fs.readdir(dir),[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('KA006 distinguishes booked, conflicting, contextless and out-of-window removals',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-booking-relations-'));
 try{
  const ledger=await new (out('ledger').KaLedger)(memory()).open();
  const day1='2026-11-02',day2='2026-11-09',day3='2026-11-16';
  const booking=(n,contract='PRIVATE-V'+n)=>values.invoice('PRIVATE-R'+n,'PRIVATE-A'+n,contract,'02.11.2026',{RECHNUNGSSTATUS:'Gebucht'});
  const earlier=[booking(1),booking(2),booking(3,''),booking(4),booking(5),booking(6)];
  for(const [kind,day,rows] of [
   ['KA_001',day1,[booking(4)]],
   ['KA_006',day1,earlier],
   ['KA_001',day2,[booking(1),booking(2,'PRIVATE-CHANGED'),booking(3)]],
   ['KA_006',day2,[booking(6)]],
   ['KA_001',day3,[booking(2)]],
  ]){
   const parsed=await out('schema').parseCSV(name(kind,day),new TextEncoder().encode(csv(kind,rows)).buffer);
   await ledger.import(parsed);
  }
  const actual=await out('booking-relations-stream').bookingRelations(ledger.active(),ledger,scratch(dir));
  const expected=[{date:day2,values:{removed:5,confirmed:1,other:4,contradictions:1,missingContext:1,outsideWindow:1}}];
  assert.deepEqual(actual,{daily:expected,weekly:expected});
  assert.doesNotMatch(JSON.stringify(actual),/PRIVATE-/);
  assert.deepEqual(await fs.readdir(dir),[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('KA003: private Auftragsnachweise deduplizieren Mehrfachrechnungen und erhalten historische Zuordnungen',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-order-evidence-'));
 try{
  const ledger=await new (out('ledger').KaLedger)(memory()).open();
  const day1='2026-11-02',day2='2026-11-09',day3='2026-11-16';
  const order=(n,reason='')=>values.order('PRIVATE-A'+n,'PRIVATE-V'+n,{Fehlergrund:reason});
  const invoice=(n,a,v,date)=>values.invoice('PRIVATE-R'+n,'PRIVATE-A'+a,'PRIVATE-V'+v,date,{RECHNUNGSSTATUS:'Gebucht'});
  for(const [kind,day,rows] of [
   ['KA_003',day1,[order(1,'Synthetische Prüfung'),order(2),order(3)]],
   ['KA_001',day2,[invoice(1,1,1,'09.11.2026'),invoice(2,1,1,'09.11.2026')]],
   ['KA_003',day2,[order(2),order(3)]],
   ['KA_001',day3,[invoice(1,2,1,'16.11.2026'),invoice(3,2,2,'16.11.2026')]],
   ['KA_003',day3,[order(3)]],
  ]){
   const parsed=await out('schema').parseCSV(name(kind,day),new TextEncoder().encode(csv(kind,rows)).buffer);
   await ledger.import(parsed);
  }
  const actual=await out('order-booking-evidence-stream').orderBookingEvidence(ledger.active(),ledger,scratch(dir));
  const expected=[
   {date:day2,values:{bookedEvidence:1,bookedGroup0:0,bookedGroup1:1}},
   {date:day3,values:{bookedEvidence:1,bookedGroup0:1,bookedGroup1:0}},
  ];
  assert.deepEqual(actual,{daily:expected,weekly:expected});
  assert.doesNotMatch(JSON.stringify(actual),/PRIVATE-/);
  assert.deepEqual(await fs.readdir(dir),[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('KA003 und KA006: Fehler-, Risiko- und Statusbewegungen entsprechen den fachlichen Referenzreihen',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-private-transitions-'));
 try{
  const dates=['2026-11-02','2026-11-04','2026-11-09','2026-11-16'];
  const order=(id,reason,lock,due='01.10.2026')=>values.order('PRIVATE-A'+id,'PRIVATE-V'+id,{
    Fehlergrund:reason,Abrechnungssperre:lock,'Überfällig Am':due,
  });
  const invoice=(id,status,reason)=>values.invoice('PRIVATE-R'+id,'PRIVATE-A'+id,'PRIVATE-V'+id,'01.11.2026',{
    RECHNUNGSSTATUS:status,FEHLERGRUND:reason,
  });
  const cases=[
   ['KA_003',[[order(1,'','Nein'),order(2,'Text A','Ja')],[order(1,'Text B','Nein')],
    [order(1,'Text C','Nein'),order(3,'','Unbekannt')],[order(1,'','Nein'),order(2,'Text A','Ja')]]],
   ['KA_006',[[invoice(1,'Entwurf',''),invoice(2,'Buchungsdaten vorbereitet','Text A')],
    [invoice(1,'für Buchung','Text B')],[invoice(1,'geprüft_OK','Text C'),invoice(3,'Lokal unbekannt','')],
    [invoice(1,'Buchungsdaten vorbereitet',''),invoice(2,'Buchungsdaten fehlerhaft','Text A')]]],
  ];
  for(const [kind,snapshots] of cases){
   const ledger=await new (out('ledger').KaLedger)(memory()).open(),daily=out('snapshots').snapshotSeries(kind);
   const weekly=out('snapshots').snapshotSeries(kind,{},[],true);
   for(const [i,rows] of snapshots.entries()){
    const parsed=await out('schema').parseCSV(name(kind,dates[i]),new TextEncoder().encode(csv(kind,rows)).buffer);
    await ledger.import(parsed);daily.add(parsed.partition);weekly.add(parsed.partition);
   }
   const folder=memory(),movements=out('snapshot-transitions').snapshotTransitions(kind,dates);
   await out('ka-snapshot-cube-stream').stageSnapshotCube(kind,ledger.active(),ledger,scratch(dir),folder,[],undefined,2048,undefined,undefined,movements.add);
   const actual=movements.finish();
   for(const [key,expected] of [['daily',daily.finish().series],['weekly',weekly.finish().series]]){
    assert.deepEqual(actual[key].map(point=>point.date),expected.map(point=>point.date));
    for(const [i,point] of actual[key].entries())for(const [field,value] of Object.entries(point.values))
      assert.equal(value,expected[i].values[field],kind+' '+point.date+' '+field);
   }
   for(const text of folder.files.values())assert.doesNotMatch(text,/PRIVATE-|movementClass/);
  }
  assert.deepEqual(await fs.readdir(dir),[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

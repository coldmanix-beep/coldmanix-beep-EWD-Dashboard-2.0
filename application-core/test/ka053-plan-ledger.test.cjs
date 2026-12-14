'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const out=name=>require('../dist/ka/test/'+name+'.cjs'),{csv,name,values}=require('../scripts/fixtures-ka.cjs'),{scratch}=require('./fs-scratch.cjs');
const memory=()=>{const files=new Map();return {files,names:async()=>[...files.keys()],read:async name=>{assert.ok(files.has(name),name);return files.get(name);},create:async(name,text)=>{assert.ok(!files.has(name));files.set(name,text);},completeEmpty:async(name,text)=>{assert.equal(files.get(name),'');files.set(name,text);}};};
test('KA005: segmentierte gewichtete Planstände entsprechen Cube-Referenz und behalten private Schlüssel zurück',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-plan-ledger-'));
 try{
  const days=['2026-11-02','2026-11-16'];
  const rows=[
   [values.forecast(7,'zum Monatsende',{VERTRAGSART:'Strom'}),values.forecast(3,'zum Monatsende',{VERTRAGSART:'Gas'}),values.forecast(9,'unendlich')],
   [values.forecast(11,'zum Monatsende',{VERTRAGSART:'Strom'}),values.forecast(4,'30.11.2026',{VERTRAGSART:'Gas'}),values.forecast(5,'Sondertermin')],
  ];
  const ledger=await new (out('ledger').KaLedger)(memory()).open(),ref=out('cube').cubeSession();
  for(let i=0;i<days.length;i++){
   const parsed=await out('schema').parseCSV(name('KA_005',days[i]),new TextEncoder().encode(csv('KA_005',rows[i])).buffer);
   await ledger.import(parsed);ref.add([parsed.partition]);
  }
  const target=memory(),index=await out('ka005-cube-stream').stagePlanCube(ledger.active(),ledger,scratch(dir),target,[],undefined,2048);
  await out('cube-blocks').verifyCubeBlocks(target,index);
  const reference=ref.finish().sources.KA_005;
  for(const origin of days)for(const query of [{origin},{origin,from:'2026-11-01',to:'2026-11-30'},{origin,filters:{sector:['Strom']}},{origin,filters:{sector:['Gas']}}])
   assert.deepEqual(await out('cube-blocks').queryCubeBlocks(target,index,query),out('cube').queryCube(reference,query));
  for(const origin of days)for(const dimension of ['sector','version','meter']){
   const query={origin,from:'2026-11-01',to:'2027-10-31'};
   const exact=out('cube').groupCube(reference,query,[dimension]);
   const actual=await out('cube-blocks').querySourceGroups(target,index,query,dimension);
   const amounts=rows=>Object.fromEntries(rows.map(row=>[row.label,[row.values.count,row.values.weight]]));
   assert.deepEqual(amounts(actual.map(row=>({...row,label:row.labels[0]}))),
    amounts(exact.map(row=>({...row,label:row.dims[dimension]}))));
  }
  for(const part of ledger.active())for await(const {partition} of ledger.parts(part))for(const row of partition.rows){
   const privateKey=out('schema').rowKey('KA_005',row);
   for(const text of target.files.values())assert.ok(!text.includes(privateKey),'Privater Planzeilenschlüssel darf nicht veröffentlicht werden.');
  }
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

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
  const incomplete=structuredClone(index);
  const removed=incomplete.root.arrays.entities.pop();assert.ok(removed);
  incomplete.totalBytes-=removed.bytes;
  await assert.rejects(out('cube-blocks').verifyCubeBlocks(folder,incomplete),/Entitätsmuster widersprechen/);
  for(const text of folder.files.values())assert.doesNotMatch(text,/PRIVATE-(?:ORDER|CONTRACT)/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

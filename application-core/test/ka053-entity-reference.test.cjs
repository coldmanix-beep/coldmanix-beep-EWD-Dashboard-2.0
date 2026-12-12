const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{createHash}=require('node:crypto');
const {createSnapshotEntityPatterns,checkedEntityCohort,movementFromEntities,lifecycleFromEntities}=require('../dist/ka/test/snapshot-entity-stream.cjs');
const {createDiskSort}=require('./ka053-entity-disk-sort.cjs');
const days=['2026-11-02','2026-11-09','2026-11-16'];
const matches=(c,q)=>(!q.from||c.date>=q.from)&&(!q.to||c.date<=q.to)&&(!q.origin||q.origin===c.origin)&&Object.entries(q.filters||{}).every(([d,v])=>!v.length||(d==='error'?c.errors:[c.dims[d]]).some(x=>v.includes(x)));
const cells=[];for(const date of days)for(const sector of ['Strom','Gas'])for(const error of ['A','B'])cells.push({date,origin:'',dims:{sector,error,status:'Sonstige / Unbekannt'},errors:[error]});
const idx=(day,sector,error)=>day*4+(sector==='Gas'?2:0)+(error==='B'?1:0);
const record=(id,day,sector='Strom',error='A',text='PRIVATE Text '+id,status='raw-status-A')=>({id,day,ordinal:idx(day,sector,error),error:JSON.stringify([error]),text,status});
const metrics=()=>({sorts:0,runs:0,read:0,written:0,maxPending:0});
async function temp(fn){const root=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-snapshot-'));try{return await fn(root);}finally{await fs.rm(root,{recursive:true,force:true});}}
async function collect(iter){const a=[];for await(const x of iter)a.push(x);return a;}
async function* iterable(a){yield* a;}
function reference(rows,query,before,after){
 const entities=new Map();for(const r of rows){const a=entities.get(r.id)||[];a.push(r);entities.set(r.id,a);}
 let result={before:0,after:0,incoming:0,outgoing:0,retained:0,newIds:0,removedIds:0,filterIn:0,filterOut:0,net:0,reentry:0,newOnly:0,errorChanges:0,statusChanges:0,rawTextChanges:0};
 for(const a of entities.values()){
  const old=a.find(r=>days[r.day]===before),now=a.find(r=>days[r.day]===after),l=!!old&&matches(cells[old.ordinal],{...query,from:before,to:before}),r=!!now&&matches(cells[now.ordinal],{...query,from:after,to:after});
  if(l)result.before++;if(r)result.after++;
  if(r&&!l){result.incoming++;if(!old){result.newIds++;if(a.some(o=>days[o.day]<before))result.reentry++;else result.newOnly++;}else result.filterIn++;}
  if(l&&!r){result.outgoing++;if(!now)result.removedIds++;else result.filterOut++;}
  if(l&&r)result.retained++;
  if(old&&now&&(l||r)){if(old.error!==now.error)result.errorChanges++;if(old.text!==now.text)result.rawTextChanges++;if(old.status!==now.status)result.statusChanges++;}
 }result.net=result.incoming-result.outgoing;return result;
}
async function writeBlocks(root,groups,limit=512){let seq=0,items=[],refs=[];async function flush(){if(!items.length)return;const body=JSON.stringify({format:'ka-cube-block-1',items}),bytes=Buffer.byteLength(body);assert.ok(bytes<=limit);const file=path.join(root,`block-${seq++}.json`),hash=createHash('sha256').update(body).digest('hex');await fs.writeFile(file,body,{flag:'wx'});refs.push({file,bytes,hash,count:items.length});items=[];}
 for await(const g of groups){checkedEntityCohort(g,cells.length,days.length);if(Buffer.byteLength(JSON.stringify({format:'ka-cube-block-1',items:[...items,g]}))>limit)await flush();items.push(g);}await flush();return refs;}
async function* readBlocks(refs){for(const b of refs){const s=await fs.readFile(b.file);assert.equal(s.length,b.bytes);assert.equal(createHash('sha256').update(s).digest('hex'),b.hash);const v=JSON.parse(s);assert.equal(v.format,'ka-cube-block-1');assert.equal(v.items.length,b.count);for(const g of v.items)yield checkedEntityCohort(g,cells.length,days.length);}}

test('KA003: exact equality, reentry, true removal, filter moves and dependent evidence',async()=>temp(async root=>{
 const m=metrics(),builder=await createSnapshotEntityPatterns(()=>createDiskSort(root,m,512),days.length);
 const rows=[record('PRIVATE-A',1),record('PRIVATE-A',2,'Strom','A','other text'),record('PRIVATE-B',0),record('PRIVATE-B',2),record('PRIVATE-C',2),record('PRIVATE-D',1),record('PRIVATE-E',1,'Gas'),record('PRIVATE-E',2),record('PRIVATE-F',1),record('PRIVATE-F',2,'Gas'),record('PRIVATE-G',1),record('PRIVATE-G',2,'Strom','B'),record('PRIVATE-H',1),record('PRIVATE-H',2,'Strom','A','PRIVATE Text PRIVATE-H','raw-status-B'),record('PRIVATE-I',1),record('PRIVATE-I',2,'Strom','A','other private text')];
 // A and I have identical movement patterns. Evidence must not combine them.
 for(const row of rows.slice().reverse())await builder.add(row);
 await builder.addEvidence('PRIVATE-D',2);await builder.addEvidence('PRIVATE-A',2);await builder.addEvidence('PRIVATE-I',2);
 const refs=await writeBlocks(root,builder.patterns(true));assert.ok(refs.length>1);const groups=await collect(readBlocks(refs));assert.ok(groups.some(x=>x.count===2));
 assert.doesNotMatch(JSON.stringify(groups),/PRIVATE-|raw-status|other text/);
 for(const query of [{},{filters:{sector:['Strom']}},{filters:{sector:['Strom'],error:['A']}},{filters:{sector:['Gas']}}]){
  const expected=reference(rows,query,days[1],days[2]);assert.deepEqual(await movementFromEntities(readBlocks(refs),days,query,days[1],days[2],async i=>cells[i],matches,expected),expected);
 }
 const all=await movementFromEntities(readBlocks(refs),days,{},days[1],days[2],async i=>cells[i],matches,reference(rows,{},days[1],days[2]));
 assert.deepEqual(all,{before:7,after:8,incoming:2,outgoing:1,retained:6,newIds:2,removedIds:1,filterIn:0,filterOut:0,net:1,reentry:1,newOnly:1,errorChanges:1,statusChanges:1,rawTextChanges:2});
 assert.deepEqual(await lifecycleFromEntities(readBlocks(refs),days,{},days[2],async i=>cells[i],matches,true),{ever:9,open:8,withEvidence:3,disappearedUnknown:0,openWithEvidence:2});
 assert.deepEqual(await lifecycleFromEntities(readBlocks(refs),days,{},days[2],async i=>cells[i],matches,false),{ever:9,open:8,withEvidence:null,disappearedUnknown:null,openWithEvidence:null});
 assert.equal(await movementFromEntities(readBlocks(refs),days,{},days[2],days[1],async i=>cells[i],matches,{before:0,after:0}),null);
 await assert.rejects(movementFromEntities(readBlocks(refs),days,{},days[1],days[2],async i=>cells[i],matches,{before:1,after:0}),/Bestandsbilanz/);
 await fs.appendFile(refs[0].file,' ');await assert.rejects(collect(readBlocks(refs)));
 assert.equal((await fs.readdir(root)).filter(n=>n.startsWith('sort-')).length,0);
}));

test('KA006: multiple private statuses with same public label remain distinguishable; no fabricated evidence',async()=>temp(async root=>{
 const b=await createSnapshotEntityPatterns(()=>createDiskSort(root,metrics(),512),3);const rows=[record('private-invoice-1',1),record('private-invoice-1',2,'Strom','A','PRIVATE Text private-invoice-1','raw-status-B'),record('private-invoice-2',1),record('private-invoice-2',2)];
 for(const r of rows)await b.add(r);const groups=await collect(b.patterns());assert.ok(groups.every(g=>!Object.hasOwn(g,'evidence')));const expected=reference(rows,{},days[1],days[2]);assert.equal(expected.statusChanges,1);
 assert.deepEqual(await movementFromEntities(iterable(groups),days,{},days[1],days[2],async i=>cells[i],matches,expected),expected);
 await assert.rejects(lifecycleFromEntities(iterable(groups),days,{},days[2],async i=>cells[i],matches,true),/nicht vollstaendig/);
}));

test('Malformed patterns, duplicate observations, abort and legacy compatibility',async()=>temp(async root=>{
 const legacy={cells:[0,4],count:1};assert.equal(checkedEntityCohort(legacy,12,3),legacy);
 for(const bad of [{...legacy,id:'private'},{...legacy,count:0},{...legacy,cells:[0,0]},{...legacy,cells:[0,12]},{...legacy,errors:[0]},{...legacy,texts:[0,2]},{...legacy,evidence:[1,1]},{...legacy,evidence:[3]}])assert.throws(()=>checkedEntityCohort(bad,12,3));
 const make=()=>createDiskSort(root,metrics(),512);
 for(const second of [record('x',1),record('x',1,'Gas'),record('x',1,'Strom','A','different')]){
  const b=await createSnapshotEntityPatterns(make,3);await b.add(record('x',1));await b.add(second);await assert.rejects(collect(b.patterns()));
 }
 const controller=new AbortController(),b=await createSnapshotEntityPatterns(make,3,controller.signal);await b.add(record('x',1));controller.abort();await assert.rejects(collect(b.patterns()),/aborted/i);await b.close();
 assert.deepEqual(await fs.readdir(root),[]);
}));

test('5000 observations: bounded per-entity pattern without retaining raw text histories',async()=>temp(async root=>{
 const m=metrics(),b=await createSnapshotEntityPatterns(()=>createDiskSort(root,m),5000);
 for(let day=4999;day>=0;day--)await b.add({id:'private-max',ordinal:day,day,error:'class-'+day%7,text:'private synthetic text '+day%103,status:'status-'+day%5});
 const a=await collect(b.patterns());assert.equal(a.length,1);const g=checkedEntityCohort(a[0],5000,5000);assert.equal(g.cells.length,5000);assert.equal(g.texts[104],1);assert.equal(g.statuses[100],0);assert.equal(g.errors[8],1);assert.ok(Buffer.byteLength(JSON.stringify(g))<256*1024);console.log(JSON.stringify({test:'5000-days',patternBytes:Buffer.byteLength(JSON.stringify(g)),...m}));
}));

test('Disk sort scale: external runs and exact weighted movement',async()=>temp(async root=>{
 const m=metrics(),b=await createSnapshotEntityPatterns(()=>createDiskSort(root,m),3),start=performance.now(),N=Number(process.env.EWD_ENTITY_TEST_COUNT||4000);assert.ok(Number.isInteger(N)&&N>=4000&&N%20===0);
 for(let day=0;day<3;day++)for(let i=N-1;i>=0;i--)await b.add(record('private-scale-'+i,day,day===2&&i%2===0?'Gas':'Strom',i%3===0?'B':'A','private error text '+i+(day===2&&i%4===0?' changed':''),day===2&&i%5===0?'status-B':'status-A'));
 const refs=await writeBlocks(root,b.patterns());const q={filters:{sector:['Strom']}};
 const result=await movementFromEntities(readBlocks(refs),days,q,days[1],days[2],async i=>cells[i],matches,{before:N,after:N/2});
 assert.deepEqual(result,{before:N,after:N/2,incoming:0,outgoing:N/2,retained:N/2,newIds:0,removedIds:0,filterIn:0,filterOut:N/2,net:-N/2,reentry:0,newOnly:0,errorChanges:0,statusChanges:N/5,rawTextChanges:N/4});
 assert.ok(m.runs>3);assert.ok(m.maxPending<=1024*1024);assert.equal((await fs.readdir(root)).filter(n=>n.startsWith('sort-')).length,0);
 console.log(JSON.stringify({test:'scale',entities:N,observations:N*3,blocks:refs.length,largestBlock:Math.max(...refs.map(r=>r.bytes)),elapsedMs:Math.round(performance.now()-start),peakRssKiB:process.resourceUsage().maxRSS,...m,result}));
}));

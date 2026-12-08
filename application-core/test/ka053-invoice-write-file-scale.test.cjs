'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {scratch}=require('./fs-scratch.cjs');
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');
const out=n=>require('../dist/ka/test/'+n+'.cjs');

// A real stageInvoiceCube input, not fabricated result blocks. The Cartesian
// product spans 28 invoice days, 31 suppliers, 81 versions and two of each
// sector and invoice kind; every generated invoice has a distinct cell.
test('KA001 Dateiziel mit heterogenen Zellen und exakten Filtern',{timeout:1800000},async()=>{
 const size=250001, day='2026-12-07', dir=await fs.mkdtemp(join(tmpdir(),'ewd-ka001-write-scale-'));
 const target=join(dir,'target'); await fs.mkdir(target); const metrics={maxBlock:0,reads:0};
 let peakRss=process.memoryUsage().rss;
 const started=performance.now(), sampler=setInterval(()=>{peakRss=Math.max(peakRss,process.memoryUsage().rss);},1000);
 const folder={names:async()=>fs.readdir(target),read:async(n)=>{metrics.reads++;return fs.readFile(join(target,n),'utf8');},create:async(n,t)=>{metrics.maxBlock=Math.max(metrics.maxBlock,Buffer.byteLength(t));await fs.writeFile(join(target,n),t,{flag:'wx'});}};
 const make=(i)=>{let n=i;const date=n%28+1;n=Math.floor(n/28);const supplier=n%31;n=Math.floor(n/31);const version=n%81;n=Math.floor(n/81);const sector=n%2;n=Math.floor(n/2);const kind=n%2;
  return values.invoice('SYN-R-'+i,'SYN-A-'+i,'SYN-V-'+(i%2),'0'.repeat(date<10?1:0)+date+'.11.2026',{
   EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',LIEFERANT:'SYN Gesellschaft '+supplier,VERTRAGSVERSION:'SYN Version '+version,
   VERTRAGSART:sector?'Belief_G':'Belief_S',RECHNUNGSART:kind?'SR':'JVA',GESAMTRECHNUNG:'1,00',RESTBETRAG:'0,00'});};
 try {
  const parse=out('schema').parseCSV;
  const first=await parse(name('KA_001',day),new TextEncoder().encode(csv('KA_001',[make(0)])).buffer);
  const entries=[{kind:'KA_001',execution:day,source:first.partition.source}];
  const ledger={async *parts(){for(let start=0;start<size;start+=1000){const rows=Array.from({length:Math.min(1000,size-start)},(_,i)=>make(start+i));const parsed=await parse(name('KA_001',day),new TextEncoder().encode(csv('KA_001',rows)).buffer);yield {partition:parsed.partition};}}};
  const index=await out('ka001-cube-stream').stageInvoiceCube(entries,ledger,scratch(dir),folder,[],undefined,65536);
  const query=out('cube-blocks').queryCubeBlocks;
  const result=await query(folder,index);
  assert.deepEqual([result.count,result.contracts,result.volume],[size,2,size*100]);
  assert.ok(index.root.arrays.cells.reduce((n,b)=>n+b.count,0)>250000);
  assert.ok(index.root.arrays.contracts.length>1);
  for(const [filters,expected] of [
   [{sector:['Strom']},140616], [{sector:['Gas']},109385],
   [{sector:['Strom'],invoice:['Turnusrechnung']},70308],
   [{sector:['Gas'],invoice:['Schlussrechnung']},39077],
  ]) {const value=await query(folder,index,{filters});assert.deepEqual([value.count,value.contracts],[expected,2]);}
  const groups=await out('cube-blocks').queryInvoiceGroups(folder,index,{},['sector']);
  assert.deepEqual(groups.map(group=>[group.labels[0],group.values.count,group.values.contracts]).sort(),[['Gas',109385,2],['Strom',140616,2]]);
  const historical=await query(folder,index,{origin:day,filters:{sector:['Gas'],invoice:['Schlussrechnung']}},'history');
  assert.deepEqual([historical.count,historical.contracts,historical.volume],[39077,2,3907700]);
 } finally {clearInterval(sampler);peakRss=Math.max(peakRss,process.memoryUsage().rss);console.log(JSON.stringify({size,ms:performance.now()-started,peakRss,maxBlock:metrics.maxBlock,reads:metrics.reads}));await fs.rm(dir,{recursive:true,force:true});}
});

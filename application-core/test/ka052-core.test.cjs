'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),{join}=require('node:path'),{tmpdir}=require('node:os');
const out=n=>require('../dist/ka/test/'+n+'.cjs'),{parseCSV}=out('schema'),{parseFile}=out('csv-stream'),{KaLedger}=out('ledger'),{scratch}=require('./fs-scratch.cjs'),{csv,name,values}=require('../scripts/fixtures-ka.cjs');
const memory=()=>{const files=new Map();return{files,names:async()=>[...files.keys()],read:async n=>{assert.ok(files.has(n),n);return files.get(n);},create:async(n,t)=>{assert.ok(!files.has(n),n);files.set(n,t);},completeEmpty:async(n,t)=>{assert.equal(files.get(n),'');files.set(n,t);}};};
async function cubeSource(n=6,shared=false){const rows=Array.from({length:n},(_,i)=>values.invoice('SYN-KA-'+i,'SYN-A-'+i,'SYN-V-'+(shared?i%2:i),'03.01.2028',{EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',LIEFERANT:'Synthetische Energiegesellschaft Nord '+(i%3),VERTRAGSVERSION:'Synthetische Vertragsversion '+(i%2),VERTRAGSART:i%2?'Belief_G':'Belief_S'}));const p=await parseCSV(name('KA_001','2028-01-10'),new TextEncoder().encode(csv('KA_001',rows)).buffer),s=out('cube').cubeSession();s.add([p.partition]);return {source:s.finish().sources.KA_001,parsed:p};}

test('KA052: paginierte KA-Cubes erhalten alle Zell-/Vertrags-/Historienbezüge exakt und prüfen jede Datei',async()=>{const {source,parsed}=await cubeSource(),{stageCubeSource,copyCubeBlocks,hydrateCube,cubeBlockName,cubeBlocks}=out('cube-blocks'),a=memory(),b=memory(),index=await stageCubeSource('KA_001',source,a);assert.deepEqual(await hydrateCube(a,index),source);const copied=await copyCubeBlocks(a,b,index);assert.deepEqual(await hydrateCube(b,copied),source);const first=[...cubeBlocks(index)][0],file=cubeBlockName(first.hash),original=b.files.get(file);b.files.set(file,'synthetisch beschädigt');await assert.rejects(hydrateCube(b,copied),/verändert/);const replacement=await copyCubeBlocks(a,b,index);assert.notDeepEqual(replacement,index);assert.equal(b.files.get(file),'synthetisch beschädigt');assert.deepEqual(await hydrateCube(b,replacement),source);assert.deepEqual(await copyCubeBlocks(a,b,index),replacement);b.files.set(file,'');assert.deepEqual(await copyCubeBlocks(a,b,index),index);assert.equal(b.files.get(file),original);
const data=memory(),ledger=await new KaLedger(data).open();await ledger.import(parsed);const audit=out('analysis').analysisSession('2028-01');audit.add([parsed.partition]);const report={version:2,profile:out('cube').profile,series:{},cube:{version:4,profile:out('cube').profile,sources:{}},cubeBlocks:{KA_001:index}};await out('publication').publish(a,{...out('publication').makeDraft(audit.finish(),'wide',report)});const backup=memory(),restored=memory(),results=memory();await out('full-backup').fullBackup(data,a,backup,'0.5.2');await out('full-backup').fullRestore(backup,restored,results);assert.deepEqual(await hydrateCube(results,index),source);});

test('KA052: manipulierte Indizes und übergroße einzelne Ansichten werden vor Materialisierung kontrolliert abgewiesen',async()=>{const {source}=await cubeSource(),{stageCubeSource,hydrateCube,checkedCubeIndex,cubeBlockBytes}=out('cube-blocks'),folder=memory(),index=await stageCubeSource('KA_001',source,folder);assert.throws(()=>checkedCubeIndex({...index,totalBytes:index.totalBytes+1}));assert.throws(()=>checkedCubeIndex({...index,root:{...index.root,meta:{...index.root.meta,cells:[]}}}));const large=structuredClone(index);large.root.arrays.cells=Array.from({length:17},()=>({hash:'a'.repeat(64),bytes:cubeBlockBytes,count:1}));let bytes=0;function sum(n){for(const a of Object.values(n.arrays))for(const b of a)bytes+=b.bytes;if(n.history)sum(n.history);if(n.changes)sum(n.changes);}sum(large.root);large.totalBytes=bytes;let reads=0;await assert.rejects(hydrateCube({names:async()=>[],read:async()=>{reads++;throw new Error('Darf nicht gelesen werden');}},large),/Arbeitsbudget/);assert.equal(reads,0);});

test('KA052: Abschnittsimport und schmale analytische Gleichheitsbelege erhalten Rohdaten und Änderungskennzahlen',async()=>{const dir=await fs.mkdtemp(join(tmpdir(),'ewd-ka-stream-'));try{const data=memory(),ledger=await new KaLedger(data).open(),rows=Array.from({length:90},(_,i)=>values.invoice('SYN-WIDE-'+i,'SYN-A-'+i,'SYN-V-'+i,'03.01.2028',{EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',RECHNUNG:'€'.repeat(60000)})),text=csv('KA_001',rows),file=new File([text],name('KA_001','2028-01-10')),p=await parseFile(file,(t,s)=>ledger.stage(t,s),()=>{},undefined,scratch(dir));assert.ok(p.parsed.segments.length>1);await ledger.import(p.parsed,false,p.payload);const normalized=await ledger.load(ledger.entries[0]);assert.equal(out('schema').cell('KA_001',normalized.rows[0],'RECHNUNG'),'€'.repeat(60000));const raw=out('kpi').kpiSession(),narrow=out('kpi').kpiSession();raw.add([normalized]);narrow.add([out('analytical-input').analyticalInput(normalized)]);assert.deepEqual(narrow.finish(),raw.finish());assert.ok(out('analytical-input').analyticalBytes(out('analytical-input').analyticalInput(normalized))<out('analytical-input').analyticalBytes(normalized)/10);assert.equal(p.parsed.storedRows,90);}finally{await fs.rm(dir,{recursive:true,force:true});}});

test('KA052: identische gewichtete KA005-SQL-Aggregate bleiben über CSV-Abschnitte exakt einmal erhalten',async()=>{const dir=await fs.mkdtemp(join(tmpdir(),'ewd-ka-weight-'));try{const rows=Array.from({length:2400},()=>values.forecast(2,'zum Monatsende',{VERTRAGSVERSION:'Synthetische Version '+'.'.repeat(1100)})),text=csv('KA_005',rows),file=new File([text],name('KA_005','2028-01-10')),data=memory(),ledger=await new KaLedger(data).open(),p=await parseFile(file,(t,s)=>ledger.stage(t,s),()=>{},undefined,scratch(dir));assert.ok(file.size>2*1024*1024);assert.equal(p.parsed.storedRows,1);assert.equal(p.parsed.duplicates,2399);await ledger.import(p.parsed,false,p.payload);assert.equal(out('schema').cell('KA_005',(await ledger.load(ledger.entries[0])).rows[0],'ANZAHL_VERTRAEGE'),'2');}finally{await fs.rm(dir,{recursive:true,force:true});}});
module.exports={cubeSource};

test('Private Vertragssortierung führt mehrere Läufe exakt zusammen',async()=>{
 const dir=await fs.mkdtemp(join(tmpdir(),'ewd-contract-sort-'));
 try {
  const sort=await out('contract-pair-sort').createContractPairSort(scratch(dir));
  for(let i=29999;i>=0;i--){const key='SYN-'+String(i%300).padStart(3,'0')+'-'.repeat(35);await sort.add(key,i%11);await sort.add(key,i%11);}
  let previous,seen=0;
  for await(const pair of sort.pairs()){
   if(previous)assert.ok(previous[0]<pair[0]||previous[0]===pair[0]&&previous[1]<pair[1]);
   previous=pair;seen++;
  }
  assert.equal(seen,3300);
  await sort.close();assert.deepEqual(await fs.readdir(dir),[]);
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('KA-Rechnungsindex verarbeitet lange Einzelhistorie und geänderte Auftragsschlüssel abschnittsweise',async()=>{
  const directory=await fs.mkdtemp(join(tmpdir(),'ewd-invoice-history-'));
  try {
    const {invoiceVersions}=out('invoice-history-spill');
    const entries=[];
    const partitions=new Map();
    for(let i=1;i<=8;i++){
      const execution='2028-01-0'+i;
      const parsed=await parseCSV(name('KA_001',execution),new TextEncoder().encode(csv('KA_001',[
        values.invoice('SYN-R','SYN-A-'+i,'SYN-V-'+i,'01.01.2028',{EXPORT_TYP:i===1?'BASE':'DELTA'})
      ])).buffer);
      entries.push({kind:'KA_001',execution});
      partitions.set(execution,parsed.partition);
    }
    const reader={async *parts(entry){yield {partition:partitions.get(entry.execution)};}};
    const {cell}=out('schema');
    let versions=0;
    for await(const {current,previous} of invoiceVersions(entries,reader,scratch(directory),undefined,128)){
      assert.equal(current.ordinal,versions);
      assert.equal(cell('KA_001',current.row,'ABRAUFTRAGID'),'SYN-A-'+(versions+1));
      assert.equal(previous?.ordinal,versions===0?undefined:versions-1);
      versions++;
    }
    assert.equal(versions,8);
    assert.deepEqual(await fs.readdir(directory),[]);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});

test('KA001 externe Vertragsreduktion entspricht allen bestehenden Perioden-, Facetten- und Finanzwerten',async()=>{
 const directory=await fs.mkdtemp(join(tmpdir(),'ewd-periods-'));
 try{
   const {invoiceRegister,outputPeriods,streamedOutputPeriods}=out('output');
   const {kaFinanceV2}=out('finance');
   const register=invoiceRegister([],kaFinanceV2);
   const rows=Array.from({length:31},(_,i)=>values.invoice('SYN-R-'+i,'SYN-A-'+i,'SYN-V-'+(i%4),'03.01.2028',{
     EXPORT_TYP:'BASE',RECHNUNGSSTATUS:i%7?'Gebucht':'Offen',VERTRAGSART:i%2?'Belief_G':'Belief_S',
     GESAMTRECHNUNG:i%3?'100,13':'-3,05',RESTBETRAG:i%3?'-12,10':'3,05',
     'Gutschrift/Forderung':i%3?'Forderung':'Gutschrift',BIS:i%5?'31.12.2027':'',LATENZ_RECHNUNG_TAGE:'3',
   }));
   const parsed=await parseCSV(name('KA_001','2028-01-10'),new TextEncoder().encode(csv('KA_001',rows)).buffer);
   register.add(parsed.partition);
   async function* invoices(){yield* register.rows();}
   const expected=outputPeriods(register.rows(),'2028-01-10',true);
   assert.deepEqual(await streamedOutputPeriods(invoices(),'2028-01-10',scratch(directory),true),expected);
   assert.deepEqual(await fs.readdir(directory),[]);
 }finally{await fs.rm(directory,{recursive:true,force:true});}
});

test('Blockabfrage erhält kombinierte Filter, historische Stichtage und Distinct über Zellblöcke',async()=>{
  const {source}=await cubeSource(12,true);
  assert.ok(source.contracts.some(cohort=>cohort.cells.length>1));
  const {stageCubeSource,queryCubeBlocks,cubeBlockName}=out('cube-blocks');
  const {queryCube}=out('cube');
  const folder=memory();
  const index=await stageCubeSource('KA_001',source,folder);
  async function split(node){
    if(node.arrays.cells.length){
      const original=JSON.parse(folder.files.get(cubeBlockName(node.arrays.cells[0].hash)));
      assert.ok(original.items.length>1);
      node.arrays.cells=[];
      for(const item of original.items){
        const body=JSON.stringify({format:'ka-cube-block-1',items:[item]});
        const hash=require('node:crypto').createHash('sha256').update(body).digest('hex');
        folder.files.set(cubeBlockName(hash),body);
        node.arrays.cells.push({hash,count:1,bytes:Buffer.byteLength(body)});
      }
    }
    if(node.history)await split(node.history);
  }
  await split(index.root);
  function bytes(node){return Object.values(node.arrays).flat().reduce((sum,b)=>sum+b.bytes,0)+(node.history?bytes(node.history):0)+(node.changes?bytes(node.changes):0);}
  index.totalBytes=bytes(index.root);
  const sample=source.cells[0];
  const filters=Object.fromEntries(Object.entries(sample.dims).slice(0,2).map(([key,value])=>[key,[value]]));
  for(const view of ['current','history','changes']){
    const reference=view==='current'?source:source[view];
    if(!reference)continue;
    for(const query of [{},{filters},{filters,origin:sample.origin},{from:'2030-01-01'}]){
      assert.deepEqual(await queryCubeBlocks(folder,index,query,view),queryCube(reference,query));
      if(view!=='changes') for(const field of ['lag','age','overdue']) {
        assert.deepEqual(await out('cube-blocks').queryCubeBlockHistogram(folder,index,query,field,view),
          out('cube').histogram(reference,query,field));
      }
      if(view!=='changes') {
        const dimensions=['sector','invoice'];
        const actual=await out('cube-blocks').queryInvoiceGroups(folder,index,query,dimensions,view);
        const expected=out('cube').groupCube(reference,query,dimensions);
        const order=rows=>rows.sort((a,b)=>JSON.stringify(a.labels).localeCompare(JSON.stringify(b.labels)));
        assert.deepEqual(order(actual),order(expected.map(group=>({labels:dimensions.map(key=>group.dims[key]),values:group.values}))));
      }
      if(view==='current')for(const grain of ['week','month']){
        assert.deepEqual(await out('cube-blocks').queryInvoicePeriods(folder,index,query,grain),
          out('operational').invoicePeriods(source,query,grain));
      }
    }
  }
});

test('Segmentierte Vertragsmuster zählen über Blöcke einmal und prüfen die Reihenfolge',async()=>{
 const {source}=await cubeSource(12,true);
 const {cells,contracts,entities,weights,history,changes,...meta}=source;
 assert.ok(cells.length>=3);
 const {stageCubeStreams,queryCubeBlocks,queryInvoiceGroups}=out('cube-blocks'),folder=memory();
 const segments=cells.map((_,i)=>({format:'ka-contract-segment-1',pattern:0,segment:i,cells:[i],...(i===cells.length-1?{weight:2}:{})}));
 const index=await stageCubeStreams('KA_001',{meta,arrays:{cells,contracts:segments,entities:[],weights:[]}},folder,512);
 const name=out('cube-blocks').cubeBlockName;
 index.root.arrays.contracts=segments.map(item=>{const body=JSON.stringify({format:'ka-cube-block-1',items:[item]});const hash=require('node:crypto').createHash('sha256').update(body).digest('hex');folder.files.set(name(hash),body);return {hash,bytes:Buffer.byteLength(body),count:1};});
 index.totalBytes=Object.values(index.root.arrays).flat().reduce((sum,block)=>sum+block.bytes,0);
 assert.ok(index.root.arrays.contracts.length>1);
 const result=await queryCubeBlocks(folder,index);
 assert.equal(result.contracts,2);
 const grouped=await queryInvoiceGroups(folder,index,{},['sector']);
 for(const group of grouped)assert.equal(group.values.contracts,2);
 const bad=await stageCubeStreams('KA_001',{meta,arrays:{cells,contracts:[segments[0],segments[2]],entities:[],weights:[]}},folder,512);
 await assert.rejects(queryCubeBlocks(folder,bad),/Vertragssegment/);
 const truncated=await stageCubeStreams('KA_001',{meta,arrays:{cells,contracts:[segments[0]],entities:[],weights:[]}},folder,512);
 await assert.rejects(queryInvoiceGroups(folder,truncated,{},['sector']),/unvollständig/);
 await assert.rejects(out('cube-blocks').verifyCubeBlocks(folder,truncated),/unvollständig/);
 const duplicate=await stageCubeStreams('KA_001',{meta,arrays:{cells,contracts:[segments[0],segments[0],...segments.slice(1)],entities:[],weights:[]}},folder,512);
 await assert.rejects(queryCubeBlocks(folder,duplicate),/Vertragssegment/);
});

test('KA001 Blockabfragen zählen über 250000 verschiedene Zellen und gemeinsame Verträge exakt',async()=>{
  const {source}=await cubeSource();
  const {cells:_cells,contracts:_contracts,entities:_entities,weights:_weights,history:_history,changes:_changes,...meta}=source;
  const example=source.cells[0], size=250001, folder=memory();
  async function* cells(){
    for(let i=0;i<size;i++) yield {...example,dims:{...example.dims,company:'SYN Firma '+i,sector:i%2?'Gas':'Strom'},sums:{count:1,volume:100,volumeCount:1},hist:{}};
  }
  const {stageCubeStreams,queryCubeBlocks,queryInvoiceGroups}=out('cube-blocks');
  const index=await stageCubeStreams('KA_001',{meta,arrays:{cells:cells(),contracts:[{cells:[0,1,size-1],count:1},{cells:[2,size-2],count:1}],entities:[],weights:[]}},folder,1024*1024);
  assert.ok(index.root.arrays.cells.length>1);
  const all=await queryCubeBlocks(folder,index);
  assert.deepEqual([all.count,all.contracts,all.volume],[size,2,size*100]);
  const groups=await queryInvoiceGroups(folder,index,{},['sector']);
  assert.deepEqual(groups.map(group=>[group.labels[0],group.values.count,group.values.contracts,group.values.volume]).sort(),[
    ['Gas',125000,2,12500000],['Strom',125001,2,12500100],
  ]);
  // Repeat the same immutable blocks to exceed the compact bitset budget;
  // the cohort joins ordinals at opposite ends and must still count once.
  const large=structuredClone(index), count=size*5;
  large.root.arrays.cells=Array.from({length:5},()=>index.root.arrays.cells).flat();
  const body=JSON.stringify({format:'ka-cube-block-1',items:[{cells:[0,count-1],count:1}]});
  const hash=require('node:crypto').createHash('sha256').update(body).digest('hex');
  folder.files.set(out('cube-blocks').cubeBlockName(hash),body);
  large.root.arrays.contracts=[{hash,bytes:Buffer.byteLength(body),count:1}];
  large.totalBytes=Object.values(large.root.arrays).flat().reduce((sum,block)=>sum+block.bytes,0);
  const fallback=await queryCubeBlocks(folder,large);
  assert.deepEqual([fallback.count,fallback.contracts,fallback.volume],[count,1,count*100]);
  const gas=await queryCubeBlocks(folder,large,{filters:{sector:['Gas']}});
  assert.deepEqual([gas.count,gas.contracts,gas.volume],[625000,0,62500000]);
});

test('Gestreamter Rechnungs-Cube zählt geteilte Verträge und historische Korrekturen',async()=>{
 const dir=await fs.mkdtemp(join(tmpdir(),'ewd-invoice-cube-'));
 try {
  const invoice=(id,contract,sector,type,amount,day,delivery)=>values.invoice('SYN-'+id,'SYN-A-'+id,'SYN-'+contract,day,{
   EXPORT_TYP:delivery,RECHNUNGSSTATUS:'Gebucht',VERTRAGSART:sector,RECHNUNGSART:type,GESAMTRECHNUNG:amount+',00',RESTBETRAG:'0,00'});
  const dates=['2026-12-07','2026-12-14'];
  const rows=[[
   invoice('R1','V1','Belief_S','JVA','100','02.11.2026','BASE'),invoice('R2','V1','Belief_S','JVA','200','03.11.2026','BASE'),
   invoice('R3','V2','Belief_G','SR','300','04.11.2026','BASE'),invoice('R4','V3','Belief_S','SR','400','05.11.2026','BASE')],[
   invoice('R2','V1','Belief_S','SR','250','03.11.2026','DELTA'),invoice('R5','V1','Belief_S','JVA','50','06.11.2026','DELTA')]];
  const entries=[],parts=new Map();
  for(const [index,day] of dates.entries()){
   const parsed=await parseCSV(name('KA_001',day),new TextEncoder().encode(csv('KA_001',rows[index])).buffer);
   entries.push({kind:'KA_001',execution:day,source:parsed.partition.source});parts.set(day,parsed.partition);
  }
  const ledger={async *parts(entry){yield {partition:parts.get(entry.execution)};}};
  const progress=[];
  const folder=memory(),index=await out('ka001-cube-stream').stageInvoiceCube(entries,ledger,scratch(dir),folder,[],undefined,undefined,(phase,rows)=>progress.push({phase,rows}));
  for (const phase of ['Aktuelle Filterzellen','Historische Filterzellen','Aktuelle Vertragszuordnungen','Historische Vertragsmuster','Rechnungsänderungen']) {
    assert.ok(progress.some(event=>event.phase.startsWith(phase)&&event.rows>0),phase);
  }
  const query=out('cube-blocks').queryCubeBlocks;
  const choices=await out('cube-blocks').cubeBlockDimensions(folder,index);
  assert.ok(choices.sector.includes('Strom') && choices.sector.includes('Gas'));
  const all=await query(folder,index), filtered=await query(folder,index,{filters:{sector:['Strom'],invoice:['Turnusrechnung']}});
  const former=await query(folder,index,{origin:dates[0],filters:{sector:['Strom'],invoice:['Turnusrechnung']}},'history');
  const changes=await query(folder,index,{from:dates[1],to:dates[1]},'changes');
  assert.deepEqual([all.count,all.contracts,all.volume],[5,3,110000]);
  assert.deepEqual([filtered.count,filtered.contracts,filtered.volume],[2,1,15000]);
  assert.deepEqual([former.count,former.contracts,former.volume],[2,1,30000]);
  assert.deepEqual([changes.newIds,changes.updatedIds,changes.unchangedIds],[1,1,0]);
  const grouped=await out('cube-blocks').queryInvoiceGroups(folder,index,{filters:{sector:['Strom']}},['invoice']);
  assert.deepEqual(grouped.map(item=>[item.labels[0],item.values.count,item.values.contracts,item.values.volume]).sort(),[
   ['Schlussrechnung',2,2,65000],['Turnusrechnung',2,1,15000],
  ]);
  const groupedPair=await out('cube-blocks').queryInvoiceGroups(folder,index,{filters:{sector:['Strom']}},['sector','invoice']);
  assert.deepEqual(groupedPair.map(item=>[...item.labels,item.values.count,item.values.contracts,item.values.volume]).sort(),[
   ['Strom','Schlussrechnung',2,2,65000],['Strom','Turnusrechnung',2,1,15000],
  ]);
  for(const text of folder.files.values()) assert.doesNotMatch(text,/SYN-(?:R\d|V\d)/);
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('Gleiche große Vertragsmuster werden exakt einmal segmentiert und gewichtet',async()=>{
 const dir=await fs.mkdtemp(join(tmpdir(),'ewd-pattern-segments-'));
 try{
  const day='2026-12-07',rows=[];
  for(let i=0;i<56;i++)for(let contract=0;contract<2;contract++)rows.push(values.invoice('SYN-R-'+i+'-'+contract,'SYN-A-'+i+'-'+contract,'SYN-V-'+contract,String(i%28+1).padStart(2,'0')+(i<28?'.10.2026':'.11.2026'),{
   EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',VERTRAGSART:'Belief_S',RECHNUNGSART:'JVA',GESAMTRECHNUNG:'1,00',RESTBETRAG:'0,00'}));
  const parsed=await parseCSV(name('KA_001',day),new TextEncoder().encode(csv('KA_001',rows)).buffer);
  const entry={kind:'KA_001',execution:day,source:parsed.partition.source},ledger={async *parts(){yield {partition:parsed.partition};}},folder=memory();
  const index=await out('ka001-cube-stream').stageInvoiceCube([entry],ledger,scratch(dir),folder,[],undefined,512);
  const blocks=index.root.arrays.contracts;
  assert.ok(blocks.length>1);
  const segments=blocks.flatMap(block=>JSON.parse(folder.files.get(out('cube-blocks').cubeBlockName(block.hash))).items);
  assert.ok(segments.length>=3);assert.equal(new Set(segments.map(item=>item.pattern)).size,1);
  assert.deepEqual(segments.filter(item=>item.weight!==undefined).map(item=>item.weight),[2]);
  const query=out('cube-blocks').queryCubeBlocks;
  assert.deepEqual([(await query(folder,index)).count,(await query(folder,index)).contracts],[112,2]);
  const filtered=await query(folder,index,{from:'2026-11-20'});
  assert.deepEqual([filtered.count,filtered.contracts,filtered.volume],[18,2,1800]);
  const grouped=await out('cube-blocks').queryInvoiceGroups(folder,index,{},['sector']);
  assert.deepEqual(grouped.map(item=>[item.labels[0],item.values.count,item.values.contracts]),[['Strom',112,2]]);
  assert.deepEqual(await fs.readdir(dir),[]);
  const broken=memory(),create=broken.create;
  broken.create=async(name,text)=>{if(text.includes('ka-contract-segment-1'))throw Error('SYN Schreibabbruch');return create(name,text);};
  await assert.rejects(out('ka001-cube-stream').stageInvoiceCube([entry],ledger,scratch(dir),broken,[],undefined,512),/SYN Schreibabbruch/);
  assert.deepEqual(await fs.readdir(dir),[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('Gestreamter Rechnungs-Cube erhält viele Zellbezüge eines Vertrags exakt',async()=>{
 const dir=await fs.mkdtemp(join(tmpdir(),'ewd-invoice-membership-'));
 try {
  const rows=Array.from({length:4100},(_,i)=>values.invoice('SYN-LARGE-'+i,'SYN-ORDER-'+i,'SYN-ONE-CONTRACT','02.11.2026',{
   EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',VERTRAGSART:'Belief_S',LIEFERANT:'Synthetische Gesellschaft '+i,RECHNUNGSART:'JVA',
  }));
  const day='2026-12-07', parsed=await parseCSV(name('KA_001',day),new TextEncoder().encode(csv('KA_001',rows)).buffer);
  const entry={kind:'KA_001',execution:day,source:parsed.partition.source};
  const ledger={async *parts(){yield {partition:parsed.partition};}},folder=memory();
  const index=await out('ka001-cube-stream').stageInvoiceCube([entry],ledger,scratch(dir),folder,[]);
  const result=await out('cube-blocks').queryCubeBlocks(folder,index);
  assert.equal(result.count,4100);assert.equal(result.contracts,1);
  assert.ok(index.root.arrays.cells.reduce((sum,block)=>sum+block.count,0)>4096);
  for(const text of folder.files.values())assert.ok(!text.includes('SYN-ONE-CONTRACT'));
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('Viele kurze Vertragsmuster benötigen keine private Datei je Vertrag',async()=>{
 const directory=await fs.mkdtemp(join(tmpdir(),'ewd-inline-patterns-'));
 let patternFiles=0;
 function observe(folder){
   return {...folder,
     async getDirectoryHandle(...args){return observe(await folder.getDirectoryHandle(...args));},
     async getFileHandle(name,...args){if(name.startsWith('pattern-'))patternFiles++;return folder.getFileHandle(name,...args);},
   };
 }
 try{
   const rows=Array.from({length:2000},(_,i)=>values.invoice('SYN-R-'+i,'SYN-A-'+i,'SYN-V-'+i,'02.11.2026',{
     EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',VERTRAGSART:'Belief_S',RECHNUNGSART:'JVA',GESAMTRECHNUNG:'1,00',RESTBETRAG:'0,00',
   }));
   const day='2026-12-07',parsed=await parseCSV(name('KA_001',day),new TextEncoder().encode(csv('KA_001',rows)).buffer);
   const entry={kind:'KA_001',execution:day,source:parsed.partition.source};
   const ledger={async *parts(){yield {partition:parsed.partition};}},folder=memory();
   const index=await out('ka001-cube-stream').stageInvoiceCube([entry],ledger,observe(scratch(directory)),folder,[]);
   assert.equal(patternFiles,0);
   const result=await out('cube-blocks').queryCubeBlocks(folder,index);
   assert.equal(result.contracts,2000);assert.equal(result.count,2000);assert.equal(result.volume,200000);
   assert.deepEqual(await fs.readdir(directory),[]);
 }finally{await fs.rm(directory,{recursive:true,force:true});}
});

'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {scratch} = require('./fs-scratch.cjs');
const out = name => require('../dist/ka/test/'+name+'.cjs');

function counted(folder, counters) {
  return {
    async getDirectoryHandle(...args) { return counted(await folder.getDirectoryHandle(...args),counters); },
    removeEntry(...args) { counters.removals++; return folder.removeEntry(...args); },
    async getFileHandle(name, options) {
      counters.lookups++;
      const handle = await folder.getFileHandle(name,options);
      return {
        async getFile() { counters.opens++; return handle.getFile(); },
        async createWritable() {
          counters.files++;
          if (name.startsWith('pattern-')) counters.patternFiles++;
          const writer = await handle.createWritable();
          return {
            async write(bytes) { counters.writes++; counters.writtenBytes += bytes.byteLength; await writer.write(bytes); },
            close: () => writer.close(), abort: () => writer.abort(),
          };
        },
      };
    },
  };
}

test('Vertragsmuster erhalten exakte Vereinigungsmengen bei langen, gleichen und überlappenden Zuordnungen',async()=>{
  const directory = await fs.mkdtemp(join(tmpdir(),'ewd-pattern-test-'));
  const statistics = {files:0,patternFiles:0,lookups:0,opens:0,writes:0,writtenBytes:0,removals:0};
  const expected = new Map();
  async function* pairs() {
    for(let i=0;i<1800;i++){
      const length = i<12 ? 5400+i%3 : [4,13,35,180][i%4];
      const first=900000+i%23;
      const cells=Array.from({length},(_,index)=>first+index*2);
      const key=cells.join(',');
      expected.set(key,(expected.get(key)??0)+1);
      const id='SYN-CONTRACT-'+String(i).padStart(6,'0');
      for(const cell of cells) yield [id,cell];
    }
  }
  const modules = [process.env.EWD_CONTRACT_BASELINE, process.env.EWD_CONTRACT_CANDIDATE ?? join(__dirname,'../dist/ka/test/contract-pattern-stream.cjs')].filter(Boolean);
  try {
    for (const module of modules) {
      expected.clear();
      for (const key of Object.keys(statistics)) statistics[key]=0;
      const folder=counted(scratch(directory),statistics), got=new Map(), progress=new Set();
      const {contractPatternSegments}=require(module);
      const start=performance.now(), controller=new AbortController();
      let cells=[];
      for await(const segment of contractPatternSegments(pairs(),folder,controller.signal,(_n,phase)=>progress.add(phase))){
        cells.push(...segment.cells);
        if(segment.weight){got.set(cells.join(','),segment.weight);cells=[];}
      }
      assert.equal(got.size,expected.size);
      for(const [key,value] of expected) assert.equal(got.get(key),value,'Vertragsanzahl für '+key.split(',').length+' Zellen');
      assert.equal(cells.length,0);
      assert.deepEqual(await fs.readdir(directory),[]);
      if(module!==process.env.EWD_CONTRACT_BASELINE) {
        assert.ok(statistics.patternFiles<500);
        assert.deepEqual([...progress],['Zuordnungen','Mustervergleich']);
      }
      console.log(JSON.stringify({profile:'heterogeneous-contract-memberships',mode:module===process.env.EWD_CONTRACT_BASELINE?'baseline':'candidate',
        ms:Math.round(performance.now()-start),...statistics,patterns:got.size}));
    }
    const {contractPatternSegments}=out('contract-pattern-stream');
    const cancel=new AbortController();
    await assert.rejects(async()=>{
      for await(const _ of contractPatternSegments(pairs(),scratch(directory),cancel.signal,(_n,phase)=>{
        if(phase==='Mustervergleich') cancel.abort();
      })) assert.fail('Ein abgebrochener Vergleich darf keine Muster ausgeben.');
    },{name:'AbortError'});
    assert.deepEqual(await fs.readdir(directory),[]);
  } finally { await fs.rm(directory,{recursive:true,force:true}); }
});

test('Leere UTF-8-CSV-Vorlagen verwenden jede akzeptierte Revision genau einmal und korrekte Namen',async()=>{
  const {exportContracts,headerRevisions}=out('export-contract');
  const {importTemplate,csvHeader}=out('import-template');
  const {parseCSV}=out('schema');
  const knownDate=new Date(2026,11,14,9,10,11);
  const quotes=field=>/[;"\r\n]/.test(field)?'"'+field.replaceAll('"','""')+'"':field;
  for(const kind of Object.keys(exportContracts)){
    for(const [index,fields] of headerRevisions(kind).entries()){
      for(const base of kind==='REF_001'?[false]:[false,true]){
        const {name,text}=importTemplate(kind,index,base,knownDate);
        assert.equal(text,fields.map(quotes).join(';')+'\r\n');
        assert.equal(text.trimEnd().split(/\r?\n/).length,1);
        assert.ok(name.endsWith(kind==='REF_001'?'20261214_091011.csv':'2026-12-14.csv'));
        assert.equal(name.includes('_BASE_'),base);
        const checked=await parseCSV(name,new TextEncoder().encode(text).buffer);
        assert.equal(checked.partition.kind,kind);
        assert.equal(checked.partition.rows.length,0);
        if(kind==='LW_005') assert.equal(fields.length,175);
      }
    }
  }
  assert.equal(csvHeader(['Abhängigkeit','a;b','a"b']),'Abhängigkeit;"a;b";"a""b"\r\n');
});

test('Beschädigter Zwischenbeleg verdeckt weder letzten gültigen Beleg noch bestätigten Abschluss',async()=>{
  const {persistMetric,persistCheckpoint,readMetrics}=out('performance-view');
  const {seal,unseal}=out('ledger');
  const values=new Map();
  const folder={names:async()=>[...values.keys()],read:async name=>values.get(name),create:async(name,text)=>{assert.ok(!values.has(name));values.set(name,text);}};
  const run={version:1,id:'1'.repeat(32),at:'2026-12-14T12:00:00Z',ended:null,ms:0,status:'läuft',phases:[],
    files:null,processed:null,currentFile:'',note:'',heartbeatMaxMs:null};
  await persistMetric(folder,run,false);
  const valid=await persistCheckpoint(folder,{...run,ms:45000},1);
  const corrupt=await persistCheckpoint(folder,{...run,ms:90000},2);
  assert.equal((await unseal(values.get(valid))).checkpoint.index,1);
  values.set(corrupt,'{');
  const [interrupted] = await readMetrics(folder);
  assert.equal(interrupted.status,'Unterbrochen');
  assert.equal(interrupted.checkpoint.index,1);
  assert.equal(interrupted.ended,null);
  assert.equal(interrupted.ms,45000);
  await persistMetric(folder,{...run,ms:91000,status:'PASS',ended:'2026-12-14T12:01:31Z'},true);
  // A damaged checkpoint must never displace an existing end record.
  values.set(valid,'{');
  const [complete] = await readMetrics(folder);
  assert.equal(complete.status,'PASS');
  assert.equal(complete.checkpoint,undefined);
  assert.equal((await unseal(values.get('ka-performance-'+run.id+'-end.json'))).status,'PASS');
  values.set('ka-performance-'+run.id+'-start.json',await seal(run));
});

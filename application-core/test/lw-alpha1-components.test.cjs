const {test}=require('node:test');
const assert=require('node:assert/strict');
const {CsvRecordScanner,records}=require('../dist/ka/test/csv-records.cjs');
const {inspectCsvEncoding,decodeCsvChunks}=require('../dist/ka/test/csv-encoding.cjs');
const {lwProfiles,matchLwHeader}=require('../dist/ka/test/lw-import-profiles.cjs');
const fail=message=>{throw new Error(message)};
// Exact algorithm from 0.4.12 application-core/src/ka/schema.ts, blob
// 1a346d94d85dfbd3bc7475e4c444676cdf5e5c9c, as reviewed via GitHub API.
// This independent differential reference preserves the original 0.4.12 scanner behavior.
function* legacyRecords(text,maxSeparators=30) {
  let fields=[],parts=[],segment=0,length=0;
  let mode='plain',physicalLine=1,rowLine=1;
  for(let i=0;i<text.length;i++){
    const char=text[i];
    if(mode==='quoted'){
      if(char==='"'&&text[i+1]==='"'){parts.push(text.slice(segment,i),'"');segment=i+2;i++;length++;}
      else if(char==='"'){parts.push(text.slice(segment,i));segment=i+1;mode='closed';}
      else{length++;if(char==='\n'||char==='\r'&&text[i+1]!=='\n')physicalLine++;}
    }else if(char===';'||char==='\r'||char==='\n'){
      fields.push(mode==='closed'?parts.join(''):text.slice(segment,i));parts=[];length=0;mode='plain';
      if(char!==';'){if(char==='\r'&&text[i+1]==='\n')i++;yield {fields,line:rowLine,offset:i+1};fields=[];rowLine=++physicalLine;}
      segment=i+1;
    }else if(char==='"'&&length===0&&mode==='plain'){mode='quoted';segment=i+1;}
    else if(char==='"'||mode==='closed')fail('Zeile '+rowLine+': Prüfen Sie die Anführungszeichen in Spalte '+(fields.length+1)+'.');
    else length++;
    if(length>65536||fields.length>maxSeparators)fail('Zeile '+rowLine+': Ein Feld ist zu lang oder die Spaltenanzahl stimmt nicht.');
  }
  if(mode==='quoted')fail('Zeile '+rowLine+': Schließen Sie die Anführungszeichen in Spalte '+(fields.length+1)+'.');
  if(fields.length||length||mode==='closed')yield {fields:[...fields,mode==='closed'?parts.join(''):text.slice(segment)],line:rowLine,offset:text.length};
}
function chunked(text,size,max=30){const s=new CsvRecordScanner(max);const rows=[];for(let i=0;i<text.length;i+=size)rows.push(...s.feed(text.slice(i,i+size)));rows.push(...s.finish());return rows;}
function capture(fn){try{return {rows:fn()}}catch(e){return {error:e.message}}}
const examples=['','\n','\r','\r\n',';',';;','a;b\r\nc;d','""','"";','"a;b";"a""b"','"a\r\nb";z\r\nq;r','"a\rb\nc"\rX\n','"😀";SÜD','a;"unterminated','"a"x','a"b','"""','a;"b";\r\n','\r\n\r\n','"\r"\r\n"\n"\r','""""','x\rY','x\r\nY','"a\r\n";"";','x;"a\r\n""b";z\n','a;\r\nb;\r','a;b;c;d'];
test('01 differential: exact KA records + offsets for all chunk sizes',()=>{
 for(const x of examples){const expected=capture(()=>[...legacyRecords(x)]);for(let n=1;n<=Math.max(1,x.length+1);n++)assert.deepEqual(capture(()=>chunked(x,n)),expected,JSON.stringify([x,n]));assert.deepEqual(capture(()=>[...records(x)]),expected);}
});
test('02 differential: deterministic exhaustive 5-character syntax combinations',()=>{
 const alphabet=['a',';','"','\n','\r'];let strings=[''];for(let i=0;i<5;i++)strings=strings.flatMap(x=>alphabet.map(y=>x+y));
 for(const x of strings){const expected=capture(()=>[...legacyRecords(x)]);for(const n of [1,2,3,7])assert.deepEqual(capture(()=>chunked(x,n)),expected,JSON.stringify([x,n]));}
});
test('03 exact field and separator limits, including chunk boundaries',()=>{
 for(const x of ['a'.repeat(65536),'a'.repeat(65537),'"'+ 'x'.repeat(65536)+'"','"'+ 'x'.repeat(65536)+'"""','a;'.repeat(30)+'b','a;'.repeat(31)+'b'])assert.deepEqual(capture(()=>chunked(x,127)),capture(()=>[...legacyRecords(x)]));
 assert.throws(()=>chunked(Array(175).fill('X').join(';'),17),/Spaltenanzahl/);
 assert.equal(chunked(Array(175).fill('X').join(';'),17,174)[0].fields.length,175);
});
test('04 all five exact profiles and known 89/93/94 LW007 revisions',()=>{
 assert.deepEqual(lwProfiles.map(p=>[p.id,p.revisions[0].columns.length]),[['LW_002',20],['LW_003',20],['LW_005',175],['LW_006',133],['LW_007',94]]);
 assert.deepEqual(lwProfiles[0].revisions[0].columns,lwProfiles[1].revisions[0].columns);assert.notEqual(lwProfiles[0].mode,lwProfiles[1].mode);
 assert.equal(lwProfiles.reduce((n,p)=>n+p.statusFields.length,0),12);
 for(const p of lwProfiles){assert.equal(p.phase,'PRIVATE_HISTORY');for(const r of p.revisions){assert.equal(new Set(r.columns).size,r.columns.length);assert.equal(matchLwHeader(p,r.columns),r);assert.equal(matchLwHeader(p,[...r.columns].reverse()),null);assert.equal(matchLwHeader(p,r.columns.slice(1)),null);assert.equal(matchLwHeader(p,[...r.columns,'UNKNOWN']),null);assert.ok(r.columns.includes(p.key));assert.ok(r.columns.includes(p.creationField));}}
 assert.deepEqual(lwProfiles[4].revisions.map(r=>r.columns.length),[94,93,89]);assert.ok(!lwProfiles[4].revisions[1].columns.includes('EINGANG_PROZESSSTATUSID'));
});
test('05 synthetic wide CSV headers and preserve blank, zero, text ID, PLZ, umlauts',()=>{
 for(const p of lwProfiles){for(const rev of p.revisions){const h=rev.columns;const vals=h.map(c=>c===p.key?'000007':c==='LIEFERSTELLE_PLZ'?'01234':c===p.creationField?'2026-01-01':c==='SPARTE'?'Strom':'');const encoded=h.join(';')+'\r\n'+vals.join(';')+'\r\n';let rows=chunked(encoded,29,h.length-1);assert.deepEqual(rows[0].fields,h);assert.deepEqual(rows[1].fields,vals);assert.equal(rows.length,2);}}
 assert.deepEqual(chunked('00123;0;-1;"Köln;\r\nNord";',3)[0].fields,['00123','0','-1','Köln;\r\nNord','']);
});
async function decode(file,n){const enc=await inspectCsvEncoding(file,n);let text='';for await(const s of decodeCsvChunks(file,enc,n))text+=s;return {enc,text};}
test('06 streaming strict UTF8 and BOM, Unicode across byte boundaries',async()=>{
 const t='AB;Köln;SÜD;😀\r\n"a\r\nb";1';for(const n of [4,5,7,13,64]){assert.deepEqual(await decode(new Blob([t]),n),{enc:'UTF-8',text:t});assert.deepEqual(await decode(new Blob([Uint8Array.of(0xef,0xbb,0xbf),t]),n),{enc:'UTF-8 mit BOM',text:t});}
});
test('07 CP1252 with German umlauts, reject mixed encoding, invalid BOM and controls',async()=>{
 const cp=new Blob([Uint8Array.of(0x41,0x3b,0x4b,0xf6,0x6c,0x6e,0x3b,0xdc,0x0d,0x0a)]);assert.deepEqual(await decode(cp,4),{enc:'Windows-1252',text:'A;Köln;Ü\r\n'});
 for(const bytes of [Uint8Array.of(0x41,0x41,0x41,0xc3,0xb6,0xff),Uint8Array.of(0xef,0xbb,0xbf,0xff),Uint8Array.of(0x41,0x00,0x42),Uint8Array.of(0x41,0x81,0xff)])await assert.rejects(()=>decode(new Blob([bytes]),4));
});
test('08 aborted encoding/decoding, invalid chunk size, empty input',async()=>{
 const blob=new Blob(['AB;XY\r\n'.repeat(50)]);const ctrl=new AbortController();await assert.rejects(()=>inspectCsvEncoding(blob,4,ctrl.signal,()=>ctrl.abort()),{name:'AbortError'});await assert.rejects(()=>inspectCsvEncoding(blob,3));await assert.rejects(()=>inspectCsvEncoding(new Blob([])));
 const other=new AbortController();await assert.rejects(async()=>{for await(const x of decodeCsvChunks(blob,'UTF-8',4,other.signal)){other.abort();}},{name:'AbortError'});
});
test('09 original 0.4.12 filename contract: all five LW sources and stable revisions',()=>{
 const {identifyExport,validateExportContract,nativeLwContract,lwStagingCatalog:checkedCatalog}=require('../dist/ka/test/export-contract.cjs');
 const allContracts=lwProfiles.flatMap(p=>p.revisions.map(r=>validateExportContract(nativeLwContract(p,r))));
 assert.equal(allContracts.length,7);
 for(const p of lwProfiles){
  for(const [suffix,role,date] of [['_BASE_2026-11-29.csv','BASE','2026-11-29'],['_2026-12-06.csv','REGULAR','2026-12-06'],['_2024-02-29 (1).CSV','REGULAR','2024-02-29'],['_BASE_2026-11-29(2).csv','BASE','2026-11-29']]){const result=identifyExport(p.exportName+suffix,checkedCatalog);assert.equal(result.id,p.id);assert.equal(result.filenameRole,role);assert.equal(result.asOf,date);}
  for(const suffix of ['_BASE.csv','_BASE_2026-02-29.csv','_2026.11.29.csv','_2026-13-01.csv','_2026-11-31.csv','_2026-11-29.csv.bak'])assert.equal(identifyExport(p.exportName+suffix,checkedCatalog),null);
 }
 assert.equal(identifyExport('UNKNOWN_BASE_2026-11-29.csv',checkedCatalog),null);
});
test('10 absent old schema status stays distinct from a present column',()=>{
 const {lwFieldPositions}=require('../dist/ka/test/lw-import-profiles.cjs');const p=lwProfiles[4];assert.equal(lwFieldPositions(p,p.revisions[0]).status.EINGANG_PROZESSSTATUSID,p.revisions[0].columns.indexOf('EINGANG_PROZESSSTATUSID'));assert.equal(lwFieldPositions(p,p.revisions[1]).status.EINGANG_PROZESSSTATUSID,null);assert.equal(lwFieldPositions(p,p.revisions[2]).status.EINGANG_PROZESSSTATUSID,null);assert.equal(p.revisions[0].revision,3);assert.equal(p.revisions[1].revision,2);assert.equal(p.revisions[2].revision,1);
});
test('11 partial consumer or parser failure cannot be resumed with a corrupted cursor',()=>{
 const s=new CsvRecordScanner(2);for(const row of s.feed('a;b\nx;y\n')){assert.deepEqual(row.fields,['a','b']);break;}assert.throws(()=>[...s.feed('z;w')],/Aufrufreihenfolge/);assert.throws(()=>[...s.finish()],/Aufrufreihenfolge/);
 const e=new CsvRecordScanner();assert.throws(()=>[...e.feed('x"y')],/Anführungszeichen/);assert.throws(()=>[...e.feed('next')],/Aufrufreihenfolge/);
});

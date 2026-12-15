// Independent oracle: Node's native SHA-256. All fixtures synthetic.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {CsvSha256}=require('../dist/ka/test/csv-sha256.cjs');
const {readVerifiedCsv}=require('../dist/ka/test/csv-encoding.cjs');
const {CsvRecordScanner}=require('../dist/ka/test/csv-records.cjs');
const native=b=>createHash('sha256').update(b).digest('hex');
function incremental(bytes,n){const hash=new CsvSha256();for(let i=0;i<bytes.length;i+=n)hash.update(bytes.subarray(i,i+n));assert.equal(hash.byteLength,bytes.length);return hash.digestHex();}
test('12 SHA-256 known answers and million-byte vector',()=>{
 for(const [text,expected] of [['','e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],['abc','ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq','248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],['a'.repeat(1000000),'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0']]){
  const b=Buffer.from(text);assert.equal(native(b),expected);assert.equal(incremental(b,257),expected);
 }
});
test('13 SHA-256 block/padding boundaries, byte subviews, varied chunks',()=>{
 let seed=123456789;const source=Buffer.alloc(4099);for(let i=0;i<source.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;source[i]=seed>>>24;}
 for(const len of [0,1,7,54,55,56,57,62,63,64,65,66,119,120,121,127,128,129,255,256,257,1023,4096]){
  const view=source.subarray(3,3+len),expected=native(view);
  for(const n of [1,2,3,7,31,55,56,63,64,65,127,128,255,1024,5000]) assert.equal(incremental(view,n),expected,`${len}/${n}`);
 }
 const h=new CsvSha256();h.update(Buffer.from('a'));h.update(Buffer.alloc(0));assert.equal(h.digestHex(),native('a'));assert.throws(()=>h.digestHex(),/abgeschlossen/);assert.throws(()=>h.update(Buffer.from('b')),/abgeschlossen/);
});
test('14 verified read hashes original BOM, CP1252, CRLF and UTF8 bytes',async()=>{
 const t='A;B\r\n0007;"Köln\r\nTest"\r\n';
 for(const [bytes,encoding] of [[Buffer.from(t),'UTF-8'],[Buffer.concat([Buffer.from([239,187,191]),Buffer.from(t)]),'UTF-8 mit BOM'],[Buffer.from(t,'latin1'),'Windows-1252']]){
  for(const n of [4,5,7,63,64,65,1024]){
   const records=[],scanner=new CsvRecordScanner(1),progress=[];
   const result=await readVerifiedCsv(new Blob([bytes]),text=>{for(const r of scanner.feed(text))records.push(r.fields);},{chunkBytes:n,expectedSha256:native(bytes),progress:(...a)=>progress.push(a)});
   for(const r of scanner.finish())records.push(r.fields);
   assert.deepEqual(result,{encoding,bytes:bytes.length,sha256:native(bytes)});assert.deepEqual(records,[['A','B'],['0007','Köln\r\nTest']]);
   for(const phase of ['inspect','decode']){const events=progress.filter(x=>x[0]===phase);assert.equal(events.at(-1)[1],bytes.length);assert.ok(events.every((x,i)=>x[2]===bytes.length&&(!i||x[1]>events[i-1][1])));}
  }
 }
});
test('15 expected hash mismatch/invalid hash fails before staging',async()=>{
 let called=0;const b=new Blob(['A;B\n1;2\n']);
 for(const hash of ['0'.repeat(64),'not-a-hash']) await assert.rejects(readVerifiedCsv(b,()=>called++,{expectedSha256:hash}));
 assert.equal(called,0);
});
test('16 changed same-length original between passes never returns verification',async()=>{
 const a=Buffer.from('A;B\n1;2\n'),b=Buffer.from('A;B\n1;3\n');let read=0;
 const source={size:a.length,slice(start,end){const bytes=read>=a.length?b:a;const part=bytes.subarray(start,end);read+=part.length;return new Blob([part]);}};
 await assert.rejects(readVerifiedCsv(source,()=>{},{chunkBytes:4}),/zwischen den Lesephasen/);
 assert.equal(read,a.length*2);
});
test('17 short read, changing size, failed read fail closed',async()=>{
 const source={size:8,slice(){return new Blob(['x'])}};
 await assert.rejects(readVerifiedCsv(source,()=>{},{chunkBytes:4}),/vollständig/);
 const resize={size:8,slice(){this.size=9;return new Blob(['ABCD']);}};
 await assert.rejects(readVerifiedCsv(resize,()=>{},{chunkBytes:4}),/unverändert/);
 const io={size:8,slice(){throw new Error('test read failure');}};
 await assert.rejects(readVerifiedCsv(io,()=>{},{chunkBytes:4}),/test read failure/);
});
test('18 cancellation on last chunk in either phase or async staging callback',async()=>{
 const source=new Blob(['A;B\n1;2\n']);
 for(const phase of ['inspect','decode']){const c=new AbortController();await assert.rejects(readVerifiedCsv(source,()=>{},{chunkBytes:4,signal:c.signal,progress:(p,n,total)=>{if(p===phase&&n===total)c.abort();}}),{name:'AbortError'});}
 const c=new AbortController();await assert.rejects(readVerifiedCsv(source,async()=>{await Promise.resolve();c.abort();},{chunkBytes:4,signal:c.signal}),{name:'AbortError'});
 await assert.rejects(readVerifiedCsv(source,async()=>{throw new Error('staging rejected');},{chunkBytes:4}),/staging rejected/);
});
test('19 invalid encoding, missing input and malformed chunks are rejected',async()=>{
 for(const b of [new Blob([]),new Blob([Uint8Array.of(0xef,0xbb,0xbf,0xff)]),new Blob([Uint8Array.of(0x41,0x81,0xff)])])await assert.rejects(readVerifiedCsv(b,()=>{},{chunkBytes:4}));
 await assert.rejects(readVerifiedCsv(new Blob(['ABCD']),()=>{},{chunkBytes:0}),/Chunkgröße/);
});

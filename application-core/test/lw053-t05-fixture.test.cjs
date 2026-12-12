'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {generate}=require('../scripts/fixtures-lw052-volume.cjs');
const {parseCSV}=require('../dist/ka/test/schema.cjs');

test('T05-Profil erzeugt eine parsebare synthetische LW003-Datei mit langen Feldwerten',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ewd-t05-fixture-'));
 try{
  const file=path.join(dir,'LW_003_VERSORGERWECHSEL_BASE_2026-12-07.csv');
  const expected=await generate(file,4096,385052,{largeRows:true,matchedReference:true});
  const bytes=await fs.readFile(file);
  const parsed=await parseCSV(path.basename(file),bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  assert.equal(bytes.length,expected.bytes);
  assert.equal(parsed.partition.kind,'LW_003');
  assert.equal(parsed.partition.rows.length,expected.rows);
  assert.equal(Object.values(expected.population).reduce((a,b)=>a+b,0),expected.rows);
  // This is a fixture sample, not the three-million-row acceptance test.
  assert.ok(expected.bytes / expected.rows > 2_500_000_000 / 3_000_000);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

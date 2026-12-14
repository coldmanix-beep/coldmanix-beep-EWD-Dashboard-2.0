import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { ioMeasure } from '../io-metrics';
import { fail, newId } from '../contracts';
import type { ScratchFolder } from '../csv-spill';
import { createContractPairSort } from './contract-pair-sort';

export type ContractSegment = {format:'ka-contract-segment-1';pattern:number;segment:number;cells:number[];weight?:number};
const encoder = new TextEncoder();
const segmentSize = 12; // Keep result segments within the existing minimum block budget.
const inlineBytes = 2048;
const spillBatchBytes = 16 * 1024;
type PatternProgress = (done: number, phase: 'Zuordnungen' | 'Mustervergleich') => void;

/** Private temporary patterns are compared byte-for-byte; the digest only routes candidates. */
export async function* contractPatternSegments(pairs:AsyncIterable<[string,number]>, workspace:ScratchFolder,
    signal?:AbortSignal, progress:PatternProgress=()=>{}):AsyncGenerator<ContractSegment>{
 const directory='ewd-contract-patterns-'+newId(), dir=await workspace.getDirectoryHandle(directory,{create:true});
 let sorter=await createContractPairSort(workspace, signal), serial=0, rows=0, pattern=0;
 let writer:Awaited<ReturnType<Awaited<ReturnType<ScratchFolder['getFileHandle']>>['createWritable']>>|undefined;
 let digest=sha256.create(), last:string|undefined, buffer:number[]=[], bufferBytes=2, current=-1;
 const filename=(id:number)=>'pattern-'+id;
 const path=(id:number)=>directory+'/'+filename(id);
 function clearBuffer() { buffer = []; bufferBytes = 2; }
 async function flush() {
  if (!buffer.length) return;
  signal?.throwIfAborted();
  if (!writer) writer = await (await dir.getFileHandle(filename(current), {create:true})).createWritable();
  const data = encoder.encode(JSON.stringify(buffer) + '\n');
  await ioMeasure('Vertragsmuster schreiben',path(current),()=>writer!.write(data),()=>({written:data.length}));
  digest.update(data);
  clearBuffer();
 }
 async function closePattern(){
  if(current<0)return;
  if(!writer){await sorter.add('inline:'+JSON.stringify(buffer),current);clearBuffer();return;}
  await flush();await ioMeasure('Vertragsmuster abschließen',path(current),()=>writer!.close());writer=undefined;await sorter.add(bytesToHex(digest.digest()),current);}
 async function open(id:number) {
  const handle = await ioMeasure('Vertragsmuster suchen',path(id),()=>dir.getFileHandle(filename(id)));
  return ioMeasure('Vertragsmuster öffnen',path(id),()=>handle.getFile());
 }
 async function equal(a:number,b:number){
  const left=await open(a),right=await open(b);
  if(left.size!==right.size)return false;
  for(let offset=0;offset<left.size;offset+=65536){signal?.throwIfAborted();const x=new Uint8Array(await ioMeasure('Vertragsmuster vergleichen',path(a),()=>left.slice(offset,offset+65536).arrayBuffer(),value=>({read:value.byteLength}))),y=new Uint8Array(await ioMeasure('Vertragsmuster vergleichen',path(b),()=>right.slice(offset,offset+65536).arrayBuffer(),value=>({read:value.byteLength})));if(x.some((v,i)=>v!==y[i]))return false;}
  return true;
 }
 async function* read(id:number, expected:string){
  const file=await open(id), reader=file.stream().getReader(),decoder=new TextDecoder('utf-8',{fatal:true}), hash=sha256.create();let rest='';
  try{for(;;){signal?.throwIfAborted();const {done,value}=await ioMeasure('Vertragsmuster prüfen',path(id),()=>reader.read(),item=>({read:item.value?.byteLength??0}));if(done)break;hash.update(value);const lines=(rest+decoder.decode(value,{stream:true})).split('\n');rest=lines.pop()!;for(const line of lines){const cells=JSON.parse(line);if(!Array.isArray(cells)||!cells.length||line.length>spillBatchBytes||cells.some((v:unknown)=>!Number.isSafeInteger(v)||Number(v)<0))fail('Ungültiges privates Vertragsmuster.');for(let i=0;i<cells.length;i+=segmentSize)yield cells.slice(i,i+segmentSize) as number[];}}
   if(rest||decoder.decode()||bytesToHex(hash.digest())!==expected)fail('Privates Vertragsmuster wurde verändert.');
  }finally{await reader.cancel();reader.releaseLock();}
 }
 try {
  progress(0, 'Zuordnungen');
  for await(const [id,ordinal] of pairs) {
   signal?.throwIfAborted();
   if(last!==id){await closePattern();last=id;current=serial++;digest=sha256.create();}
   const digits = String(ordinal).length;
   if (bufferBytes + digits + (buffer.length ? 1 : 0) > (writer ? spillBatchBytes : inlineBytes)) await flush();
   bufferBytes += digits + (buffer.length ? 1 : 0);
   buffer.push(ordinal);
   if (++rows % 2048 === 0) progress(rows, 'Zuordnungen');
  }
  await closePattern();
  if (rows) {
   progress(rows, 'Zuordnungen');
   await Promise.resolve();
  }
  let compared = 0;
  if (rows) progress(0, 'Mustervergleich');
  let more=true;
  while(more){
   more=false;const previous=sorter,next=await createContractPairSort(workspace, signal);let hash='', representative=-1, weight=0;
   async function* output(){
    if(representative<0)return;
    if(hash.startsWith('inline:')){
      const cells = JSON.parse(hash.slice(7)) as number[];
      for (let offset=0; offset<cells.length; offset+=segmentSize) {
        const last = offset + segmentSize >= cells.length;
        yield {format:'ka-contract-segment-1' as const,pattern,segment:offset/segmentSize,
          cells:cells.slice(offset,offset+segmentSize),...(last ? {weight} : {})};
      }
      pattern++;
      return;
    }
    const iterator=read(representative,hash)[Symbol.asyncIterator]();let prior=await iterator.next(), index=0;
    try{
     if(prior.done)fail('Leeres privates Vertragsmuster.');
     for(;;){const following=await iterator.next();yield {format:'ka-contract-segment-1' as const,pattern,segment:index++,cells:prior.value,...(following.done?{weight}:{})};if(following.done)break;prior=following;}
    }finally{await iterator.return?.(undefined);}
    pattern++;await dir.removeEntry(filename(representative));
   }
   try{
    for await(const [candidate,id] of previous.pairs()){
     signal?.throwIfAborted();
     if (++compared % 2048 === 0) progress(compared, 'Mustervergleich');
     if(candidate!==hash){yield* output();hash=candidate;representative=id;weight=1;continue;}
     if(candidate.startsWith('inline:')||await equal(representative,id)){weight++;if(!Number.isSafeInteger(weight))fail('Vertragsgewicht überschreitet den sicheren Zahlenbereich.');if(!candidate.startsWith('inline:'))await dir.removeEntry(filename(id));}
     else {await next.add(candidate,id);more=true;}
    }
    yield* output();
   }finally{sorter=next;await previous.close();}
  }
  if (compared) progress(compared, 'Mustervergleich');
 } finally {if(writer)await writer.abort().catch(()=>{});await sorter.close();await workspace.removeEntry(directory,{recursive:true});}
}

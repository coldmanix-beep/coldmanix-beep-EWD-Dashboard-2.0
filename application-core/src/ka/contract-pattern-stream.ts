import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { fail, newId } from '../contracts';
import type { ScratchFolder } from '../csv-spill';
import { createContractPairSort } from './contract-pair-sort';

export type ContractSegment = {format:'ka-contract-segment-1';pattern:number;segment:number;cells:number[];weight?:number};
const encoder=new TextEncoder(), segmentSize=12;

/** Private temporary patterns are compared byte-for-byte; the digest only routes candidates. */
export async function* contractPatternSegments(pairs:AsyncIterable<[string,number]>, workspace:ScratchFolder,
    signal?:AbortSignal, progress:(rows:number)=>void=()=>{}):AsyncGenerator<ContractSegment>{
 const directory='ewd-contract-patterns-'+newId(), dir=await workspace.getDirectoryHandle(directory,{create:true});
 let sorter=await createContractPairSort(workspace), serial=0, rows=0, pattern=0;
 let writer:Awaited<ReturnType<Awaited<ReturnType<ScratchFolder['getFileHandle']>>['createWritable']>>|undefined;
 let digest=sha256.create(), last:string|undefined, buffer:number[]=[], current=-1;
 const filename=(id:number)=>'pattern-'+id;
 async function flush(){if(!buffer.length)return;if(!writer)writer=await (await dir.getFileHandle(filename(current),{create:true})).createWritable();const data=encoder.encode(JSON.stringify(buffer)+'\n');await writer!.write(data);digest.update(data);buffer=[];}
 async function closePattern(){
  if(current<0)return;
  if(!writer){await sorter.add('inline:'+JSON.stringify(buffer),current);buffer=[];return;}
  await flush();await writer.close();writer=undefined;await sorter.add(bytesToHex(digest.digest()),current);}
 async function equal(a:number,b:number){
  const left=await (await dir.getFileHandle(filename(a))).getFile(),right=await (await dir.getFileHandle(filename(b))).getFile();
  if(left.size!==right.size)return false;
  for(let offset=0;offset<left.size;offset+=65536){signal?.throwIfAborted();const x=new Uint8Array(await left.slice(offset,offset+65536).arrayBuffer()),y=new Uint8Array(await right.slice(offset,offset+65536).arrayBuffer());if(x.some((v,i)=>v!==y[i]))return false;}
  return true;
 }
 async function* read(id:number, expected:string){
  const file=await (await dir.getFileHandle(filename(id))).getFile(), reader=file.stream().getReader(),decoder=new TextDecoder('utf-8',{fatal:true}), hash=sha256.create();let rest='';
  try{for(;;){signal?.throwIfAborted();const {done,value}=await reader.read();if(done)break;hash.update(value);const lines=(rest+decoder.decode(value,{stream:true})).split('\n');rest=lines.pop()!;for(const line of lines){const cells=JSON.parse(line);if(!Array.isArray(cells)||!cells.length||cells.length>segmentSize||cells.some((v:unknown)=>!Number.isSafeInteger(v)||Number(v)<0))fail('Ungültiges privates Vertragsmuster.');yield cells as number[];}}
   if(rest||decoder.decode()||bytesToHex(hash.digest())!==expected)fail('Privates Vertragsmuster wurde verändert.');
  }finally{await reader.cancel();reader.releaseLock();}
 }
 try {
  for await(const [id,ordinal] of pairs){signal?.throwIfAborted();if(last!==id){await closePattern();last=id;current=serial++;digest=sha256.create();}if(buffer.length===segmentSize)await flush();buffer.push(ordinal);if(++rows%2048===0)progress(rows);}
  await closePattern();
  if(rows)progress(rows);
  let more=true;
  while(more){
   more=false;const previous=sorter,next=await createContractPairSort(workspace);let hash='', representative=-1, weight=0;
   async function* output(){
    if(representative<0)return;
    if(hash.startsWith('inline:')){
      yield {format:'ka-contract-segment-1' as const,pattern:pattern++,segment:0,cells:JSON.parse(hash.slice(7)) as number[],weight};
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
     if(candidate!==hash){yield* output();hash=candidate;representative=id;weight=1;continue;}
     if(candidate.startsWith('inline:')||await equal(representative,id)){weight++;if(!Number.isSafeInteger(weight))fail('Vertragsgewicht überschreitet den sicheren Zahlenbereich.');if(!candidate.startsWith('inline:'))await dir.removeEntry(filename(id));}
     else {await next.add(candidate,id);more=true;}
    }
    yield* output();
   }finally{sorter=next;await previous.close();}
  }
 } finally {if(writer)await writer.abort().catch(()=>{});await sorter.close();await workspace.removeEntry(directory,{recursive:true});}
}

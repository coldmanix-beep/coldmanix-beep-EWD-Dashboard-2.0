import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { fail, newId } from '../contracts';
import type { ScratchFolder } from '../csv-spill';

type Pair = [string,number];
type Run = {name:string; bytes:number; hash:string};
const encoder = new TextEncoder();
const budget = 1024 * 1024;
const compare = (a:Pair,b:Pair) => a[0]<b[0]?-1:a[0]>b[0]?1:a[1]-b[1];

/** Private, checksum-verified sorted runs. Equal full keys are never compared by hash. */
export async function createContractPairSort(parent:ScratchFolder) {
  const name='ewd-contract-sort-'+newId(), dir=await parent.getDirectoryHandle(name,{create:true});
  const levels:(Run|undefined)[]=[];
  let pending:Pair[]=[], pendingBytes=0, serial=0;
  async function write(source:AsyncIterable<Pair>):Promise<Run> {
    const filename='run-'+serial++, handle=await dir.getFileHandle(filename,{create:true});
    const stream=await handle.createWritable(), hash=sha256.create();
    let buffer='',bytes=0;
    async function flush(){if(!buffer)return;const data=encoder.encode(buffer);await stream.write(data);hash.update(data);bytes+=data.length;buffer='';}
    try {
      for await(const pair of source){buffer+=JSON.stringify(pair)+'\n';if(buffer.length>=65536)await flush();}
      await flush();await stream.close();
      return {name:filename,bytes,hash:bytesToHex(hash.digest())};
    } catch(error){await stream.abort().catch(()=>{});throw error;}
  }
  async function* read(run:Run):AsyncGenerator<Pair>{
    const file=await (await dir.getFileHandle(run.name)).getFile();
    if(file.size!==run.bytes)fail('Temporärer Vertragssortierlauf ist unvollständig.');
    const reader=file.stream().getReader(),decoder=new TextDecoder('utf-8',{fatal:true}),hash=sha256.create();
    let remainder='',previous:Pair|undefined;
    try{
      for(;;){const {done,value}=await reader.read();if(done)break;hash.update(value);const lines=(remainder+decoder.decode(value,{stream:true})).split('\n');remainder=lines.pop()!;
        for(const line of lines){const pair=JSON.parse(line) as Pair;if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||!Number.isSafeInteger(pair[1])||pair[1]<0||previous&&compare(previous,pair)>=0)fail('Ungültiger Vertragssortierlauf.');previous=pair;yield pair;}}
      if(remainder||decoder.decode()||bytesToHex(hash.digest())!==run.hash)fail('Temporärer Vertragssortierlauf wurde verändert.');
    }finally{await reader.cancel();reader.releaseLock();}
  }
  async function merge(a:Run,b:Run):Promise<Run>{
    async function* pairs(){const left=read(a)[Symbol.asyncIterator](),right=read(b)[Symbol.asyncIterator]();let x=await left.next(),y=await right.next(),last:Pair|undefined;
      try{while(!x.done||!y.done){let value:Pair;if(y.done||!x.done&&compare(x.value,y.value)<=0){value=x.value;x=await left.next();}else{value=y.value;y=await right.next();}if(!last||compare(last,value)!==0){yield value;last=value;}}}
      finally{await left.return?.(undefined);await right.return?.(undefined);}}
    const result=await write(pairs());await dir.removeEntry(a.name);await dir.removeEntry(b.name);return result;
  }
  async function insert(run:Run){let level=0;while(levels[level]){const other=levels[level]!;levels[level]=undefined;run=await merge(other,run);level++;}levels[level]=run;}
  async function flush(){if(!pending.length)return;pending.sort(compare);const rows=pending;pending=[];pendingBytes=0;
    async function* unique(){let last:Pair|undefined;for(const value of rows)if(!last||compare(last,value)!==0){yield value;last=value;}}
    await insert(await write(unique()));
  }
  return {
    async add(key:string,ordinal:number){if(!key||!Number.isSafeInteger(ordinal)||ordinal<0)fail('Ungültiger privater Vertragsschlüssel.');const bytes=encoder.encode(key).length+32;if(pending.length&&pendingBytes+bytes>budget)await flush();pending.push([key,ordinal]);pendingBytes+=bytes;},
    async *pairs(){await flush();let result:Run|undefined;for(const run of levels)if(run)result=result?await merge(result,run):run;if(result)yield* read(result);},
    async close(){await parent.removeEntry(name,{recursive:true});},
  };
}

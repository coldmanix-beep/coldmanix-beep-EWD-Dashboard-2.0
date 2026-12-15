// Node test adapter for the existing createContractPairSort contract.
// Sorted, deduplicated full-key runs; production integration reuses the existing sorter.
const fs=require('node:fs/promises'),{createReadStream}=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{createInterface}=require('node:readline');
const compare=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]-b[1];
async function createDiskSort(root,metrics,budget=1024*1024){
  const dir=await fs.mkdtemp(path.join(root,'sort-'));metrics.sorts++;
  let pending=[],bytes=0,serial=0,levels=[],closed=false;
  async function write(source){const name=path.join(dir,`run-${serial++}`),h=await fs.open(name,'wx'),digest=createHash('sha256');let out='',size=0;
    async function flush(){if(!out)return;const b=Buffer.from(out);await h.writeFile(b);digest.update(b);size+=b.length;out='';}
    try{for await(const pair of source){out+=JSON.stringify(pair)+'\n';if(out.length>=65536)await flush();}await flush();}
    finally{await h.close();}metrics.runs++;metrics.written+=size;return {name,bytes:size,hash:digest.digest('hex')};}
  async function* read(run){const stream=createReadStream(run.name,{highWaterMark:65536}),hash=createHash('sha256');let size=0,last;
    stream.on('data',chunk=>{hash.update(chunk);size+=chunk.length;});
    const lines=createInterface({input:stream,crlfDelay:Infinity});
    try{for await(const line of lines){const p=JSON.parse(line);if(!Array.isArray(p)||p.length!==2||typeof p[0]!=='string'||!Number.isSafeInteger(p[1])||p[1]<0||last&&compare(last,p)>=0)throw Error('test sort run invalid');last=p;yield p;}if(size!==run.bytes||hash.digest('hex')!==run.hash)throw Error('test sort checksum invalid');metrics.read+=size;}
    finally{lines.close();stream.destroy();}}
  async function merge(a,b){async function* pairs(){const l=read(a),r=read(b);let x=await l.next(),y=await r.next(),last;try{while(!x.done||!y.done){let p;if(y.done||!x.done&&compare(x.value,y.value)<=0){p=x.value;x=await l.next();}else{p=y.value;y=await r.next();}if(!last||compare(last,p)!==0){last=p;yield p;}}}finally{await l.return();await r.return();}}
    const result=await write(pairs());await fs.unlink(a.name);await fs.unlink(b.name);return result;}
  async function insert(run){let i=0;while(levels[i]){const other=levels[i];levels[i]=undefined;run=await merge(other,run);i++;}levels[i]=run;}
  async function flush(){if(!pending.length)return;pending.sort(compare);const rows=pending;pending=[];bytes=0;
    async function* unique(){let last;for(const p of rows)if(!last||compare(last,p)!==0){last=p;yield p;}}await insert(await write(unique()));}
  return {async add(key,value){if(closed)throw Error('closed');const n=Buffer.byteLength(key)+32;if(pending.length&&bytes+n>budget)await flush();pending.push([key,value]);bytes+=n;metrics.maxPending=Math.max(metrics.maxPending,bytes);},async *pairs(){await flush();let run;for(const r of levels)if(r)run=run?await merge(run,r):r;if(run)yield*read(run);},async close(){if(!closed){closed=true;await fs.rm(dir,{recursive:true,force:true});}}};
}
module.exports={createDiskSort};

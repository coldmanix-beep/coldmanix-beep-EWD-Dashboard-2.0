/** Alpha.3: exact, bounded private key reductions. No browser cache or public data.
 * Buckets use a hash only for routing, never as an identity. Full text keys are
 * compared. Scratch is disposable; a missing/changed part blocks completion. */
import { digest, fail, type FileReader, type FileWriter } from '../contracts';

export type ScratchHost = FileReader & {withScratch?<T>(run:(scratch:FileWriter)=>Promise<T>):Promise<T>};
export const hasScratch=(host:ScratchHost|undefined)=>typeof host?.withScratch==='function';
export async function inKeyScratch<T>(host:ScratchHost|undefined,run:(scratch?:FileWriter)=>Promise<T>,required=false):Promise<T>{
 if(host?.withScratch)return host.withScratch(run);
 if(required)return fail('Geschuetzter LW-Schluesselarbeitsordner fehlt. Keine Uebernahme grosser Datei.');
 return run();
}
const defaultBuckets=128, defaultBatch=12*1024*1024, defaultRetained=32*1024*1024;
export type KeyLimits={buckets?:number;batchChars?:number;retainedChars?:number;maxKeys?:number};
export function keyBucket(key:string,buckets=defaultBuckets){let h=2166136261;for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);return (h>>>0)%buckets;}
type Part={name:string;hash:string;rows:number};
/** Scratch-capable reduction, with a deliberately small in-memory fallback for tests and small callers. */
export class KeyBuckets<V> {
 private readonly buckets:number;private readonly batchChars:number;private readonly retainedChars:number;private readonly maxKeys:number;
 private readonly pending:string[][];private readonly parts:Part[][];private chars=0;private records=0;private finished=false;
 constructor(private readonly scratch?:FileWriter,private readonly signal?:AbortSignal,limits:KeyLimits={}){
  this.buckets=limits.buckets??defaultBuckets;this.batchChars=limits.batchChars??defaultBatch;this.retainedChars=limits.retainedChars??defaultRetained;this.maxKeys=limits.maxKeys??120000;
  if(![this.buckets,this.batchChars,this.retainedChars,this.maxKeys].every(n=>Number.isSafeInteger(n)&&n>0)||this.buckets>1024)fail('Ungueltige LW-Schluesselgrenze.');
  this.pending=Array.from({length:this.buckets},()=>[]);this.parts=Array.from({length:this.buckets},()=>[]);
 }
 add(key:string,value:V):void|Promise<void>{
  this.signal?.throwIfAborted();if(this.finished||typeof key!=='string'||!key)fail('LW-Schluesselarbeitsfolge ungueltig.');
  const encoded=JSON.stringify([key,value]);if(encoded.length>this.batchChars)fail('LW-Schluesseldatensatz zu gross.');
  this.pending[keyBucket(key,this.buckets)].push(encoded);this.chars+=encoded.length+1;this.records++;
  if(this.chars>=this.batchChars||this.records>=120000){if(!this.scratch)fail('LW-Schluesselarbeitsordner fuer diese Datenmenge erforderlich.');return this.flush();}
 }
 private async flush(){
  if(!this.scratch)return;
  for(let b=0;b<this.buckets;b++){
   this.signal?.throwIfAborted();const rows=this.pending[b];if(!rows.length)continue;
   const name='keys-'+String(b).padStart(4,'0')+'-'+String(this.parts[b].length).padStart(7,'0')+'.json',text='['+rows.join(',')+']';
   const hash=await digest(text);await this.scratch.create(name,text);this.parts[b].push({name,hash,rows:rows.length});this.pending[b]=[];
  }
  this.chars=0;this.records=0;
 }
 async reduce<R>(merge:(old:R|undefined,value:V,key:string)=>R,emit:(key:string,value:R)=>void,progress?:(done:number,total:number)=>void){
  if(this.finished)fail('LW-Schluesselarbeitsfolge bereits abgeschlossen.');this.finished=true;await this.flush();
  for(let b=0;b<this.buckets;b++){
   this.signal?.throwIfAborted();const values=new Map<string,{value:R;cost:number}>();let retained=0;
   const add=(record:unknown)=>{
    if(!Array.isArray(record)||record.length!==2||typeof record[0]!=='string'||!record[0]||keyBucket(record[0],this.buckets)!==b)fail('LW-Schluesselteilstruktur ungueltig.');
    const [key,v]=record;const old=values.get(key),value=merge(old?.value,v as V,key),cost=key.length+JSON.stringify(value).length+64;
    retained+=cost-(old?.cost??0);if(retained>this.retainedChars||(!old&&values.size>=this.maxKeys))fail('LW-Schluesselpartition ueberschreitet Schutzgrenze; keine verkuerzte Uebernahme.');
    values.set(key,{value,cost});
   };
   for(const p of this.parts[b]){
    this.signal?.throwIfAborted();const text=await this.scratch!.read(p.name);if(await digest(text)!==p.hash)fail('LW-Schluesselteil wurde veraendert.');const rows:unknown=JSON.parse(text);if(!Array.isArray(rows)||rows.length!==p.rows)fail('LW-Schluesselteil unvollstaendig.');for(const row of rows)add(row);
   }
   for(const row of this.pending[b])add(JSON.parse(row));this.pending[b]=[];
   for(const [key,item] of values)emit(key,item.value);
   progress?.(b+1,this.buckets);
  }
 }
}
export async function exactParents(keys:KeyBuckets<string>,progress?:(done:number,total:number)=>void){
 let count=0,conflicts=0;
 await keys.reduce((old:{signature:string;conflict:boolean}|undefined,signature)=>{if(typeof signature!=='string')return fail('LW-Schluesselsignatur ungueltig.');return old?{signature:old.signature,conflict:old.conflict||old.signature!==signature}:{signature,conflict:false};},(_,value)=>{count++;if(value.conflict)conflicts++;},progress);
 return{count,conflicts};
}

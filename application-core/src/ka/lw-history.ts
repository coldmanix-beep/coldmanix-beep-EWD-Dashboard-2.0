/** Alpha.3: source-scoped observation register; no deletion inferred from an absent key.
 * Original normalized manifests remain authoritative. Derived summaries are immutable
 * and bound to the exact ordered manifest set. No history leaves private storage. */
import { digest, fail, isRecord, type FileReader, type FileWriter } from '../contracts';
import { calendarDate, lwProfiles } from '../export-contract';
import { lwBaseRegistry, lwBaseRows, type LwBaseRow } from './lw-base';
import { inKeyScratch, KeyBuckets } from './lw-key-buckets';
import { seal, unseal } from './ledger';
import type { Progress } from './schema';
export const historySummaryPattern=/^ka-lw-history-(LW_00[23567])-([a-f0-9]{64})\.json$/;
type Entry=Awaited<ReturnType<typeof lwBaseRegistry>>['entries'][number];
type SourceEntries={source:string;entries:Entry[];fingerprint:string;name:string};
export type LwHistorySummary={schema:'ewd-lw-history-1';source:string;fingerprint:string;strategy:'SNAPSHOT'|'DELTA_UPSERT';coverage:'NOT_PROVEN';firstObservation:string;lastObservation:string;deliveries:number;baseDeliveries:number;regularDeliveries:number;parentObservations:number;historicalParents:number;currentParents:number;currentRelations:Record<string,number>;relationObservations:Record<string,number>;parentStatusChanges:number;parentStatusUnchanged:number;parentStatusNotComparable:number;creationConflicts:number;createdMonths:Record<string,number>};
const headStatus:Record<string,string>={LW_002:'FXPROZESSSTATUSID',LW_003:'FXPROZESSSTATUSID',LW_005:'CRM_STATUS_ID',LW_006:'CRM_STATUSID',LW_007:'EINGANG_PROZESSSTATUSID'};
function parentStatus(row:LwBaseRow,source:string){return row.statuses[headStatus[source]]?.id??null;}
const edgeKey=(row:LwBaseRow,role:string)=>{const e=row.relations[role];return JSON.stringify([role,row.parent,e.outgoing,e.id]);};
const sorted=(entries:Entry[])=>[...entries].sort((a,b)=>a.manifest.asOf.localeCompare(b.manifest.asOf)||a.receipt.id.localeCompare(b.receipt.id));
async function groups(reg:Awaited<ReturnType<typeof lwBaseRegistry>>):Promise<SourceEntries[]>{
 const out:SourceEntries[]=[];
 for(const p of lwProfiles){const entries=sorted(reg.entries.filter(e=>e.manifest.source===p.id));if(!entries.length)continue;
 const fingerprint=await digest(JSON.stringify(entries.map(e=>[e.receipt.preview.role,e.manifest])));out.push({source:p.id,entries,fingerprint,name:'ka-lw-history-'+p.id+'-'+fingerprint+'.json'});}
 return out;
}
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
function expected(g:SourceEntries){const p=lwProfiles.find(p=>p.id===g.source)!;const relationObservations=Object.fromEntries(Object.keys(p.relations).map(role=>[role,g.entries.reduce((n,e)=>n+(e.manifest.relations[role]??0),0)]));return{p,relationObservations,parentObservations:g.entries.reduce((n,e)=>n+e.manifest.parents,0),baseDeliveries:g.entries.filter(e=>e.receipt.preview.role==='BASE').length,firstObservation:g.entries[0].manifest.asOf,lastObservation:g.entries.at(-1)!.manifest.asOf};}
function checked(g:SourceEntries,v:unknown):LwHistorySummary{
 const e=expected(g);if(!isRecord(v)||v.schema!=='ewd-lw-history-1'||v.source!==g.source||v.fingerprint!==g.fingerprint||v.strategy!==e.p.mode||v.coverage!=='NOT_PROVEN'||v.firstObservation!==e.firstObservation||v.lastObservation!==e.lastObservation||v.deliveries!==g.entries.length||v.baseDeliveries!==e.baseDeliveries||v.regularDeliveries!==g.entries.length-e.baseDeliveries||v.parentObservations!==e.parentObservations||!isRecord(v.currentRelations)||!isRecord(v.relationObservations)||JSON.stringify(v.relationObservations)!==JSON.stringify(e.relationObservations)||!isRecord(v.createdMonths))return fail('LW-Historienbeleg stimmt nicht mit Lieferstaenden ueberein.');
 const s=v as unknown as LwHistorySummary;
 if(![s.historicalParents,s.currentParents,s.parentStatusChanges,s.parentStatusUnchanged,s.parentStatusNotComparable,s.creationConflicts].every(count)||s.historicalParents>s.parentObservations||s.currentParents>s.historicalParents||s.creationConflicts>s.historicalParents||s.parentStatusChanges+s.parentStatusUnchanged+s.parentStatusNotComparable!==s.parentObservations-s.historicalParents||Object.keys(s.currentRelations).length!==Object.keys(e.relationObservations).length||Object.entries(e.relationObservations).some(([k,n])=>!count(s.currentRelations[k])||s.currentRelations[k]>n)||Object.entries(s.createdMonths).some(([k,n])=>k!=='unknown'&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)||!count(n))||Object.values(s.createdMonths).reduce((a,b)=>a+b,0)!==s.currentParents)return fail('LW-Historienkontrollmengen sind ungueltig.');
 if(s.strategy==='SNAPSHOT'&&s.currentParents!==g.entries.at(-1)!.manifest.parents||s.strategy==='DELTA_UPSERT'&&s.currentParents!==s.historicalParents)return fail('LW-Historie: aktuelle Sicht ungueltig.');
 return s;
}
export async function readLwHistory(folder:FileReader,reg?:Awaited<ReturnType<typeof lwBaseRegistry>>){
 const state=reg??await lwBaseRegistry(folder),names=new Set(await folder.names()),summaries=new Map<string,LwHistorySummary>(),files:string[]=[];
 for(const g of await groups(state))if(names.has(g.name)){summaries.set(g.source,checked(g,await unseal(await folder.read(g.name))));files.push(g.name);}
 return{summaries,files};
}
type Observation={kind:'parent';day:string;status:string|null;created:string|null}|{kind:'edge';day:string;role:string};
type ParentState={kind:'parent';last:string;observations:number;status:string|null;created:string|null;firstCreated:string|null;conflict:boolean;changed:number;unchanged:number;notComparable:number};
type EdgeState={kind:'edge';last:string;observations:number;role:string};
type State=ParentState|EdgeState;
function merge(old:State|undefined,v:Observation):State{
 if(!old)return v.kind==='edge'?{kind:'edge',last:v.day,observations:1,role:v.role}:{kind:'parent',last:v.day,observations:1,status:v.status,created:v.created,firstCreated:v.created,conflict:false,changed:0,unchanged:0,notComparable:0};
 if(old.kind!==v.kind||v.day<old.last)return fail('LW-Historienreihenfolge ungueltig.');
 if(old.kind==='edge'&&v.kind==='edge'){if(old.role!==v.role)fail('LW-Historienrolle ungueltig.');if(old.last!==v.day){old.observations++;old.last=v.day;}return old;}
 if(old.kind!=='parent'||v.kind!=='parent')return fail('LW-Historienidentitaet ungueltig.');
 if(v.day===old.last){if(v.status!==old.status||v.created!==old.created)fail('LW-Historie: widerspruechlicher Kopf innerhalb einer Lieferung.');return old;}
 if(!old.status||!v.status)old.notComparable++;else if(old.status===v.status)old.unchanged++;else old.changed++;
 if(old.firstCreated&&v.created&&old.firstCreated!==v.created)old.conflict=true;if(!old.firstCreated&&v.created)old.firstCreated=v.created;
 old.observations++;old.last=v.day;old.status=v.status;old.created=v.created;return old;
}
async function build(folder:FileWriter,g:SourceEntries,signal?:AbortSignal,progress:Progress=()=>{}){
 const e=expected(g);const run=async(scratch?:FileWriter)=>{
 const keys=new KeyBuckets<Observation>(scratch,signal);let done=0;const total=g.entries.reduce((n,x)=>n+x.manifest.rows,0);
 for(const {manifest:m} of g.entries)for await(const row of lwBaseRows(folder,m,signal)){
  const created=row.dates.created?.state==='valid'?row.dates.created.value:null;
  const p=keys.add('P:'+row.parent,{kind:'parent',day:m.asOf,status:parentStatus(row,m.source),created});if(p)await p;
  for(const [role,edge]of Object.entries(row.relations))if(edge.state==='valid'){const p=keys.add('R:'+edgeKey(row,role),{kind:'edge',role,day:m.asOf});if(p)await p;}
  if(++done%512===0)progress('LW-Historie nach Schluessel und Anlagezeitraum lesen',done,total);
 }
 const s:LwHistorySummary={schema:'ewd-lw-history-1',source:g.source,fingerprint:g.fingerprint,strategy:e.p.mode,coverage:'NOT_PROVEN',firstObservation:e.firstObservation,lastObservation:e.lastObservation,deliveries:g.entries.length,baseDeliveries:e.baseDeliveries,regularDeliveries:g.entries.length-e.baseDeliveries,parentObservations:0,historicalParents:0,currentParents:0,currentRelations:Object.fromEntries(Object.keys(e.relationObservations).map(k=>[k,0])),relationObservations:Object.fromEntries(Object.keys(e.relationObservations).map(k=>[k,0])),parentStatusChanges:0,parentStatusUnchanged:0,parentStatusNotComparable:0,creationConflicts:0,createdMonths:{}};
 await keys.reduce<State>(merge,(_,v)=>{const current=e.p.mode==='DELTA_UPSERT'||v.last===e.lastObservation;
  if(v.kind==='edge'){s.relationObservations[v.role]+=v.observations;if(current)s.currentRelations[v.role]++;return;}
  s.historicalParents++;s.parentObservations+=v.observations;s.parentStatusChanges+=v.changed;s.parentStatusUnchanged+=v.unchanged;s.parentStatusNotComparable+=v.notComparable;if(v.conflict)s.creationConflicts++;
  if(current){s.currentParents++;const month=v.conflict||!v.created?'unknown':v.created.slice(0,7);s.createdMonths[month]=(s.createdMonths[month]??0)+1;}
 },(n,total)=>progress('LW-Historie: ueberlappende Schluessel zusammenfuehren',n,total));
 s.createdMonths=Object.fromEntries(Object.entries(s.createdMonths).sort(([a],[b])=>a.localeCompare(b)));return checked(g,s);
 };
 return inKeyScratch(folder,run,g.entries.reduce((n,x)=>n+x.manifest.rows,0)>=10000);
}
/** Compute once per immutable manifest set. Earlier derived summaries remain private,
 * are not used by current views, and need not be backed up. */
export async function refreshLwHistory(folder:FileWriter,signal?:AbortSignal,progress:Progress=()=>{},sources?:ReadonlySet<string>){
 const reg=await lwBaseRegistry(folder),before=await readLwHistory(folder,reg),all=await groups(reg);
 for(const g of all){if(sources&&!sources.has(g.source)||before.summaries.has(g.source))continue;signal?.throwIfAborted();
  const s=await build(folder,g,signal,progress);const next=(await groups(await lwBaseRegistry(folder))).find(x=>x.source===g.source);if(next?.fingerprint!==g.fingerprint)fail('LW-Historie waehrend Berechnung geaendert.');
  signal?.throwIfAborted();const text=await seal(s);await folder.create(g.name,text);if(await folder.read(g.name)!==text)fail('LW-Historienbeleg nicht bestaetigt.');
 }
 return readLwHistory(folder);
}
/** Private streaming observations for later consumers. No first-row selection,
 * no cross-source identity joins, no synthetic event dates. */
export type LwParentObservation={source:string;asOf:string;role:'BASE'|'REGULAR';referenceVersion:string|null;stageId:string;row:LwBaseRow};
export async function* lwParentHistory(folder:FileReader,source:string,parent:string,asOf?:string,signal?:AbortSignal):AsyncGenerator<LwParentObservation,void,unknown>{
 if(!lwProfiles.some(p=>p.id===source)||!/^\d{1,64}$/.test(parent)||asOf!==undefined&&!calendarDate(asOf))fail('LW-Historienabfrage ungueltig.');
 const reg=await lwBaseRegistry(folder);for(const {manifest:m,receipt:r}of sorted(reg.entries.filter(e=>e.manifest.source===source&&(!asOf||e.manifest.asOf<=asOf))))for await(const row of lwBaseRows(folder,m,signal))if(row.parent===parent)yield{source,asOf:m.asOf,role:r.preview.role,referenceVersion:m.referenceVersion,stageId:r.id,row};
}
/** Latest known parent observation and separate latest observations of each valid
 * edge. Snapshot absence is only absence in latest snapshot, never completion.
 * The result is deliberately bounded for an individual parent. */
export async function lwCurrentParent(folder:FileReader,source:string,parent:string,asOf?:string,signal?:AbortSignal){
 const reg=await lwBaseRegistry(folder),p=lwProfiles.find(p=>p.id===source);if(!p)fail('LW-Quelle ungueltig.');
 type ObservationRow=LwParentObservation;
 const latest=sorted(reg.entries.filter(e=>e.manifest.source===source&&(!asOf||e.manifest.asOf<=asOf))).at(-1)?.manifest.asOf;
 let day:string|null=null,head:ObservationRow[]=[];const edges=new Map<string,ObservationRow[]>();let chars=0;
 for await(const o of lwParentHistory(folder,source,parent,asOf,signal)){
  if(p.mode==='SNAPSHOT'&&o.asOf!==latest)continue;
  if(day!==o.asOf){day=o.asOf;head=[];}head.push(o);chars+=JSON.stringify(o).length;
  for(const [role,edge]of Object.entries(o.row.relations))if(edge.state==='valid'){const k=edgeKey(o.row,role);let rows=edges.get(k);if(!rows||rows[0].asOf!==o.asOf){rows=[];edges.set(k,rows);}rows.push(o);}
  if(chars>16*1024*1024||edges.size>100000)fail('LW-Einzelfall ueberschreitet Abfragegrenze; Beobachtungsstream verwenden.');
 }
 return{source,parent,asOf:day,head,edges:[...edges.values()]};
}

/** P5A alpha.2, private BASE activation. Reuses the shared LW audit, scanner,
 * original parts, native reference and sealed immutable storage. No viewer data.
 * A sealed manifest is the only activation marker. Earlier BASEs remain intact;
 * an interrupted attempt has only unreferenced parts and cannot become active. */
import { digest, fail, hasKeys, isHash, isId, isRecord, newId, type FileReader, type FileWriter } from '../contracts';
import { calendarDate, lwProfiles, nativeLwContract } from '../export-contract';
import type { LwProfile, LwRevision } from '../lw-import-profiles';
import { auditLwStream, type LwPreview } from './lw-preview';
import { readLwStageOriginal, lwStageRegistry, verifyLwStage, type LwStageReceipt } from './lw-stage';
import { localDate, type Progress } from './schema';
import { resolveStatus, readRef, type StatusRow } from './ref001';
import { seal, unseal } from './ledger';
import { KeyBuckets, exactParents, inKeyScratch, type ScratchHost } from './lw-key-buckets';
import type { CsvEncoding } from '../csv-encoding';

export const lwBaseManifestPattern=/^ka-lw-base-([a-f0-9]{32})\.json$/;
export const lwBasePartPattern=/^ka-lw-base-part-([a-f0-9]{32})-(\d{6})\.json$/;
const manifestName=(stageId:string)=>'ka-lw-base-'+stageId+'.json';
const partName=(attempt:string,i:number)=>'ka-lw-base-part-'+attempt+'-'+String(i).padStart(6,'0')+'.json';
const idPattern=/^\d{1,64}$/;
const validCount=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
// Schema 1 stays readable: role is already bound to the verified original receipt.
const supportedSources=new Set(['LW_002','LW_003','LW_005','LW_006','LW_007']);
export const isLwBaseEligible=(r:LwStageReceipt)=>supportedSources.has(r.preview.source)&&['BASE','REGULAR'].includes(r.preview.role);
const responseParent:Record<string,string>={cancellation_response:'KUENDIGUNG_ID',registration_response:'ANMELDUNG_ID'};
const rowLimit=512, charLimit=1024*1024; // max ~2 MiB of UTF-16 JSON text per part before sealing; huge single field is guarded below.
const largeRowLimit=4*1024*1024;

type Scalar={state:'not-collected'|'missing'|'invalid'|'valid'|'possible-placeholder';value:string|null};
export type LwBaseRow={ordinal:number;parent:string;raw:string[];dates:Record<string,Scalar>;statuses:Record<string,{id:string|null;state:string}>;relations:Record<string,{id:string|null;outgoing:string|null;state:string}>;decimals:Record<string,Scalar>;flags:Record<string,Scalar>;geo:{plz:string|null;ort:string|null;state:string};scope:string|null};
export type LwBaseManifest={schema:'ewd-lw-base-1';stageId:string;attempt:string;activatedAt:string;source:string;asOf:string;sourceHash:string;sourceRevision:number;referenceVersion:string|null;rows:number;parents:number;relations:Record<string,number>;parts:{rows:number;first:number;sha256:string}[];coverage:'NOT_PROVEN'};
function asWriter(folder:FileReader):FileWriter{return {names:()=>folder.names(),read:n=>folder.read(n),async create(){fail('Nur Lesezugriff.');}};}
function scalar(raw:string|null, convert:(v:string)=>string|null, sentinel=false):Scalar{
 if(raw===null)return{state:'not-collected',value:null};if(!raw)return{state:'missing',value:null};const v=convert(raw);return v===null?{state:'invalid',value:null}:{state:sentinel&&v.startsWith('4999-')?'possible-placeholder':'valid',value:v};
}
const decimal=(v:string)=>/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,12})?$/.test(v)?v.replaceAll('.','').replace(',','.').replace(/^\+/,''):null;
const germanDate=(v:string)=>calendarDate(v)?v:localDate(v);
function normalizer(profile:LwProfile,revision:LwRevision,index?:Map<string,StatusRow>){
 const pos=new Map(revision.columns.map((c,i)=>[c,i]));
 const dates=nativeLwContract(profile,revision).dateRoles;
 // Only explicitly declared flag rules; raw values remain for future rules.
 const flagFields=profile.id==='LW_005'?['ALTLIEFKUENDIGUNG']:profile.id==='LW_007'?['IST_KUENDIGUNG']:[];
 const decimalFields=revision.columns.filter(c=>/_(?:STD|TAGE)$/.test(c));
 return (raw:string[],ordinal:number):LwBaseRow=>{
  if(raw.length!==revision.columns.length||!raw.every(v=>typeof v==='string'))fail('LW-Normalpartition: Feldstruktur stimmt nicht.');
  const at=(f:string)=>pos.has(f)?raw[pos.get(f)!].trim():null;
  const parent=at(profile.key);if(!parent||!idPattern.test(parent))return fail('LW-Normalpartition: Hauptschlüssel ungültig.');
  const time=Object.fromEntries(Object.entries(dates).map(([role,field])=>[role,scalar(at(field),germanDate,role!=='created')]));
  const statuses=Object.fromEntries(profile.statusFields.map(field=>{const id=at(field);const state=id===null?'nicht-erhoben':!id?'fehlt':!index?'ohne-referenz':resolveStatus(index,id,field==='FXPROZESSSTATUSID'?at('FXPROZESSID')??'':'',field==='FXPROZESSSTATUSID'?at('FXPROZESSGRUPPENID')??'':'').state;return[field,{id:id||null,state}];}));
  const relations=Object.fromEntries(Object.entries(profile.relations).map(([role,field])=>{
    const id=at(field),out= responseParent[role]??(profile.id==='LW_006'&&role==='response'?'KUENDIGUNG_ID':null),outgoing=out?at(out):null;
    return[role,{id:id||null,outgoing:outgoing||null,state:id===null?'not-collected':!id?'missing':!idPattern.test(id)?'invalid':out&&(!outgoing||!idPattern.test(outgoing))?'invalid-outgoing':'valid'}];
  }));
  const decimals=Object.fromEntries(decimalFields.map(f=>[f,scalar(at(f),decimal)]));
  const flags=Object.fromEntries(flagFields.map(f=>[f,scalar(at(f),v=>f==='ALTLIEFKUENDIGUNG'?v==='-1'?'1':v==='0'?'0':null:v==='1'||v==='0'?v:null)]));
  const plz=at('LIEFERSTELLE_PLZ'),ort=at('LIEFERSTELLE_ORT');
  const geo={plz:plz||null,ort:ort||null,state:plz===null||ort===null?'not-collected':!plz&&!ort?'missing':plz&&/^\d{5}$/.test(plz)&&ort?'candidate':'invalid'};
  return{ordinal,parent,raw,dates:time,statuses,relations,decimals,flags,geo,scope:profile.id==='LW_006'?at('CRM_KATEGORIE')?.toUpperCase()||null:profile.id==='LW_007'?at('IST_KUENDIGUNG'):null};
 };
}
function relationTotals(p:LwPreview){return Object.fromEntries(p.relations.map(r=>[r.role,r.links]));}
function same(a:unknown,b:unknown){return JSON.stringify(a)===JSON.stringify(b);}
function checkManifest(name:string,v:unknown,r:LwStageReceipt):LwBaseManifest{
 const p=r.preview;
 if(!isLwBaseEligible(r)||!isRecord(v)||!hasKeys(v,['schema','stageId','attempt','activatedAt','source','asOf','sourceHash','sourceRevision','referenceVersion','rows','parents','relations','parts','coverage'])||v.schema!=='ewd-lw-base-1'||v.stageId!==r.id||manifestName(r.id)!==name||!isId(v.attempt)||typeof v.activatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v.activatedAt)||v.source!==p.source||v.asOf!==p.asOf||v.sourceHash!==p.sha256||v.sourceRevision!==p.revision||v.referenceVersion!==p.referenceVersion||v.coverage!=='NOT_PROVEN'||v.rows!==p.readRows||v.parents!==p.distinctParents||!same(v.relations,relationTotals(p))||!Array.isArray(v.parts)||v.parts.length>p.readRows)fail('LW-BASE-Abschlussbeleg stimmt nicht mit der privaten Originalbereitstellung überein.');
 let rows=0;
 for(const part of v.parts){if(!isRecord(part)||!hasKeys(part,['rows','first','sha256'])||!validCount(part.rows)||part.rows<1||part.rows>rowLimit||part.first!==rows+1||!isHash(part.sha256))fail('LW-BASE-Teilbeleg ungültig.');rows+=part.rows;}
 if(rows!==p.readRows)fail('LW-BASE-Mengenabgleich fehlgeschlagen.');
 return v as unknown as LwBaseManifest;
}
export async function lwBaseRegistry(folder:FileReader){
 const staged=await lwStageRegistry(folder),names=(await folder.names()).sort(),nameSet=new Set(names),stageById=new Map(staged.receipts.map(r=>[r.id,r])),files=new Set<string>(),attempts=new Set<string>(),entries:{manifest:LwBaseManifest;receipt:LwStageReceipt}[]=[];
 for(const name of names.filter(n=>lwBaseManifestPattern.test(n))){
  const id=lwBaseManifestPattern.exec(name)![1],receipt=stageById.get(id);if(!receipt)return fail('LW-BASE ohne Originalbeleg. Keine Aktivierung.');
  const manifest=checkManifest(name,await unseal(await folder.read(name)),receipt);
  if(attempts.has(manifest.attempt))fail('LW-BASE verwendet widersprüchliche Teilidentitäten.');attempts.add(manifest.attempt);files.add(name);
  for(let i=0;i<manifest.parts.length;i++){const part=partName(manifest.attempt,i);if(!nameSet.has(part))fail('Bestätigter LW-BASE-Teil fehlt.');files.add(part);}
  entries.push({manifest,receipt});
 }
 // Latest observation is NOT the complete current register of a DELTA source.
 const active=new Map<string,LwBaseManifest>(),base=new Map<string,LwBaseManifest>();
 for(const {manifest:m,receipt:r} of entries){if(!active.has(m.source)||active.get(m.source)!.asOf<m.asOf)active.set(m.source,m);if(r.preview.role==='BASE'&&(!base.has(m.source)||base.get(m.source)!.asOf<m.asOf))base.set(m.source,m);}
 return{entries,active,base,files:[...files].sort(),orphanParts:names.filter(n=>lwBasePartPattern.test(n)&&!files.has(n)).length,staged};
}
async function readNormalizedPart(folder:FileReader,m:LwBaseManifest,i:number):Promise<LwBaseRow[]>{
 const d=m.parts[i],text=await folder.read(partName(m.attempt,i));if(await digest(text)!==d.sha256)fail('LW-BASE-Teil wurde verändert.');
 const part=await unseal(text);
 if(!isRecord(part)||!hasKeys(part,['schema','attempt','index','rows'])||part.schema!=='ewd-lw-base-part-1'||part.attempt!==m.attempt||part.index!==i||!Array.isArray(part.rows)||part.rows.length!==d.rows)fail('LW-BASE-Teilstruktur ungültig.');
 return part.rows as LwBaseRow[];
}
function profileFor(r:LwStageReceipt){const profile=lwProfiles.find(p=>p.id===r.preview.source),revision=profile?.revisions.find(v=>v.revision===r.preview.revision);if(!profile||!revision)return fail('LW-BASE: unbekannte Profilrevision.');return{profile,revision};}
/** Iterates normalized data without loading a whole source; verify first when used
 * for archive/backup. Private consumers only; never export raw rows to a viewer. */
export async function* lwBaseRows(folder:FileReader,m:LwBaseManifest,signal?:AbortSignal):AsyncGenerator<LwBaseRow>{
 for(let i=0;i<m.parts.length;i++){signal?.throwIfAborted();for(const row of await readNormalizedPart(folder,m,i)){signal?.throwIfAborted();yield row;}}
}
async function verifyParts(folder:FileReader,r:LwStageReceipt,m:LwBaseManifest,signal?:AbortSignal,scratchOwner:ScratchHost=folder,progress:Progress=()=>{}){
 const run=async(scratch?:FileWriter)=>{
 checkManifest(manifestName(r.id),m,r);const {profile,revision}=profileFor(r),ref=r.preview.referenceVersion?await readRef(asWriter(folder),r.preview.referenceVersion):undefined,normalize=normalizer(profile,revision,ref?.index);
 let count=0;const parents=new Set<string>(),external=m.source==='LW_003'?new KeyBuckets<string>(scratch,signal):undefined,links=Object.fromEntries(Object.keys(profile.relations).map(role=>[role,new Set<string>()]));
 for await(const row of lwBaseRows(folder,m,signal)){
  if(!isRecord(row)||!Array.isArray(row.raw)||!same(row,normalize(row.raw,++count)))fail('LW-BASE-Normalisierung oder Reihenfolge stimmt nicht.');
  if(external){const pending=external.add(row.parent,'');if(pending)await pending;}else parents.add(row.parent);for(const [role,edge] of Object.entries(row.relations))if(edge.state==='valid')links[role].add(JSON.stringify([row.parent,edge.outgoing,edge.id]));
  if(count%512===0||count===m.rows)progress('LW-Normalpartitionen ruecklesen und verifizieren',count,m.rows);
 }
 const distinct=external?(await exactParents(external,(n,total)=>progress('LW-Schluesselkontrolle der Normalpartitionen',n,total))).count:parents.size;
 if(count!==m.rows||distinct!==m.parents||!same(Object.fromEntries(Object.entries(links).map(([role,set])=>[role,set.size])),m.relations))fail('LW-BASE-Kontrollmengen stimmen nicht.');
 signal?.throwIfAborted();
 };
 if(m.source==='LW_003')await inKeyScratch(scratchOwner,run,r.preview.bytes>8*1024*1024||m.rows>=50000);else await run();
}
export async function verifyLwBase(folder:FileReader,r:LwStageReceipt,m:LwBaseManifest,signal?:AbortSignal,scratchOwner:ScratchHost=folder,progress:Progress=()=>{}){
 const saved=checkManifest(manifestName(r.id),await unseal(await folder.read(manifestName(r.id))),r);if(!same(saved,m))fail('LW-BASE-Abschlussbeleg wurde geändert.');
 await verifyLwStage(folder,r,signal,progress);await verifyParts(folder,r,m,signal,scratchOwner,progress);
}
export async function activateLwBase(folder:FileWriter,receipt:LwStageReceipt,signal?:AbortSignal,progress:Progress=()=>{}){
 if(!isLwBaseEligible(receipt))return fail('Diese LW-Lieferung ist nicht fuer die Historisierung registriert.');
 signal?.throwIfAborted();
 const before=await lwBaseRegistry(folder),r=before.staged.receipts.find(r=>r.id===receipt.id);
 if(!r||!same(r,receipt))return fail('Privater Originalbeleg wurde geändert.');
 const prior=before.entries.find(e=>e.manifest.stageId===r.id);
 if(prior){await verifyLwBase(folder,r,prior.manifest,signal,folder,progress);return{state:'duplicate' as const,manifest:prior.manifest};}
 const p=r.preview;
 // No arbitrary winner for conflicting parent records or invalid edge keys.
 if(p.conflictingParents||p.relations.some(x=>x.invalidIdRows||x.missingParentRows))fail('LW-BASE enthält widersprüchliche Kopffelder oder ungültige Beziehungen. Private Bereitstellung bleibt erhalten.');
 if(!['UTF-8','UTF-8 mit BOM','Windows-1252'].includes(p.encoding))fail('LW-Original: unbekannter Zeichensatz.');
 const encoding=p.encoding as CsvEncoding,ref=p.referenceVersion?await readRef(folder,p.referenceVersion):undefined;
 const {profile,revision}=profileFor(r),normalize=normalizer(profile,revision,ref?.index);
 const m:LwBaseManifest={schema:'ewd-lw-base-1',stageId:r.id,attempt:newId(),activatedAt:new Date().toISOString(),source:p.source,asOf:p.asOf,sourceHash:p.sha256,sourceRevision:p.revision,referenceVersion:p.referenceVersion,rows:p.readRows,parents:p.distinctParents,relations:relationTotals(p),parts:[],coverage:'NOT_PROVEN'};
 let rows:LwBaseRow[]=[],chars=0,ordinal=0,read=0;
 const flush=async()=>{
  if(!rows.length)return;signal?.throwIfAborted();const i=m.parts.length,name=partName(m.attempt,i),text=await seal({schema:'ewd-lw-base-part-1',attempt:m.attempt,index:i,rows});
  await folder.create(name,text);const stored=await folder.read(name);if(stored!==text)fail('LW-BASE-Normalpartition konnte nicht bestätigt werden.');
  m.parts.push({rows:rows.length,first:rows[0].ordinal,sha256:await digest(text)});rows=[];chars=0;progress('LW-BASE-Partitionen schreiben und rücklesen',ordinal,p.readRows);signal?.throwIfAborted();
 };
 const auditRun=(scratch?:FileWriter)=>auditLwStream(r.originalName,p.bytes,ref?{version:ref.file,rows:ref.rows}:undefined,async consume=>{
  const decoder=new TextDecoder(encoding==='Windows-1252'?'windows-1252':'utf-8',{fatal:true});
  for await(const bytes of readLwStageOriginal(folder,r,signal)){read+=bytes.length;const text=decoder.decode(bytes,{stream:true});await consume(text);progress('LW-Originalteile normalisieren',read,p.bytes);}
  await consume(decoder.decode());return {encoding,bytes:read,sha256:p.sha256};
 },async(_profile,matched,fields)=>{
  signal?.throwIfAborted();if(matched.revision!==revision.revision)fail('LW-BASE: Schemaversion geändert.');
  const row=normalize(fields,++ordinal),size=JSON.stringify(row).length;
  if(size>largeRowLimit)fail('LW-BASE: einzelne normalisierte Zeile überschreitet Schutzgrenze.');
  if(rows.length&&(rows.length>=rowLimit||chars+size>charLimit))await flush();rows.push(row);chars+=size;
 },scratch,signal,(done,total)=>progress('LW-Schluesselpartitionen abgleichen',done,total));
 const audit=p.source==='LW_003'?await inKeyScratch(folder,auditRun,p.bytes>8*1024*1024||p.readRows>=50000):await auditRun();
 await flush();
 // Reuse the exact audit from Alpha.1; all structural and status/geo totals must match.
 if(!same(audit,p))fail('LW-BASE: Kontrollwerte stimmen nicht mit der verifizierten Originalprüfung überein.');
 await verifyParts(folder,r,m,signal,folder,progress);
 const after=await lwBaseRegistry(folder);
 if(!same(before.entries,after.entries)||!same(before.staged.receipts,after.staged.receipts))fail('LW-Datenstand während Aktivierung geändert. Erneut prüfen.');
 signal?.throwIfAborted();const name=manifestName(r.id),sealed=await seal(m);await folder.create(name,sealed);
 if(await folder.read(name)!==sealed)fail('LW-BASE-Aktivierungsbeleg nicht bestätigt.');
 await lwBaseRegistry(folder);return{state:'activated' as const,manifest:m};
}

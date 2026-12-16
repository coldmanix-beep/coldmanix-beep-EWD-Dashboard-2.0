/** P5A alpha.1: private, immutable staging in the existing workspace.
 * Nothing here is an active KPI partition, an archive deletion or a release.
 * The final sealed receipt is written only after all original-byte parts read back.
 */
import { digest, fail, hasKeys, isHash, isId, isRecord, newId, type FileReader, type FileWriter } from '../contracts';
import { identifyExport, lwProfiles, lwStagingCatalog } from '../export-contract';
import { CsvSha256 } from '../csv-sha256';
import { seal, unseal } from './ledger';
import { readRef, refPattern } from './ref001';
import type { LwPreview } from './lw-preview';
import type { Progress } from './schema';

const partSize = 1024 * 1024;
export const stageReceiptPattern = /^ka-lw-stage-receipt-([a-f0-9]{32})\.json$/;
export const stagePartPattern = /^ka-lw-stage-part-([a-f0-9]{32})-(\d{4})\.json$/;
const receiptName = (id: string) => 'ka-lw-stage-receipt-' + id + '.json';
const partName = (id: string, index: number) => 'ka-lw-stage-part-' + id + '-' + String(index).padStart(4,'0') + '.json';
const isInteger = (v: unknown): v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=0;
export type LwStageReceipt = { schema:'ewd-lw-stage-1'; id:string; originalName:string; importedAt:string; parts:{bytes:number;sha256:string}[]; preview:LwPreview };
const key = (p: LwPreview) => p.source+'/'+p.asOf;
function checkedPreview(name:string, value:unknown): LwPreview {
 const identity=identifyExport(name,lwStagingCatalog), p=identity&&lwProfiles.find(p=>p.id===identity.id);
 if(!identity||!p||!isRecord(value)||value.source!==p.id||value.asOf!==identity.asOf||value.role!==identity.filenameRole||value.strategy!==p.mode||value.completeness!=='NOT_PROVEN'||!isHash(value.sha256)||!isInteger(value.bytes)||value.bytes<1||value.bytes>p.maxBytes||!isInteger(value.readRows)||value.readRows>p.maxRows||!isInteger(value.distinctParents)||value.distinctParents>value.readRows||value.repeatedParentRows!==value.readRows-value.distinctParents||!p.revisions.some(r=>r.revision===value.revision&&r.columns.length===value.columns)||!(value.referenceVersion===null||typeof value.referenceVersion==='string'&&refPattern.test(value.referenceVersion))||!Array.isArray(value.warnings)||!value.warnings.every(w=>typeof w==='string'))fail('Ungültiger LW-Prüfbeleg. Datei erneut prüfen.');
 return value as unknown as LwPreview;
}
function checkedReceipt(name:string, value:unknown): LwStageReceipt {
 if(!isRecord(value)||!hasKeys(value,['schema','id','originalName','importedAt','parts','preview'])||value.schema!=='ewd-lw-stage-1'||!isId(value.id)||receiptName(value.id)!==name||typeof value.originalName!=='string'||typeof value.importedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.importedAt)||!Array.isArray(value.parts))fail('Ein LW-Bereitstellungsbeleg ist beschädigt. Datenordner prüfen.');
 const p=checkedPreview(value.originalName,value.preview);
 if(value.parts.length!==Math.ceil(p.bytes/partSize)||!value.parts.every((part,index)=>isRecord(part)&&hasKeys(part,['bytes','sha256'])&&part.bytes===Math.min(partSize,p.bytes-index*partSize)&&isHash(part.sha256)))fail('LW-Bereitstellungsbeleg: ungültige Teildateien.');
 return value as unknown as LwStageReceipt;
}
function base64(bytes:Uint8Array){let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out);}
async function readPart(folder:FileReader,receipt:LwStageReceipt,index:number):Promise<Uint8Array> {
 const part=receipt.parts[index], name=partName(receipt.id,index), value=await unseal(await folder.read(name));
 if(!isRecord(value)||!hasKeys(value,['schema','id','index','data'])||value.schema!=='ewd-lw-stage-part-1'||value.id!==receipt.id||value.index!==index||typeof value.data!=='string'||value.data.length!==4*Math.ceil(part.bytes/3))fail('LW-Teil ungültig.');
 const decoded=atob(value.data);
 const raw=new Uint8Array(decoded.length);
 for(let i=0;i<decoded.length;i++)raw[i]=decoded.charCodeAt(i);
 if(raw.length!==part.bytes||await digest(raw.buffer)!==part.sha256)fail('LW-Teil wurde verändert.');
 return raw;
}
/** Validate all active receipts; orphaned part files are not successful staging. */
export async function lwStageRegistry(folder:FileReader) {
 const names=(await folder.names()).sort(),nameSet=new Set(names), receipts:LwStageReceipt[]=[], identities=new Set<string>(), referenced=new Set<string>();
 for(const name of names.filter(n=>stageReceiptPattern.test(n))){
  const r=checkedReceipt(name,await unseal(await folder.read(name)));
  if(identities.has(key(r.preview)))fail('Widersprüchliche LW-Bereitstellungsbelege desselben Quelltags. Keine weitere Übernahme.');
  identities.add(key(r.preview));receipts.push(r);referenced.add(name);
  for(let i=0;i<r.parts.length;i++){const part=partName(r.id,i);if(!nameSet.has(part))fail('Ein bestätigter LW-Teil fehlt. Keine weitere Übernahme.');referenced.add(part);}
 }
 return {receipts,files:[...referenced].sort(),orphanParts:names.filter(n=>stagePartPattern.test(n)&&!referenced.has(n)).length};
}
/** Only a completely consumed stream is verified. Consumers must not commit
 * before the final hash and original reference version have been checked. */
export async function* readLwStageOriginal(folder:FileReader,r:LwStageReceipt,signal?:AbortSignal):AsyncGenerator<Uint8Array>{
 checkedReceipt(receiptName(r.id),r);
 const hash=new CsvSha256();
 for(let i=0;i<r.parts.length;i++){
  signal?.throwIfAborted();const raw=await readPart(folder,r,i);hash.update(raw);yield raw;
 }
 if(hash.byteLength!==r.preview.bytes||hash.digestHex()!==r.preview.sha256)fail('LW-Original konnte nicht bestätigt werden.');
 if(r.preview.referenceVersion){const ref={names:()=>folder.names(),read:(n:string)=>folder.read(n),async create(){return fail('Nur Lesezugriff.');}};await readRef(ref,r.preview.referenceVersion);}
 signal?.throwIfAborted();
}
export async function verifyLwStage(folder:FileReader,r:LwStageReceipt,signal?:AbortSignal,progress:Progress=()=>{}){
 let done=0;for await(const part of readLwStageOriginal(folder,r,signal)){done+=part.length;progress('LW-Originalteile ruecklesen und verifizieren',done,r.preview.bytes);}
}
export async function stageLw(folder:FileWriter,file:File,preview:LwPreview,signal?:AbortSignal,progress:Progress=()=>{}) {
 signal?.throwIfAborted();const p=checkedPreview(file.name,preview);
 if(file.size!==p.bytes)fail('LW-Datei seit Prüfung geändert.');
 const before=await lwStageRegistry(folder), prior=before.receipts.find(r=>key(r.preview)===key(p));
 // The selected original must be verified even for an idempotent retry.
 if(prior&&(prior.preview.sha256!==p.sha256||prior.preview.role!==p.role))fail('LW-Konflikt: abweichender Originalhash oder Lieferrolle am selben Quelltag. Bisherige Bereitstellung bleibt erhalten.');
 const r:LwStageReceipt={schema:'ewd-lw-stage-1',id:newId(),originalName:file.name,importedAt:new Date().toISOString(),parts:[],preview:p};
 const hash=new CsvSha256();
 for(let offset=0,index=0;offset<p.bytes;offset+=partSize,index++){
  signal?.throwIfAborted();const buffer=await file.slice(offset,offset+partSize).arrayBuffer(),raw=new Uint8Array(buffer);
  if(file.size!==p.bytes||raw.length!==Math.min(partSize,p.bytes-offset))fail('LW-Datei unvollständig gelesen.');
  hash.update(raw);const sha256=await digest(buffer);
  if(!prior){
   r.parts.push({bytes:raw.length,sha256});const text=await seal({schema:'ewd-lw-stage-part-1',id:r.id,index,data:base64(raw)});
   const name=partName(r.id,index);await folder.create(name,text);
   await readPart(folder,r,index);
  }
  progress('Private Originalbytes prüfen',offset+raw.length,p.bytes);
 }
 if(hash.digestHex()!==p.sha256||file.size!==p.bytes)fail('LW-Datei seit Strukturprüfung inhaltlich geändert. Keine Bereitstellung bestätigt.');
 signal?.throwIfAborted();
 if(prior){await verifyLwStage(folder,prior,signal,progress);return {state:'duplicate' as const,receipt:prior};}
 await verifyLwStage(folder,r,signal,progress);
 const after=await lwStageRegistry(folder);
 if(JSON.stringify(before.receipts)!==JSON.stringify(after.receipts))fail('LW-Bereitstellungsstand wurde während des Schreibens geändert. Erneut prüfen.');
 signal?.throwIfAborted();const name=receiptName(r.id),text=await seal(r);await folder.create(name,text);
 if(await folder.read(name)!==text)fail('LW-Abschlussbeleg nicht bestätigt. Datenordner prüfen.');
 // A final registry check exposes concurrent conflicts instead of silently accepting them.
 await lwStageRegistry(folder);
 return {state:'staged' as const,receipt:r};
}


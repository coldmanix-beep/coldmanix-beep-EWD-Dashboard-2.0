/** LW archive adapter of the existing verified archive protocol. Only confirmed
 * normalized BASE manifests permit archiving. No publication is involved. */
import { digest, fail, isRecord, type FileReader, type FileWriter } from '../contracts';
import { unseal } from './ledger';
import { lwBaseRegistry, verifyLwBase, type LwBaseManifest } from './lw-base';
import { readLwHistory } from './lw-history';
import { identifyExport, lwStagingCatalog } from '../export-contract';
import { archiveSlot, archiveEvidencePattern, archiveVerified, type Destination, type Intake } from './intake-archive';
import type { LwStageReceipt } from './lw-stage';
import type { Progress } from './schema';
export async function archiveLwBase(source:Intake,r:LwStageReceipt,m:LwBaseManifest,workspace:FileWriter,target:(segments:string[])=>Promise<Destination>,signal:AbortSignal,exclusive:boolean,progress:Progress=()=>{}){
 const identity=identifyExport(source.file.name,lwStagingCatalog);
 if(!identity||identity.id!==m.source||identity.asOf!==m.asOf||identity.filenameRole!==r.preview.role)return {kind:m.source,execution:m.asOf,state:'open' as const,detail:'Eingangsname stimmt nicht mit aktiviertem LW-BASE überein. Original bleibt erhalten.'};
 const name='ka-lw-base-'+r.id+'.json';
 const partition=await digest(await workspace.read(name));
 const verify=async()=>{
  const state=await lwBaseRegistry(workspace),entry=state.entries.find(e=>e.manifest.stageId===r.id);
  if(!entry||JSON.stringify(entry.manifest)!==JSON.stringify(m)||JSON.stringify(entry.receipt)!==JSON.stringify(r)||await digest(await workspace.read(name))!==partition)fail('LW-Datenübernahme nicht bestätigt. Keine Archivierung.');
  if(!(await readLwHistory(workspace,state)).summaries.has(m.source))fail('LW-Historienabgleich nicht bestätigt. Original bleibt erhalten.');
  await verifyLwBase(workspace,r,m,signal,workspace,progress);
 };
 return archiveVerified(source,{kind:m.source,execution:m.asOf,bytes:r.preview.bytes,hash:m.sourceHash,contract:'ewd-lw-base-1',role:r.preview.role,partition,entry:r.id},workspace,target,signal,exclusive,verify,progress);
}
/** Historical evidence, not a live check of the external archive directory. */
export async function lwArchiveStates(folder:FileReader,entries:Awaited<ReturnType<typeof lwBaseRegistry>>['entries']){
 const byId=new Map(entries.map(e=>[e.receipt.id,e])),states=new Map<string,'copy-only'|'archived'>();
 const prepared=new Set<string>(),removed:{id:string;key:string}[]=[];
 for(const name of (await folder.names()).filter(n=>archiveEvidencePattern.test(n))){
  const v=await unseal(await folder.read(name));if(!isRecord(v)||v.contract!=='ewd-lw-base-1')fail('Ungültiger LW-Archivbeleg.');
  const e=typeof v.entry==='string'?byId.get(v.entry):undefined;
  if(!e||v.kind!==e.manifest.source||v.execution!==e.manifest.asOf||v.hash!==e.manifest.sourceHash||v.bytes!==e.receipt.preview.bytes||v.role!==e.receipt.preview.role||v.partition!==await digest(await folder.read('ka-lw-base-'+e.receipt.id+'.json'))||v.stage!==(name.endsWith('-removed.json')?'removed':'prepared'))fail('LW-Archivbeleg stimmt nicht mit Datenstand überein.');
  const identity=typeof v.originalName==='string'?identifyExport(v.originalName,lwStagingCatalog):null;
  if(!identity||identity.id!==e.manifest.source||identity.asOf!==e.manifest.asOf||identity.filenameRole!==e.receipt.preview.role||typeof v.source!=='string'||!v.source||!Array.isArray(v.target)||v.target.length!==3||JSON.stringify(v.target.slice(0,2))!==JSON.stringify(archiveSlot(e.manifest.asOf))||typeof v.target[2]!=='string'||!v.target[2]||/[\\/]/.test(v.target[2]))fail('LW-Archivbeleg: Original- oder Archividentität ungültig.');
  const key=JSON.stringify([v.entry,v.partition,v.hash,v.bytes,v.originalName,v.source,v.target]);
  if(v.stage==='removed')removed.push({id:e.receipt.id,key});else{prepared.add(key);states.set(e.receipt.id,'copy-only');}
 }
 for(const r of removed){if(!prepared.has(r.key))fail('LW-Entfernungsbeleg ohne bestätigte Vorbereitung.');states.set(r.id,'archived');}
 return states;
}

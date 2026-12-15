import { ioMeasure, readBuffer, tagFile } from '../io-metrics';
import { digest, fail, newId, type FileWriter } from '../contracts';
import type { Directory } from '../files';
import { seal, unseal, type Entry } from './ledger';
import { CsvSha256 } from '../csv-sha256';
import { isRecord } from '../contracts';
import { isoWeek } from '../locale';

export type Intake = { file: File; reread(): Promise<File>; remove?(): Promise<void>; relativePath?: string };
export type ArchiveResult = { kind: Entry['kind']; execution: string; state: 'archived' | 'copy-only' | 'open'; detail: string };

export function archiveSlot(day: string) {
  const match = /^KW (\d{2}) \/ (\d{4})$/.exec(isoWeek(day));
  if (!match) return fail('Der Archivstichtag fehlt.');
  return [match[2], 'KW_' + match[1]];
}

type CopyOptions={signal:AbortSignal;progress:(done:number,total:number)=>void};
export type Destination = { inspect(name: string): Promise<File | null>; write(name: string, file: File, options?:CopyOptions): Promise<void> };
export function archiveTarget(root: Directory) {
  return async (segments: string[]): Promise<Destination> => {
    const location=root.name+'/'+segments.join('/');let directory = root;
    for (const segment of segments) directory = await ioMeasure('Archivordner öffnen',segment,()=>directory.getDirectoryHandle(segment, { create: true })) as Directory;
    return {
      async inspect(name) {
        try { const handle=await ioMeasure('Archivdatei öffnen',location+'/'+name,()=>directory.getFileHandle(name));return tagFile(await ioMeasure('Archivmetadaten',location+'/'+name,()=>handle.getFile()),location+'/'+name); }
        catch (error) {
          if (error instanceof DOMException && error.name === 'NotFoundError') return null;
          throw error;
        }
      },
      async write(name, file, options) {
        const handle = await ioMeasure('Archivdatei anlegen',location+'/'+name,()=>directory.getFileHandle(name, { create: true }));
        const writable = await ioMeasure('Archivstrom öffnen',location+'/'+name,()=>handle.createWritable());
        try {
          if(options){for(let offset=0;offset<file.size;offset+=1024*1024){options.signal.throwIfAborted();const chunk=file.slice(offset,offset+1024*1024);await ioMeasure('LW-Archivteil schreiben',location+'/'+name,()=>writable.write(chunk),()=>({written:chunk.size}));options.progress(offset+chunk.size,file.size);}options.signal.throwIfAborted();}
          else await ioMeasure('Archivinhalt schreiben',location+'/'+name,()=>writable.write(file),()=>({written:file.size}));
          await ioMeasure('Archiv abschließen',location+'/'+name,()=>writable.close());
        }
        catch (error) { await ioMeasure('Archiv-Schreibstrom abbrechen',location+'/'+name,()=>writable.abort()).catch(() => {}); throw error; }
      },
    };
  };
}

async function verified(file: File | null, size: number, hash: string) {
  return file !== null && file.size === size && await digest(await readBuffer(file)) === hash;
}

export async function archiveIntake(source: Intake, entry: Entry, workspace: FileWriter,
  destination: (segments: string[]) => Promise<Destination>, signal: AbortSignal, removeAllowed: boolean): Promise<ArchiveResult> {
  return archiveVerified(source,{kind:entry.kind,execution:entry.execution,bytes:entry.bytes,hash:entry.hash,
    contract:entry.source?.contract??'legacy-ka',role:entry.source?.role??null,partition:entry.payloadHash,entry:entry.id},
    workspace,destination,signal,removeAllowed);
}
export type ArchiveProof<K extends string=string>={kind:K;execution:string;bytes:number;hash:string;contract:string;role:string|null;partition:string;entry:string};
export type VerifiedArchiveResult<K extends string=string>={kind:K;execution:string;state:'archived'|'copy-only'|'open';detail:string};
export const archiveEvidencePattern=/^ka-lw-archive-\d{13}-[a-f0-9]{32}-(prepared|removed)\.json$/;
async function verifiedStream(file:File|null,size:number,hash:string,signal:AbortSignal,progress:(done:number,total:number)=>void=()=>{}){
 if(!file||file.size!==size)return false;
 const h=new CsvSha256();
 for(let offset=0;offset<size;offset+=1024*1024){signal.throwIfAborted();const raw=new Uint8Array(await file.slice(offset,offset+1024*1024).arrayBuffer());if(raw.length!==Math.min(1024*1024,size-offset)||file.size!==size)return false;h.update(raw);progress(offset+raw.length,size);}
 signal.throwIfAborted();return h.byteLength===size&&h.digestHex()===hash;
}
/** Same archive slot, collision policy, original recheck and prepared/removed
 * receipt protocol for both families. LW additionally verifies private BASEs
 * before copying and before removing and hashes in bounded chunks. */
export async function archiveVerified<K extends string>(source:Intake,entry:ArchiveProof<K>,workspace:FileWriter,
 destination:(segments:string[])=>Promise<Destination>,signal:AbortSignal,removeAllowed:boolean,
 verifyStorage?:()=>Promise<void>,progress:(phase:string,done:number,total:number)=>void=()=>{}):Promise<VerifiedArchiveResult<K>>{
  const common = { kind: entry.kind, execution: entry.execution };
  const path = archiveSlot(entry.execution);
  const verify=(file:File|null,label='LW-Archivoriginal verifizieren')=>verifyStorage?verifiedStream(file,entry.bytes,entry.hash,signal,(n,total)=>progress(label,n,total)):verified(file,entry.bytes,entry.hash);
  const started = Date.now(), journalId = newId();
  try {
    signal.throwIfAborted();
    if(verifyStorage)await verifyStorage();
    const original = await source.reread();
    if (original.name !== source.file.name || original.lastModified !== source.file.lastModified || !await verify(original)) {
      fail('Die Eingangsdatei hat sich geändert. Prüfen Sie die Anlieferung.');
    }
    const target = await destination(path);
    let name = original.name;
    for (let revision = 0; ; revision++) {
      if (revision > 100) fail('Zu viele Namenskollisionen im Archiv.');
      const current = await target.inspect(name);
      if (await verify(current,'Vorhandene LW-Archivkopie pruefen')) break;
      if (!current) {
        signal.throwIfAborted();
        // A second probe guards a late collision. External archive writers
        // still require the existing cooperative exclusivity contract.
        if(verifyStorage&&await target.inspect(name))fail('Archivziel wurde gleichzeitig belegt. Eingang bleibt erhalten.');
        await target.write(name, original,verifyStorage?{signal,progress:(n,total)=>progress('LW-Archivkopie schreiben',n,total)}:undefined);
        break;
      }
      name = original.name.replace(/\.csv$/i, '') + '--' + entry.hash.slice(0, 12) + (revision ? '-' + revision : '') + '.csv';
    }
    if (!await verify(await target.inspect(name),'LW-Archivkopie ruecklesen')) fail('Die Archivkopie konnte nicht bestätigt werden.');
    const evidence = { version: 2, ...common, hash: entry.hash, bytes: entry.bytes,
      originalName: original.name, contract: entry.contract, role: entry.role, partition: entry.partition, entry: entry.entry,
      source: source.relativePath ?? original.name, target: [...path, name], at: new Date().toISOString() };
    const record = async (stage: 'prepared' | 'removed') => {
      const file = (verifyStorage?'ka-lw-archive-':'ka-archive-') + started + '-' + journalId + '-' + stage + '.json';
      const text = await seal({ ...evidence, stage });
      await workspace.create(file, text);
      if (await workspace.read(file) !== text) fail('Der Archivbeleg konnte nicht bestätigt werden.');
    };
    // A previous matching LW preparation can be reused only after re-verifying
    // both the stored BASE and the current archive copy. KA logging is unchanged.
    let prepared=false;
    if(verifyStorage){for(const n of (await workspace.names()).filter(n=>archiveEvidencePattern.test(n)&&n.endsWith('-prepared.json'))){
      const existing=await unseal(await workspace.read(n));
      if(isRecord(existing)&&Object.entries(evidence).filter(([k])=>k!=='at').every(([k,v])=>JSON.stringify(existing[k])===JSON.stringify(v))&&existing.stage==='prepared'){prepared=true;break;}
    }}
    if(!prepared)await record('prepared');
    if (!removeAllowed || !source.remove) return { ...common, state: 'copy-only',
      detail: 'Archivkopie geprüft. Ohne bestätigte exklusive Anlieferung bleibt die Quelle im Eingang.' };
    signal.throwIfAborted();
    if(verifyStorage)await verifyStorage();
    const latest = await source.reread();
    if (latest.name!==original.name || latest.lastModified !== original.lastModified || !await verify(latest)) {
      fail('Die Quelle wurde seit der Archivprüfung geändert und bleibt im Eingang.');
    }
    if(verifyStorage&&!await verify(await target.inspect(name),'LW-Archivkopie ruecklesen'))fail('Archivkopie hat sich geändert. Eingang bleibt erhalten.');
    signal.throwIfAborted();
    await source.remove();
    try { await record('removed'); }
    catch { return { ...common, state: 'archived', detail: 'Verschoben. Der geprüfte Beleg vor dem Entfernen liegt vor. Der Abschlussbeleg fehlt.' }; }
    return { ...common, state: 'archived', detail: 'Archivkopie mit SHA-256 geprüft und ursprünglicher Eingang entfernt.' };
  } catch (error) {
    return { ...common, state: 'open', detail: signal.aborted ? 'Archivierung abgebrochen.' :
      error instanceof DOMException ? 'Archivzugriff fehlgeschlagen. Prüfen Sie die Ordnerrechte.' :
      error instanceof Error ? error.message : 'Archivierung offen.' };
  }
}

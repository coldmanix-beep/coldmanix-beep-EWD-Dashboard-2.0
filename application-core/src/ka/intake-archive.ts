import { hashFile } from '../csv-stream';
import { ioMeasure, readBuffer, tagFile } from '../io-metrics';
import { digest, fail, newId, type FileWriter } from '../contracts';
import type { Directory } from '../files';
import { seal, type Entry } from './ledger';
import { isoWeek } from '../locale';

export type Intake = { file: File; reread(): Promise<File>; remove?(): Promise<void>; relativePath?: string };
export type ArchiveResult = { kind: Entry['kind']; execution: string; state: 'archived' | 'copy-only' | 'open'; detail: string };

export function archiveSlot(day: string) {
  const match = /^KW (\d{2}) \/ (\d{4})$/.exec(isoWeek(day));
  if (!match) return fail('Der Archivstichtag fehlt.');
  return [match[2], 'KW_' + match[1]];
}

type Destination = { inspect(name: string): Promise<File | null>; write(name: string, file: File): Promise<void> };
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
      async write(name, file) {
        const handle = await ioMeasure('Archivdatei anlegen',location+'/'+name,()=>directory.getFileHandle(name, { create: true }));
        const writable = await ioMeasure('Archivstrom öffnen',location+'/'+name,()=>handle.createWritable());
        try { await ioMeasure('Archivinhalt schreiben',location+'/'+name,()=>writable.write(file),()=>({written:file.size})); await ioMeasure('Archiv abschließen',location+'/'+name,()=>writable.close()); }
        catch (error) { await ioMeasure('Archiv-Schreibstrom abbrechen',location+'/'+name,()=>writable.abort()).catch(() => {}); throw error; }
      },
    };
  };
}

async function verified(file: File | null, size: number, hash: string) {
  return file !== null && file.size === size && await hashFile(file) === hash;
}

export async function archiveIntake(source: Intake, entry: Entry, workspace: FileWriter,
  destination: (segments: string[]) => Promise<Destination>, signal: AbortSignal, removeAllowed: boolean): Promise<ArchiveResult> {
  const common = { kind: entry.kind, execution: entry.execution };
  const path = archiveSlot(entry.execution);
  const started = Date.now(), journalId = newId();
  try {
    signal.throwIfAborted();
    const original = await source.reread();
    if (original.lastModified !== source.file.lastModified || !await verified(original, entry.bytes, entry.hash)) {
      fail('Die Eingangsdatei hat sich geändert. Prüfen Sie die Anlieferung.');
    }
    const target = await destination(path);
    let name = original.name;
    for (let revision = 0; ; revision++) {
      if (revision > 100) fail('Zu viele Namenskollisionen im Archiv.');
      const current = await target.inspect(name);
      if (await verified(current, entry.bytes, entry.hash)) break;
      if (!current) {
        signal.throwIfAborted();
        await target.write(name, original);
        break;
      }
      name = original.name.replace(/\.csv$/i, '') + '--' + entry.hash.slice(0, 12) + (revision ? '-' + revision : '') + '.csv';
    }
    if (!await verified(await target.inspect(name), entry.bytes, entry.hash)) fail('Die Archivkopie konnte nicht bestätigt werden.');
    const evidence = { version: 2, ...common, hash: entry.hash, bytes: entry.bytes,
      originalName: original.name, contract: entry.source?.contract ?? 'legacy-ka', role: entry.source?.role ?? null, partition: entry.payloadHash, entry: entry.id,
      source: source.relativePath ?? original.name, target: [...path, name], at: new Date().toISOString() };
    const record = async (stage: 'prepared' | 'removed') => {
      const file = 'ka-archive-' + started + '-' + journalId + '-' + stage + '.json';
      const text = await seal({ ...evidence, stage });
      await workspace.create(file, text);
      if (await workspace.read(file) !== text) fail('Der Archivbeleg konnte nicht bestätigt werden.');
    };
    await record('prepared');
    if (!removeAllowed || !source.remove) return { ...common, state: 'copy-only',
      detail: 'Archivkopie geprüft. Ohne bestätigte exklusive Anlieferung bleibt die Quelle im Eingang.' };
    signal.throwIfAborted();
    const latest = await source.reread();
    if (latest.lastModified !== original.lastModified || !await verified(latest, entry.bytes, entry.hash)) {
      fail('Die Quelle wurde seit der Archivprüfung geändert und bleibt im Eingang.');
    }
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

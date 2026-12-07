import { checkedAssignment,type BaseAssignment } from './base-assignment';
import { basePartIdentity } from '../export-contract';
import { createCsvSpill, type ScratchFolder } from '../csv-spill';
import { drainRows, hashFile, segmentSink } from '../csv-stream';
import { digest, fail, hasKeys, isHash, isId, isRecord, json, newId, type FileWriter } from '../contracts';
import { seal, unseal, type Entry, type KaLedger } from './ledger';
import { rowKey, type Parsed, type Progress } from './schema';
import type { ArchiveResult, Intake } from './intake-archive';

export const basePartPattern = /^ka-basepart-([a-f0-9]{32})\.json$/;

type PartReceipt = {
  version: 1;
  name: string;
  part: number;
  total: number;
  readRows: number;
  sequence: number;
  selected: boolean;
  entry: Entry;
  assignment?:BaseAssignment;
};
export type BaseGroup = { parts: string[] };

const validCount = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;

export async function multipartReceipts(folder: FileWriter) {
  const receipts: PartReceipt[] = [];
  for (const name of (await folder.names()).filter(name => basePartPattern.test(name))) {
    const value = await unseal(await folder.read(name));
    if (!isRecord(value) || !hasKeys(value, ['version','name','part','total','readRows','sequence','selected','entry',...(Object.hasOwn(value,'assignment')?['assignment']:[])]) ||
        value.version !== 1 || typeof value.name !== 'string' || typeof value.selected !== 'boolean' ||
        !validCount(value.readRows) || !validCount(value.sequence) || !isRecord(value.entry)) {
      fail('Ein privater BASE-Teilbeleg ist ungültig.');
    }
    const assignment=value.assignment?checkedAssignment(value.assignment):undefined;
    const identity = assignment??basePartIdentity(value.name), entry = value.entry;
    if (!identity || identity.part !== value.part || identity.total !== value.total || entry.kind !== 'LW_003' ||
        (!assignment&&entry.execution !== identity.execution)||assignment&&(assignment.name!==value.name||assignment.hash!==entry.hash)|| !isId(entry.id) || !isHash(entry.hash) || !isHash(entry.payloadHash) ||
        !validCount(entry.bytes) || !validCount(entry.rows) || !validCount(entry.duplicates) || !validCount(entry.storedBytes) ||
        !isRecord(entry.source) || entry.source.originalName !== value.name ||
        !validCount(entry.segmentCount) || entry.segmentCount === 0 || typeof entry.importedAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(entry.importedAt) ||
        Number(value.readRows) !== Number(entry.rows) + Number(entry.duplicates)) {
      fail('Ein privater BASE-Teilbeleg widerspricht seiner Liefergruppe.');
    }
    receipts.push(value as unknown as PartReceipt);
  }
  receipts.sort((a, b) => a.sequence - b.sequence);
  if (new Set(receipts.map(receipt => receipt.sequence)).size !== receipts.length) {
    fail('Die Reihenfolge der BASE-Teilbelege ist nicht eindeutig.');
  }
  return receipts;
}

type Controls = {
  ledger: KaLedger;
  workspace: FileWriter;
  scratch: ScratchFolder;
  parse(file: File, progress: Progress): Promise<{ parsed: Parsed; payload: string }>;
  progress: Progress;
  signal: AbortSignal;
  archivePart?(source: Intake, entry: Entry): Promise<ArchiveResult>;
  assignments?:Map<File,BaseAssignment>;
  correction?: { name: string; path?: string; hash: string; previous: string | null };
};

function sameSlot(receipt: PartReceipt, spec: NonNullable<ReturnType<typeof basePartIdentity>>) {
  return (receipt.assignment?.execution??receipt.entry.execution) === spec.execution && receipt.part === spec.part && receipt.total === spec.total;
}

async function saveReceipt(folder: FileWriter, receipt: PartReceipt) {
  const name = 'ka-basepart-' + newId() + '.json';
  const content = await seal(receipt);
  await folder.create(name, content);
  if (await folder.read(name) !== content) fail('Ein BASE-Teil konnte nicht dauerhaft bestätigt werden.');
}

function chosenSlot(group: PartReceipt[], part: number) {
  const candidates = group.filter(receipt => receipt.part === part);
  const approved = candidates.findLast(receipt => receipt.selected);
  if (approved && candidates.every(receipt => receipt.sequence <= approved.sequence || receipt.entry.hash === approved.entry.hash)) return approved;
  return new Set(candidates.map(receipt => receipt.entry.hash)).size === 1 ? candidates[0] : undefined;
}

export async function applyBaseParts(incoming: Intake[], controls: Controls) {
  const { ledger, workspace, scratch, progress, signal, correction } = controls;
  const receipts = await multipartReceipts(workspace);
  const notes: string[] = [];
  const statuses = new Map<File, string>();
  const blocked = new Set<string>();
  const originals = new Map<File, { source: Intake; entry: Entry }>();
  const archive: ArchiveResult[] = [];
  let received = false;
  for (const source of incoming) {
    signal.throwIfAborted();
    const file = source.file, assignment=controls.assignments?.get(file),spec = assignment??basePartIdentity(file.name)!;
    try {
      const explicit = correction?.name === file.name && (!correction.path || correction.path === source.relativePath);
      const old = receipts.filter(receipt => sameSlot(receipt, spec));
      const hash = old.length || explicit ? await hashFile(file, progress, signal) : undefined;
      const duplicate = old.find(receipt => receipt.entry.hash === hash);
      if (explicit && (hash !== correction.hash ||
          (ledger.active().findLast(entry => entry.kind === 'LW_003' && entry.execution === spec.execution && entry.baseGroup)?.id ?? null) !== correction.previous)) {
        fail('Die geprüfte BASE-Teilkorrektur oder ihre Vorgängergruppe wurde geändert. Prüfen Sie die Auswahl erneut.');
      }
      if (duplicate) {
        if (explicit) {
          const selected = { ...duplicate, selected: true, sequence: (receipts.at(-1)?.sequence ?? 0) + 1 };
          await saveReceipt(workspace, selected);
          receipts.push(selected);
        }
        received = true;
        originals.set(file, { source, entry: duplicate.entry });
        statuses.set(file, 'BASE-Teil bereits gespeichert');
        continue;
      }

      const { parsed, payload } = await controls.parse(file, progress);
      signal.throwIfAborted();
      const again = await source.reread();
      if (again.size !== file.size || again.lastModified !== file.lastModified ||
          await hashFile(again, progress, signal) !== parsed.hash || hash && hash !== parsed.hash ||
          parsed.partition.kind !== 'LW_003' || (!assignment&&parsed.partition.execution !== spec.execution)||assignment&&parsed.hash!==assignment.hash||
          parsed.partition.source?.originalName !== file.name || !parsed.segments?.length) {
        fail('Original oder Struktur des BASE-Teils konnte nicht bestätigt werden.');
      }
      const payloadHash = await digest(payload);
      const entry: Entry = {
        id: newId(), kind: 'LW_003', execution: parsed.partition.execution, importedAt: new Date().toISOString(),
        reportPeriod: null, previous: null, hash: parsed.hash, payloadHash, bytes: parsed.bytes,
        storedBytes: new TextEncoder().encode(payload).byteLength, rows: parsed.storedRows!,
        duplicates: parsed.duplicates, encoding: parsed.encoding, originalModified: parsed.originalModified,
        segmentCount: parsed.segments.length, source: parsed.partition.source,
      };
      await ledger.stage(payload, { payloadHash, storedBytes: entry.storedBytes, rows: entry.rows });
      await ledger.verify(entry);
      const receipt: PartReceipt = { version: 1, name: file.name, part: spec.part, total: spec.total, readRows: parsed.readRows,
        sequence: (receipts.at(-1)?.sequence ?? 0) + 1, selected: Boolean(explicit), entry,...(assignment?{assignment}:{}) };
      await saveReceipt(workspace, receipt);
      receipts.push(receipt);
      received = true;
      originals.set(file, { source, entry });
      statuses.set(file, old.length && !explicit ? 'BASE-Teilkonflikt · Auswahl erforderlich' : 'BASE-Teil geprüft und gespeichert');
    } catch (error) {
      signal.throwIfAborted();
      notes.push('LW_003 BASE ' + spec.execution + ', Teil ' + spec.part + '/' + spec.total + ' · ' +
        (error instanceof Error ? error.message : 'Teil konnte nicht übernommen werden.'));
      blocked.add(spec.execution);
      statuses.set(file, 'BASE-Teil fehlgeschlagen');
    }
  }

  for (const execution of [...new Set(receipts.map(receipt => receipt.assignment?.execution??receipt.entry.execution))].sort()) {
    signal.throwIfAborted();
    if (blocked.has(execution)) continue;
    const available = receipts.filter(receipt => (receipt.assignment?.execution??receipt.entry.execution) === execution);
    const totals = new Set(available.map(receipt => receipt.total));
    if (totals.size !== 1) {
      notes.push('LW_003 BASE ' + execution + ' · Unterschiedliche Teilanzahl gemeldet. Keine neue Gruppe aktiviert.');
      continue;
    }
    const total = available[0].total;
    const selected = Array.from({ length: total }, (_, i) => chosenSlot(available, i + 1));
    if (selected.some(part => !part)) {
      const unresolved = selected.flatMap((part, i) => part ? [] : [i + 1]).join(', ');
      notes.push('LW_003 BASE ' + execution + ' · Fehlende oder widersprüchliche Teile: ' + unresolved + '.');
      continue;
    }

    const parts = selected as PartReceipt[];
    const hashes = parts.map(part => part.entry.hash);
    const fingerprint = await digest(json(['lw003-base-group-1', execution, hashes]));
    const groupEntries = ledger.entries.filter(entry => entry.kind === 'LW_003' && entry.execution === execution && entry.baseGroup);
    if (groupEntries.some(entry => entry.hash === fingerprint)) continue;
    try {
      const spill = await createCsvSpill(scratch);
      try {
        const { entry } = parts[0];
        const assigned=parts.find(p=>p.assignment)?.assignment;
        const source=assigned?{...entry.source!,originalName:null,filenameRole:null,role:'BASE' as const,sourceAsOf:execution,baseAsOf:execution,groupAssignment:{asOf:execution,reason:assigned.reason,at:assigned.at}}:entry.source;
        const template = { kind: entry.kind, execution, rows: [], source };
        const sink = segmentSink(assigned?null:parts[0].name, (payload, segment) => ledger.stage(payload, segment), progress);
        for (const part of parts) {
          signal.throwIfAborted();
          for await (const { partition } of ledger.parts(part.entry)) {
            signal.throwIfAborted();
            for (const row of partition.rows) await spill.add(rowKey('LW_003', row), row);
          }
          progress('Geprüfte BASE-Teile zusammenführen', part.part, total);
        }
        const duplicates = await drainRows(spill, template, sink);
        const normalized = sink.finish(template);
        const parsed: Parsed = {
          partition: { ...template, source: normalized.source }, encoding: entry.encoding!,
          hash: fingerprint, bytes: parts.reduce((sum, part) => sum + part.entry.bytes, 0),
          readRows: parts.reduce((sum, part) => sum + part.readRows, 0),
          duplicates: parts.reduce((sum, part) => sum + part.entry.duplicates, duplicates),
          storedRows: normalized.rows, segments: normalized.segments, knowledgePolicy: 'IMPORT_TIME',
          baseGroup: { parts: hashes },
        };
        signal.throwIfAborted();
        await ledger.assertUnchanged();
        await ledger.import(parsed, groupEntries.length > 0, normalized.payload);
        received = true;
        notes.push('LW_003 BASE ' + execution + ' · ' + total + ' Teile als gemeinsamer Stand übernommen.');
      } finally { await spill.close(); }
    } catch (error) {
      signal.throwIfAborted();
      notes.push('LW_003 BASE ' + execution + ' · ' + (error instanceof Error ? error.message : 'Gruppe konnte nicht bestätigt werden.'));
    }
  }
  const archived = new Map<File, string>();
  if (controls.archivePart) {
    for (const [file, { source, entry }] of originals) {
      signal.throwIfAborted();
      const activeGroup = ledger.active().find(item => item.kind === 'LW_003' && item.execution === (controls.assignments?.get(file)?.execution??entry.execution) &&
        item.baseGroup?.parts[(controls.assignments?.get(file)??basePartIdentity(file.name)!).part - 1] === entry.hash);
      if (!activeGroup) continue;
      await ledger.verify(entry);
      const result = await controls.archivePart(source, entry);
      archive.push(result);
      archived.set(file, result.detail);
    }
  }
  return { notes, statuses, received, archive, archived, hashes: new Map([...originals].map(([file, value]) => [file, value.entry.hash])) };
}

declare const __KA_BUILD__:string;
import { boundedCompression } from '../bounded-compression';
import { digest, fail, hasKeys, isHash, isRecord, json, type FileReader, type FileWriter } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { cell, type Partition, type Row } from '../ka/schema';
import { seal, unseal, type Entry, type KaLedger } from '../ka/ledger';
import { lwTypes, type LwKind } from './headers';
import { checkedLwCube, lwSession, type Mapping, type Source } from './model';
import { relationships } from './relations';
import type { Observation } from './settings';

function toBase64(bytes: Uint8Array) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 32_768) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32_768));
  }
  return btoa(binary);
}

function fromBase64(text: string) {
  const decoded = atob(text);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i);
  return bytes;
}

export const sliceBytes = 8 * 1024 * 1024;
const maximumSlices = 8192;
export type SliceDescriptor = { hash: string; bytes: number; encoding?: 'gzip' };
export type SlicedSource = {
  source: LwKind;
  metadata: Omit<Source, 'states' | 'cohorts' | 'publicSummary'>;
  projection?: 'lw-fixed-kpi-1';
  slices: SliceDescriptor[];
};
export const sliceName = (hash: string) => 'ka-lw-slice-' + hash + '.json';
export const slicePattern = /^ka-lw-slice-([a-f0-9]{64})\.json$/;

function template(entry: Entry): Partition {
  return { kind: entry.kind, execution: entry.execution, source: entry.source,
    rows: [], knownAt: entry.importedAt, knowledgePolicy: entry.knowledgePolicy,
    provenanceHash: entry.hash, provenanceId: entry.id };
}

function checkedSource(source: LwKind, value: unknown): Source {
  return checkedLwCube({ version: 1, calculation: 'lw-051.1', sources: { [source]: value }, overlap: [] }).sources[source]!;
}

export function checkedSlicedSource(value: unknown): SlicedSource {
  if (!isRecord(value) || !hasKeys(value, ['source', 'metadata', 'slices', ...(Object.hasOwn(value,'projection')?['projection']:[])]) || !lwTypes.includes(value.source as LwKind) ||
      (Object.hasOwn(value,'projection')&&value.projection!=='lw-fixed-kpi-1')||!isRecord(value.metadata) || Object.hasOwn(value.metadata, 'states') || Object.hasOwn(value.metadata, 'cohorts') ||
      !Array.isArray(value.slices) || !value.slices.length || value.slices.length > maximumSlices ||
      !value.slices.every(slice => isRecord(slice) && hasKeys(slice, ['hash', 'bytes', ...(Object.hasOwn(slice,'encoding') ? ['encoding'] : [])]) && isHash(slice.hash) &&
        Number.isSafeInteger(slice.bytes) && Number(slice.bytes) > 0 && Number(slice.bytes) <= sliceBytes && (!Object.hasOwn(slice,'encoding') || slice.encoding === 'gzip'))) {
    return fail('Das Verzeichnis der LW-Ergebnisabschnitte ist ungültig.');
  }
  if(value.projection&&value.slices.length!==1)fail('Öffentliche KPI-Projektion muss genau einen geprüften Block besitzen.');
  checkedSource(value.source as LwKind, { ...value.metadata, states: [], cohorts: [] });
  return value as SlicedSource;
}

async function decodeSlice(text: string, index: SlicedSource, descriptor: SliceDescriptor) {
  const serialized = descriptor.encoding === 'gzip' ?
    new TextDecoder('utf-8', { fatal: true }).decode(await boundedCompression(
      fromBase64(text), 'decompress', sliceBytes)) : text;
  const source = checkedSource(index.source, JSON.parse(serialized));
  if(Boolean(index.projection)!==Boolean(source.publicSummary))fail('Öffentlicher Projektionsvertrag widerspricht dem Ergebnisabschnitt.');
  if (json(source.provenance) !== json(index.metadata.provenance) || json(source.observed) !== json(index.metadata.observed) ||
      source.mappingRevision !== index.metadata.mappingRevision) fail('Ein LW-Ergebnisabschnitt gehört zu einer abweichenden Freigabe.');
  return source;
}
async function verifiedText(reader: FileReader, piece: SliceDescriptor) {
  const text = await reader.read(sliceName(piece.hash), sliceBytes);
  if (new TextEncoder().encode(text).byteLength !== piece.bytes || await digest(text) !== piece.hash) {
    fail('Ein LW-Ergebnisabschnitt fehlt oder wurde verändert.');
  }
  return text;
}

export async function* readSlices(reader: FileReader, index: SlicedSource) {
  let rows = 0, excluded = 0;
  for (const piece of checkedSlicedSource(index).slices) {
    const source = await decodeSlice(await verifiedText(reader, piece), index, piece);
    rows += source.rows;
    excluded += source.excluded;
    yield source;
  }
  if (rows !== index.metadata.rows || excluded !== index.metadata.excluded) {
    fail('Die geprüften Abschnitte stimmen nicht mit den Quellmengen des Manifests überein.');
  }
}

export async function copyVerifiedSlices(reader: FileReader, target: FileWriter, index: SlicedSource) {
  const names = new Set(await target.names());
  const slices: SliceDescriptor[] = [];
  let rows = 0, excluded = 0;
  for (const piece of checkedSlicedSource(index).slices) {
    const text = await verifiedText(reader, piece);
    const source = await decodeSlice(text, index, piece);
    rows += source.rows;
    excluded += source.excluded;
    let name = sliceName(piece.hash), descriptor = piece, stored = text;
    // Keep an invalid existing file for diagnosis. JSON and Base64 both permit
    // trailing whitespace, so a verified copy can get a different address.
    for (let attempt = 0; names.has(name) && await target.read(name, sliceBytes) !== stored; attempt++) {
      if (attempt === 32 || descriptor.bytes === sliceBytes) fail('Ein beschädigter LW-Ergebnisabschnitt konnte nicht unter einer neuen Adresse abgelegt werden.');
      stored += '\n';
      descriptor = { ...piece, bytes: descriptor.bytes + 1, hash: await digest(stored) };
      name = sliceName(descriptor.hash);
    }
    if (!names.has(name)) {
      await target.create(name, stored);
      names.add(name);
      await verifiedText(target, descriptor);
    }
    slices.push(descriptor);
  }
  if (rows !== index.metadata.rows || excluded !== index.metadata.excluded) fail('Die geprüften Quellmengen stimmen nicht überein.');
  return { ...index, slices };
}

export async function copySlices(reader:FileReader,target:FileWriter,index:SlicedSource){return (await import('./public-projection')).projectSlices(reader,target,index);}

export async function verifySliceHashes(folder: FileReader, index: SlicedSource) {
  for (const piece of index.slices) await verifiedText(folder, piece);
}

function* splitSource(source: Source): Generator<Source> {
  const byteSize = (data: unknown) => new TextEncoder().encode(json(data)).byteLength;
  const { states, cohorts, ...summary } = source;
  const reserved = byteSize(summary) + 128;
  const sizes: number[] = [];
  let size = reserved, pieceStates: Source['states'] = [], pieceCohorts: Source['cohorts'] = [];
  let countedRows = summary.rows, excludedRows = summary.excluded;
  let index = new Map<number, number>();
  const current = () => ({ ...summary, rows: countedRows, excluded: excludedRows, states: pieceStates, cohorts: pieceCohorts });
  for (const cohort of cohorts) {
    for (;;) {
      const missing = cohort.states.filter(item => !index.has(item));
      const stateBytes = missing.reduce((sum, item) => {
        sizes[item] ??= byteSize(states[item]) + 1;
        return sum + sizes[item];
      }, 0);
      const estimated = size + stateBytes + 6 * cohort.states.length + 96;
      if (estimated > sliceBytes && pieceCohorts.length) {
        yield current();
        size = reserved;
        pieceStates = [];
        pieceCohorts = [];
        index = new Map();
        countedRows = excludedRows = 0;
      } else {
        for (const item of missing) {
          index.set(item, pieceStates.length);
          pieceStates.push(states[item]);
        }
        pieceCohorts.push({ count: cohort.count, states: cohort.states.map(item => index.get(item)!) });
        size = estimated;
        break;
      }
    }
  }
  yield current();
}

type Settings = { mappings: Mapping[]; mappingRevision: number; observations?: Observation[] };
export async function calculateOrReuseSlices(source: LwKind, entries: Entry[], reference: Entry | undefined,
    ledger: KaLedger, parent: ScratchFolder, target: FileWriter, settings: Settings,
    signal: AbortSignal, progress?: (done: number, total: number) => void) {
  const relevant: Settings = { ...settings, mappings: settings.mappings.filter(rule => rule.source === source),
    observations: source === 'LW_002' ? settings.observations : undefined };
  const entryKeys = entries.map(entry => [entry.id, entry.payloadHash, entry.importedAt, entry.knowledgePolicy]);
  const key = await digest(json(['lw-slice-cache-2',__KA_BUILD__, source, entryKeys, reference?.payloadHash, reference?.id,
    relevant.mappings, relevant.observations]));
  const name = 'ka-lw-cache-' + key + '.json';
  const names = new Set(await target.names());
  if (names.has(name)) {
    try {
      const value = await unseal(await target.read(name, 2 * 1024 * 1024));
      if (!isRecord(value) || !hasKeys(value, ['key','index']) || value.key !== key) fail('Ein abgeleiteter Abschnittsindex ist ungültig.');
      const cached = checkedSlicedSource(value.index);
      if (cached.source !== source) fail('Ein abgeleiteter Abschnittsindex gehört zu einer anderen Quelle.');
      await verifySliceHashes(target,cached);
      signal.throwIfAborted();
      return cached;
    } catch { signal.throwIfAborted(); }
  }
  const index = await calculateSlices(source, entries, reference, ledger, parent, target, relevant, signal, progress);
  if (!names.has(name)) {
    try {
      const text = await seal({ key, index });
      await target.create(name, text);
      if (await target.read(name, 2 * 1024 * 1024) !== text) fail('Der abgeleitete Abschnittsindex konnte nicht bestätigt werden.');
    } catch { signal.throwIfAborted(); }
  }
  return index;
}

export async function calculateSlices(source: LwKind, entries: Entry[], reference: Entry | undefined, ledger: KaLedger,
    parent: ScratchFolder, target: FileWriter, settings: Settings, signal: AbortSignal, progress?: (done: number, total: number) => void) {
  const history = await createHistorySpill(parent);
  const deliveries = entries.map(template);
  const referenceData: Partition[] = [], slices: SliceDescriptor[] = [];
  const totalRows = entries.reduce((sum, entry) => sum + entry.rows, 0);
  let routedRows = 0;
  let metadata: SlicedSource['metadata'] | undefined, referenceBytes = 0;
  try {
    if (reference) {
      for await (const part of ledger.parts(reference)) {
        signal.throwIfAborted();
        referenceBytes += part.entry.storedBytes;
        if (referenceBytes > sliceBytes || reference.rows > 100_000) fail('Die Statusreferenz überschreitet das Analysebudget.');
        referenceData.push(part.partition);
      }
    }
    for (const [ordinal, entry] of entries.entries()) {
      for await (const { partition } of ledger.parts(entry)) {
        signal.throwIfAborted();
        for (const row of partition.rows) {
          const key = cell(source, row, relationships[source].parent);
          if (!key) fail('Ein normalisierter LW-Hauptschlüssel fehlt.');
          await history.add(key, [ordinal, row]);
        }
        routedRows += partition.rows.length;
        progress?.(routedRows, totalRows * 2);
      }
    }
    const existing = new Set(await target.names());
    async function calculate(bucket?: AsyncIterable<string>) {
      const session = lwSession(settings.mappings, settings.mappingRevision, true, settings.observations);
      session.add(referenceData);
      let last = 0, rows: Row[] = [];
      const feed = (next: number) => {
        while (last < next) {
          session.add([{ ...deliveries[last], rows }]);
          last++;
          rows = [];
        }
      };
      if (bucket) for await (const record of bucket) {
        const [, [ordinal, row]] = JSON.parse(record) as [string, [number, Row]];
        if (ordinal < last || ordinal >= deliveries.length) fail('Die Reihenfolge eines Historienabschnitts ist ungültig.');
        feed(ordinal);
        rows.push(row);
      }
      feed(deliveries.length);
      const result = session.finish().sources[source];
      if (!result) fail('Die Quellhistorie hat keine prüfbare Zeitbasis.');
      const { states, cohorts, ...summary } = result;
      metadata ??= { ...summary, rows: 0, excluded: 0 };
      metadata.rows += summary.rows;
      metadata.excluded += summary.excluded;
      for (const piece of splitSource(result)) {
        if (slices.length >= maximumSlices) fail('Die Quellhistorie überschreitet das Budget der Freigabeabschnitte.');
        const raw = new TextEncoder().encode(json(piece));
        if (raw.byteLength > sliceBytes) fail('Ein Quellergebnis überschreitet die sichere Blockgröße. Die vorige Freigabe bleibt erhalten.');
        const text = toBase64(await boundedCompression(raw, 'compress', sliceBytes));
        const bytes = text.length;
        if (bytes > sliceBytes) fail('Ein komprimierter Quellabschnitt überschreitet die sichere Blockgröße.');
        const hash = await digest(text), name = sliceName(hash);
        const previous = existing.has(name) ? await target.read(name, sliceBytes) : undefined;
        if (previous !== text) {
          if (previous === undefined) {
            await target.create(name, text);
            existing.add(name);
          } else if (previous === '' && target.completeEmpty) await target.completeEmpty(name, text);
          else fail('Ein privater LW-Ergebnisabschnitt weicht von der geprüften Fassung ab.');
          if (await target.read(name, sliceBytes) !== text) fail('Ein berechneter LW-Ergebnisabschnitt konnte nicht bestätigt werden.');
        }
        slices.push({ hash, bytes, encoding: 'gzip' });
      }
      progress?.(totalRows + metadata.rows, totalRows * 2);
    }
    for await (const bucket of history.leaves()) {
      signal.throwIfAborted();
      await calculate(bucket);
    }
    if (!slices.length) await calculate();
    return checkedSlicedSource({ source, metadata, slices });
  } finally { await history.close(); }
}

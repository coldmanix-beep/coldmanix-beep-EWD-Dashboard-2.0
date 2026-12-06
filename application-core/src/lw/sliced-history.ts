import { digest, fail, hasKeys, isHash, isRecord, json, type FileReader, type FileWriter } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { cell, type Partition, type Row } from '../ka/schema';
import type { Entry, KaLedger } from '../ka/ledger';
import { lwTypes, type LwKind } from './headers';
import { checkedLwCube, lwSession, type Mapping, type Source } from './model';
import { relationships } from './relations';
import type { Observation } from './settings';

export const sliceBytes = 8 * 1024 * 1024;
const maximumSlices = 8192;
export type SliceDescriptor = { hash: string; bytes: number };
export type SlicedSource = {
  source: LwKind;
  metadata: Omit<Source, 'states' | 'cohorts'>;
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
  if (!isRecord(value) || !hasKeys(value, ['source', 'metadata', 'slices']) || !lwTypes.includes(value.source as LwKind) ||
      !isRecord(value.metadata) || Object.hasOwn(value.metadata, 'states') || Object.hasOwn(value.metadata, 'cohorts') ||
      !Array.isArray(value.slices) || !value.slices.length || value.slices.length > maximumSlices ||
      !value.slices.every(slice => isRecord(slice) && hasKeys(slice, ['hash', 'bytes']) && isHash(slice.hash) &&
        Number.isSafeInteger(slice.bytes) && Number(slice.bytes) > 0 && Number(slice.bytes) <= sliceBytes)) {
    return fail('Das Verzeichnis der LW-Ergebnisabschnitte ist ungültig.');
  }
  checkedSource(value.source as LwKind, { ...value.metadata, states: [], cohorts: [] });
  return value as SlicedSource;
}

export async function* readSlices(reader: FileReader, index: SlicedSource) {
  for (const piece of checkedSlicedSource(index).slices) {
    const text = await reader.read(sliceName(piece.hash));
    if (new TextEncoder().encode(text).byteLength !== piece.bytes || await digest(text) !== piece.hash) {
      fail('Ein LW-Ergebnisabschnitt fehlt oder wurde verändert.');
    }
    const source = checkedSource(index.source, JSON.parse(text));
    if (json(source.provenance) !== json(index.metadata.provenance) || json(source.observed) !== json(index.metadata.observed) ||
        source.mappingRevision !== index.metadata.mappingRevision) fail('Ein LW-Ergebnisabschnitt gehört zu einer abweichenden Freigabe.');
    yield source;
  }
}

export async function copySlices(reader: FileReader, target: FileWriter, index: SlicedSource) {
  const names = new Set(await target.names());
  for (const descriptor of checkedSlicedSource(index).slices) {
    const name = sliceName(descriptor.hash), text = await reader.read(name);
    if (new TextEncoder().encode(text).byteLength !== descriptor.bytes || await digest(text) !== descriptor.hash) {
      fail('Ein vorbereiteter LW-Ergebnisabschnitt ist verändert.');
    }
    checkedSource(index.source, JSON.parse(text));
    if (!names.has(name)) {
      await target.create(name, text);
      names.add(name);
    }
    if (await target.read(name) !== text) fail('Der LW-Ergebnisabschnitt konnte nicht bestätigt werden.');
  }
}

type Settings = { mappings: Mapping[]; mappingRevision: number; observations?: Observation[] };
export async function calculateSlices(source: LwKind, entries: Entry[], reference: Entry | undefined, ledger: KaLedger,
    parent: ScratchFolder, target: FileWriter, settings: Settings, signal: AbortSignal) {
  const history = await createHistorySpill(parent);
  const deliveries = entries.map(template);
  const referenceData: Partition[] = [], slices: SliceDescriptor[] = [];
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
      if (slices.length >= maximumSlices) fail('Die Quellhistorie überschreitet das Budget der Freigabeabschnitte.');
      const text = json(result), bytes = new TextEncoder().encode(text).byteLength;
      if (bytes > sliceBytes) fail('Ein Quellergebnis überschreitet die sichere Blockgröße. Die vorige Freigabe bleibt erhalten.');
      const hash = await digest(text), name = sliceName(hash);
      if (!existing.has(name)) {
        await target.create(name, text);
        existing.add(name);
      }
      if (await target.read(name) !== text) fail('Ein berechneter LW-Ergebnisabschnitt konnte nicht bestätigt werden.');
      slices.push({ hash, bytes });
    }
    for await (const bucket of history.leaves()) {
      signal.throwIfAborted();
      await calculate(bucket);
    }
    if (!slices.length) await calculate();
    return checkedSlicedSource({ source, metadata, slices });
  } finally { await history.close(); }
}

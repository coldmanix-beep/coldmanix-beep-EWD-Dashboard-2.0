import {
  digest, fail, has, hasKeys, isCount, isDate, isHash, isId, isLayout, isRecord, json, newId,
  type BoardLayout, type FileReader, type FileWriter, type Partition,
} from './contracts';
import { validOrder, type ImportResult, type Order } from './importer';
import { type EventRecord, type LogData, type Measurement } from './observability';
import { prepareRelease } from './publish';

export type Imported = ImportResult & { at: string };
export type Draft = { partitions: Partition[]; layout: BoardLayout; saved: string; sourceHashes: string[] };
export type Workspace = LogData & { imports: Imported[]; layout: BoardLayout; draft: Draft | null };
export interface DataStore {
  load(): Promise<{ data: Workspace; invalid: number }>;
  save(data: Workspace): Promise<number>;
}
export const emptyWorkspace = (): Workspace => ({ imports: [], layout: 'compact', draft: null, events: [], metrics: [] });

export function allOrders(data: Workspace): Order[] { return data.imports.flatMap(batch => batch.rows); }

export function withImport(data: Workspace, result: ImportResult): Workspace {
  if (data.imports.some(batch => batch.hash === result.hash)) fail('Diese Datei wurde bereits übernommen. Der Bestand bleibt unverändert.');
  const known = new Set(data.imports.flatMap(batch => batch.dates));
  if (result.dates.some(date => known.has(date))) {
    fail('Ein Stichtag ist schon vorhanden. Geänderte Stichtage gehören in eine spätere Ausbaustufe.');
  }
  if (data.imports.reduce((sum, batch) => sum + batch.rows.length, 0) + result.rows.length > 1_000_000) {
    fail('Der Testbestand darf eine Million Aufträge nicht überschreiten.');
  }
  if (known.size + result.dates.length > 1000) fail('Der Testbestand darf höchstens 1.000 Stichtage umfassen.');
  return { ...data, imports: [...data.imports, { ...result, at: new Date().toISOString() }] };
}

function isTime(value: unknown): value is string {
  return typeof value === 'string' && value.length === 24 && Number.isFinite(Date.parse(value));
}
function safeText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 512 && !/[\r\n]/.test(value);
}
function safeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
const allowedPhases = ['Import', 'Lesen', 'Datei prüfen', 'Ergebnisse berechnen', 'Arbeitsstand speichern', 'Veröffentlichung', 'Organisation', 'Layout'];

function isEvent(value: unknown): value is EventRecord {
  return isRecord(value) && (hasKeys(value, ['operation', 'time', 'severity', 'phase', 'message']) ||
    hasKeys(value, ['operation', 'time', 'severity', 'phase', 'message', 'detail'])) &&
    isId(value.operation) && isTime(value.time) && has(['Info', 'Warnung', 'Fehler'], value.severity) &&
    has(allowedPhases, value.phase) && safeText(value.message) && (value.detail === undefined || safeText(value.detail));
}
function isMetric(value: unknown): value is Measurement {
  return isRecord(value) && hasKeys(value, ['operation', 'phase', 'ms', 'bytes', 'rows']) && isId(value.operation) &&
    has(allowedPhases, value.phase) && safeNumber(value.ms) && safeNumber(value.bytes) && isCount(value.rows);
}

export async function encodeWorkspace(data: Workspace, sequence: number) {
  const payload = json({ format: 'ewd-private-workspace-1', sequence, data });
  return json({ payload, sha256: await digest(payload) });
}

export async function decodeWorkspace(text: string): Promise<{ sequence: number; data: Workspace }> {
  const wrapper: unknown = JSON.parse(text);
  if (!isRecord(wrapper) || !hasKeys(wrapper, ['payload', 'sha256']) || typeof wrapper.payload !== 'string' ||
      !isHash(wrapper.sha256) || await digest(wrapper.payload) !== wrapper.sha256) fail('Der Arbeitsstand ist unvollständig oder verändert.');
  const snapshot: unknown = JSON.parse(wrapper.payload);
  if (!isRecord(snapshot) || !hasKeys(snapshot, ['format', 'sequence', 'data']) ||
      snapshot.format !== 'ewd-private-workspace-1' || !isCount(snapshot.sequence) || !isRecord(snapshot.data)) {
    fail('Wählen Sie eine Arbeitsstand-Sicherung dieser Anwendung.');
  }
  const state = snapshot.data;
  if (!hasKeys(state, ['imports', 'layout', 'draft', 'events', 'metrics']) ||
      !Array.isArray(state.imports) || !isLayout(state.layout) || !Array.isArray(state.events) ||
      !state.events.every(isEvent) || !Array.isArray(state.metrics) || !state.metrics.every(isMetric)) fail('Der Arbeitsstand ist ungültig.');
  const keys = new Set<string>();
  const hashes = new Set<string>();
  const knownDates = new Set<string>();
  for (const batch of state.imports) {
    if (!isRecord(batch) || !hasKeys(batch, ['hash', 'rows', 'bytes', 'at', 'dates']) || !isHash(batch.hash) || hashes.has(batch.hash) ||
        !Array.isArray(batch.rows) || !batch.rows.length || !isTime(batch.at) ||
        !Array.isArray(batch.dates) || !batch.dates.every(isDate) || !safeNumber(batch.bytes) || batch.bytes > 64 * 1024 * 1024) fail('Ein gespeicherter Testimport ist ungültig.');
    hashes.add(batch.hash);
    const dates = new Set<string>();
    for (const row of batch.rows) {
      if (!isRecord(row) || !hasKeys(row, ['date', 'key', 'company', 'sector']) || !validOrder(row as Order)) {
        fail('Der Arbeitsstand enthält unzulässige Testaufträge.');
      }
      const key = row.date + '/' + row.key;
      if (keys.has(key)) fail('Der Arbeitsstand enthält doppelte Testaufträge.');
      keys.add(key);
      dates.add(row.date as string);
    }
    if (json([...dates].sort()) !== json(batch.dates) || batch.dates.some(date => knownDates.has(date))) {
      fail('Gespeicherte Testimporte haben überlappende oder unstimmige Stichtage.');
    }
    for (const date of batch.dates) knownDates.add(date);
    if (knownDates.size > 1000) fail('Der Arbeitsstand enthält zu viele Stichtage.');
    if (keys.size > 1_000_000) fail('Der Arbeitsstand enthält zu viele Testaufträge.');
  }
  if (state.draft !== null) {
    if (!isRecord(state.draft) || !hasKeys(state.draft, ['partitions', 'layout', 'saved', 'sourceHashes']) ||
        !Array.isArray(state.draft.sourceHashes) || !state.draft.sourceHashes.every(hash => isHash(hash) && hashes.has(hash)) ||
        !Array.isArray(state.draft.partitions) || !isLayout(state.draft.layout) || !isTime(state.draft.saved)) {
      fail('Der gespeicherte Entwurf ist ungültig.');
    }
    await prepareRelease(state.draft.partitions, state.draft.layout, 1);
  }
  return { sequence: snapshot.sequence, data: state as Workspace };
}

const pattern = /^arbeitsstand-(\d{7})-[a-f0-9]{32}\.json$/;

export async function workspaceFootprint(folder: FileReader & { fileBytes(name: string): Promise<number> }) {
  const names = (await folder.names()).filter(name => pattern.test(name));
  let bytes = 0;
  for (const name of names) bytes += await folder.fileBytes(name);
  return { bytes, versions: names.length };
}

export function folderDataStore(folder: FileWriter): DataStore {
  let knownNames: string[] = [];
  let sequence = 0;
  const list = async () => (await folder.names()).filter(name => pattern.test(name)).sort().reverse();
  return {
    async load() {
      knownNames = await list();
      sequence = Number(pattern.exec(knownNames[0] ?? '')?.[1] ?? 0);
      const counts = new Map<string, number>();
      for (const name of knownNames) counts.set(name.slice(13, 20), (counts.get(name.slice(13, 20)) ?? 0) + 1);
      let invalid = 0;
      for (const name of knownNames) {
        if (counts.get(name.slice(13, 20))! > 1) {
          fail('Im Arbeitsordner gibt es zwei gleichzeitige Stände. Verwenden Sie eine geprüfte Sicherung in einem neuen Arbeitsordner.');
        }
        try {
          const candidate = await decodeWorkspace(await folder.read(name));
          if (candidate.sequence !== Number(pattern.exec(name)?.[1])) fail('Die Standnummer stimmt nicht.');
          return { data: candidate.data, invalid };
        } catch { invalid++; }
      }
      if (invalid) fail('Im Arbeitsordner wurde kein intakter Stand gefunden. Öffnen Sie eine passende Sicherung.');
      return { data: emptyWorkspace(), invalid };
    },
    async save(data) {
      if (json(await list()) !== json(knownNames)) fail('Der Arbeitsordner wurde in einer anderen Sitzung verändert. Öffnen Sie ihn erneut.');
      const next = sequence + 1;
      const name = 'arbeitsstand-' + String(next).padStart(7, '0') + '-' + newId() + '.json';
      const text = await encodeWorkspace(data, next);
      await folder.create(name, text);
      if (await folder.read(name) !== text) fail('Der geschriebene Arbeitsstand konnte nicht bestätigt werden.');
      sequence = next;
      knownNames = [name, ...knownNames];
      return new TextEncoder().encode(text).length;
    },
  };
}

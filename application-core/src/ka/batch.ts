import { filenameDiagnostic } from '../export-contract';
import { referenceTimestamp, sameReferenceVersion } from '../export-contract';
import { hashFile } from '../csv-stream';
import { readBuffer } from '../io-metrics';
import { checkedDelivery, exportContracts, type Delivery } from '../export-contract';
import { digest, fail, isId, isRecord, json, newId, type FileWriter } from '../contracts';
import { seal, unseal, type KaLedger } from './ledger';
import { streamInputLimit, identity, isoDate, sourceTypes as types, type Encoding, type Kind, type Parsed } from './schema';

export const states = ['Offen', 'Läuft', 'Übernommen', 'Verspätet übernommen', 'Korrektur übernommen',
  'Dublette', 'Nicht unterstützt', 'Konflikt', 'Fehler', 'Abgebrochen', 'Speicherung prüfen', 'Nicht verarbeitet'] as const;
export type State = typeof states[number];
export type FileMeta = { kind: Kind | null; execution: string | null; size: number; name?: string; filenameRole?: 'BASE' | 'REGULAR' };
export type FileResult = FileMeta & {
  state: State; detail: string; readRows: number | null; validRows: number | null; acceptedRows: number | null;
  duplicates: number | null; completedAt: string | null; importedAt: string | null; ms: number | null;
  sourceRead: number; storedRead: number; written: number; canConfirm: boolean; encoding?: Encoding; source?: Delivery;
};
export type Item = { file: File; meta: FileMeta; result: FileResult; conflictHash?: string };
export type BatchInfo = { id: string; at: string; files: FileMeta[]; source: 'Ordner' | 'Dateiauswahl' | 'Bestätigung' };
export type BatchEnd = { ms: number; state: 'Beendet' | 'Abgebrochen' | 'Angehalten' };
export type BatchSnapshot = { info: BatchInfo; results: FileResult[]; end: BatchEnd | null };
type Phase = { phase: string; done: number; total: number };

export class ImportSystemError extends Error {}

export const supportedSourceLimit = 2000;
const clock = () => performance.now();
const isoTime = () => new Date().toISOString();
const prefix = (id: string) => 'ka-batch-' + id;
const successful = (state: State) => state === 'Übernommen' || state === 'Verspätet übernommen' || state === 'Korrektur übernommen';
const interrupted = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';
export function pending(meta: FileMeta): FileResult {
  return { ...meta, state: 'Offen', detail: '', readRows: null, validRows: null, acceptedRows: null, duplicates: null,
    completedAt: null, importedAt: null, ms: null, sourceRead: 0, storedRead: 0, written: 0, canConfirm: false };
}

const key = (item: FileMeta) => (item.execution ?? '~') + '/' + (item.kind ?? '') + (item.kind === 'REF_001' ? '/' + (referenceTimestamp(item.name) ?? '') : '');
export function queue(items: File[]): Item[] {
  const csv = items.filter(file => /\.csv$/i.test(file.name));
  if (csv.length > supportedSourceLimit) fail('Wählen Sie einen Ordner mit höchstens 2.000 CSV-Dateien.');
  const result = csv.map(file => {
    const guess = identity(file.name);
    const meta = { name: file.name, kind: guess?.kind ?? null, execution: guess?.execution ?? null, size: file.size, ...(guess ? { filenameRole: guess.base ? 'BASE' as const : 'REGULAR' as const } : {}) };
    return { file, meta, result: pending(meta) };
  });
  const names = new Intl.Collator('de-DE', { numeric: true, sensitivity: 'variant' });
  return result.sort((a, b) => key(a.meta).localeCompare(key(b.meta), 'en') ||
    names.compare(a.file.name, b.file.name) || (a.file.name < b.file.name ? -1 : Number(a.file.name > b.file.name)));
}

export function totals(results: FileResult[]) {
  const count = (test: (state: State) => boolean) => results.filter(row => test(row.state)).length;
  return { detected: results.filter(row => row.kind).length, total: results.length,
    processed: count(state => state !== 'Offen' && state !== 'Läuft'),
    successful: count(successful), duplicate: count(state => state === 'Dublette'),
    unsupported: count(state => state === 'Nicht unterstützt'), errors: count(state => state === 'Fehler'),
    conflicts: count(state => state === 'Konflikt'), aborted: count(state => state === 'Abgebrochen'),
    uncertain: count(state => state === 'Speicherung prüfen'), open: count(state => state === 'Offen'),
    selectedBytes: results.reduce((sum, row) => sum + row.size, 0), readBytes: results.reduce((sum, row) => sum + row.sourceRead + row.storedRead, 0),
    writtenBytes: results.reduce((sum, row) => sum + row.written, 0),
    readRows: summed(results, 'readRows'), acceptedRows: summed(results, 'acceptedRows'),
  };
}
function summed(results: FileResult[], field: 'readRows' | 'acceptedRows') {
  const measured = results.filter(row => row[field] !== null);
  return measured.length ? measured.reduce((sum, row) => sum + row[field]!, 0) : null;
}

async function write(folder: FileWriter, name: string, value: unknown) {
  const text = await seal(value);
  await folder.create(name, text);
  if (await folder.read(name) !== text) fail('Die Importmessung konnte nicht bestätigt werden. Öffnen Sie den Datenordner erneut.');
}
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const timing = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const stamp = (value: unknown) => value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value));
const isMeta = (value: unknown): value is FileMeta & Record<string, unknown> => isRecord(value) && count(value.size) &&
  (value.kind === null && value.execution === null || types.includes(value.kind as Kind) &&
    typeof value.execution === 'string' && isoDate(value.execution));
function isResult(value: unknown): value is FileResult {
  return isRecord(value) && isMeta(value) && states.includes(value.state as State) && typeof value.detail === 'string' &&
    value.detail.length <= 512 && [value.readRows, value.validRows, value.acceptedRows, value.duplicates].every(n => n === null || count(n)) &&
    [value.sourceRead, value.storedRead, value.written].every(count) && (value.ms === null || timing(value.ms)) &&
    (value.encoding === undefined || ['UTF-8', 'UTF-8 mit BOM', 'Windows-1252'].includes(String(value.encoding))) &&
    (!Object.hasOwn(value, 'source') || !value.source || Boolean(checkedDelivery(value.source, exportContracts[value.kind as Kind], String(value.execution)))) &&
    stamp(value.completedAt) && stamp(value.importedAt) && typeof value.canConfirm === 'boolean';
}

export class BatchJournal {
  constructor(private folder: FileWriter) {}
  async start(source: BatchInfo['source'], files: FileMeta[]): Promise<BatchInfo> {
    const info = { id: newId(), at: isoTime(), source, files };
    await write(this.folder, prefix(info.id) + '.json', { schema: 'ewd-ka-batch-1', ...info });
    return info;
  }
  async result(info: BatchInfo, index: number, entry: FileResult) {
    await write(this.folder, prefix(info.id) + '-file-' + index + '.json', entry);
  }
  async end(info: BatchInfo, end: BatchEnd) {
    await write(this.folder, prefix(info.id) + '-end.json', end);
  }
  async list() {
    const found: BatchInfo[] = [];
    for (const name of (await this.folder.names()).filter(name => /^ka-batch-[a-f0-9]{32}\.json$/.test(name))) {
      try {
        const value = await unseal(await this.folder.read(name));
        if (isRecord(value) && value.schema === 'ewd-ka-batch-1' && isId(value.id) && name === prefix(value.id) + '.json' &&
            typeof value.at === 'string' && stamp(value.at) && ['Ordner', 'Dateiauswahl', 'Bestätigung'].includes(String(value.source)) &&
            Array.isArray(value.files) && value.files.length <= supportedSourceLimit && value.files.every(isMeta)) {
          found.push({ id: value.id, at: value.at, source: value.source as BatchInfo['source'], files: value.files });
        }
      } catch { /* Older valid runs remain available. */ }
    }
    return found.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  }
  async open(info: BatchInfo): Promise<BatchSnapshot> {
    const names = new Set(await this.folder.names());
    const results: FileResult[] = [];
    for (const [index, meta] of info.files.entries()) {
      const file = prefix(info.id) + '-file-' + index + '.json';
      let result = pending(meta);
      if (names.has(file)) {
        try {
          const value = await unseal(await this.folder.read(file));
          if (!isResult(value) || key(value) !== key(meta) || value.size !== meta.size) fail('Messbeleg ungültig.');
          result = value;
        } catch { result = { ...result, state: 'Speicherung prüfen', detail: 'Messbeleg nicht lesbar. Bestand vor einem erneuten Lauf prüfen.' }; }
      }
      results.push(result);
    }
    let end: BatchEnd | null = null;
    const final = prefix(info.id) + '-end.json';
    if (names.has(final)) {
      try {
        const value = await unseal(await this.folder.read(final));
        if (isRecord(value) && timing(value.ms) && ['Beendet', 'Abgebrochen', 'Angehalten'].includes(String(value.state))) end = value as BatchEnd;
      } catch { /* Interrupted state is shown without inventing a duration. */ }
    }
    return { info, results, end };
  }
}

type Dependencies = {
  ledger: KaLedger; journal: BatchJournal;
  parse(file: File, progress: (phase: Phase) => void): Promise<{ parsed: Parsed; payload: string }>;
  progress(index: number, phase: Phase): void;
  result(index: number, result: FileResult): void;
  begun(info: BatchInfo): void;
  aborted(): boolean;
};
type Explicit = { hash: string; correction: boolean };

export async function execute(items: Item[], source: BatchInfo['source'], api: Dependencies, confirmation?: Explicit | Map<File, Explicit>) {
  if (!items.length) fail('Im ausgewählten Ordner wurden keine CSV-Dateien gefunden.');
  if (api.ledger.rejected) fail('Die Historie enthält beschädigte Stände. Prüfen Sie den Datenordner.');
  const start = clock();
  const info = await api.journal.start(source, items.map(item => item.meta));
  api.begun(info);
  const groups = new Map<string, number[]>();
  items.forEach((item, index) => {
    if (!item.meta.kind || !item.file.size || item.file.size > streamInputLimit(item.meta.kind)) return;
    const group = key(item.meta);
    const members = groups.get(group);
    if (members) members.push(index);
    else groups.set(group, [index]);
  });
  const preflight = new Map<number, { hash?: string; ms: number; read: number; unavailable?: true }>();
  const ambiguous = new Set<string>();
  let fatal = false;
  try {
    for (const [group, members] of groups) {
      if (members.length < 2) continue;
      const candidates = new Set<string>();
      for (const index of members) {
        if (api.aborted()) break;
        const started = clock();
        api.progress(index, { phase: 'Gleichdatierte Dateien vergleichen', done: 0, total: 0 });
        try {
          const hash = await hashFile(items[index].file);
          preflight.set(index, { hash, ms: clock() - started, read: items[index].file.size });
          candidates.add(hash);
        } catch {
          preflight.set(index, { ms: clock() - started, read: 0, unavailable: true });
        }
      }
      if (candidates.size > 1 || members.some(index => preflight.get(index)?.unavailable)) ambiguous.add(group);
    }

    for (const [index, item] of items.entries()) {
      if (api.aborted() || fatal) break;
      const explicit = confirmation instanceof Map ? confirmation.get(item.file) : confirmation;
      const started = clock();
      const early = preflight.get(index);
      const measured = pending(item.meta);
      measured.sourceRead = early?.read ?? 0;
      const mark = (state: State, detail: string) => Object.assign(measured, { state, detail });
      const before = { ...api.ledger.io };
      item.conflictHash = undefined;
      try {
        if (!item.meta.kind) mark('Nicht unterstützt', filenameDiagnostic(item.file.name));
        else if (early?.unavailable) mark('Fehler', 'Die Datei konnte nicht gelesen werden. Wählen Sie den Ordner erneut.');
        else {
          let rereadBase: number | undefined;
          const { parsed, payload } = await api.parse(item.file, phase => {
            const prior = early?.read ?? 0;
            if (phase.phase === 'Original prüfen') measured.sourceRead = prior + phase.done;
            if (phase.phase === 'CSV lesen') measured.sourceRead = prior + item.file.size + phase.done;
            if (phase.phase === 'Original rücklesen') {
              // This pass starts after parsing. Keep its baseline across all chunks.
              rereadBase ??= measured.sourceRead;
              measured.sourceRead = rereadBase + phase.done;
            }
            if (phase.phase === 'Original rückgelesen') measured.sourceRead = (rereadBase ?? measured.sourceRead) + phase.done;
            if (phase.phase === 'CSV-Zeilen gezählt') measured.readRows = phase.done;
            api.progress(index, phase);
          });
          measured.encoding = parsed.encoding;
          measured.source = parsed.partition.source;
          measured.readRows = parsed.readRows;
          measured.validRows = parsed.storedRows??parsed.partition.rows.length;
          measured.duplicates = parsed.duplicates;
          const previous = api.ledger.entries.filter(entry => entry.kind === item.meta.kind);
          const sameDate = previous.filter(entry => entry.execution === item.meta.execution);
          const revisionConflict = item.meta.kind === 'REF_001' ?
            sameDate.some(entry => sameReferenceVersion(entry.source?.originalName, item.file.name)) : sameDate.length > 0;
          if (early?.hash && early.hash !== parsed.hash || explicit && explicit.hash !== parsed.hash) {
            mark('Konflikt', 'Die Datei hat sich seit der Prüfung verändert. Wählen Sie die Quelle erneut aus.');
          } else if (sameDate.some(entry => entry.hash === parsed.hash &&
              (item.meta.kind !== 'REF_001' || sameReferenceVersion(entry.source?.originalName, item.file.name)))) {
            measured.acceptedRows = 0;
            mark('Dublette', 'Identischer Inhalt bereits im Register. Der Stand bleibt erhalten.');
          } else if (!explicit && !(parsed.partition.kind.startsWith('LW_')&&parsed.partition.kind!=='LW_002'&&parsed.partition.source?.structure) && (revisionConflict || ambiguous.has(key(item.meta)))) {
            item.conflictHash = parsed.hash;
            measured.canConfirm = true;
            mark('Konflikt', revisionConflict ? 'Ein anderer Stand ist gespeichert. Bestätigen Sie genau diese Datei, wenn sie ihn korrigiert.' :
              'Mehrere unterschiedliche Dateien haben denselben Stichtag. Wählen und bestätigen Sie genau einen Stand.');
          } else if (api.aborted()) {
            measured.acceptedRows = 0;
            mark('Abgebrochen', 'Die Datei wurde nicht in die Historie übernommen.');
          } else {
            api.progress(index, { phase: 'Speichern und rücklesen', done: 0, total: 0 });
            try {
              const stored = await api.ledger.import(parsed, explicit?.correction ?? false, payload);
              if (stored.state === 'duplicate') {
                measured.acceptedRows = 0;
                mark('Dublette', 'Identischer Inhalt bereits im Register.');
              } else {
                measured.importedAt = stored.entry.importedAt;
                measured.acceptedRows = stored.entry.rows;
                mark(stored.state === 'late' ? 'Verspätet übernommen' : stored.state === 'correction' ? 'Korrektur übernommen' : 'Übernommen',
                  stored.state === 'late' ? 'Chronologisch eingeordnet.' : 'Partition und Importbeleg bestätigt.');
              }
            } catch {
              fatal = true;
              mark('Speicherung prüfen', 'Die Übernahme konnte nicht bestätigt werden. Öffnen Sie den Datenordner erneut.');
            }
          }
        }
      } catch (error) {
        if (error instanceof ImportSystemError) {
          fatal = true;
          mark('Speicherung prüfen', 'Die Hintergrundverarbeitung ist ausgefallen. Starten Sie den Import nach Prüfung erneut.');
        } else if (interrupted(error)) {
          measured.acceptedRows = 0;
          mark('Abgebrochen', 'Die Datei wurde nicht in die Historie übernommen.');
        } else {
          // Parse messages contain only the checked field, line and remedy.
          mark('Fehler', error instanceof DOMException ? 'Die Datei kann nicht gelesen werden.' :
            error instanceof Error ? error.message.slice(0, 512) : 'Diese Datei konnte nicht geprüft werden.');
        }
      }
      measured.completedAt = isoTime();
      measured.storedRead = api.ledger.io.read - before.read;
      measured.written = api.ledger.io.written - before.written;
      measured.ms = clock() - started + (early?.ms ?? 0);
      item.result = measured;
      api.result(index, measured);
      try { await api.journal.result(info, index, measured); }
      catch { fatal = true; }
    }
  } catch { fatal = true; }
  for (const [index,item] of items.entries()) if (['Läuft','Offen'].includes(item.result.state)) {item.result={...pending(item.meta),state:api.aborted()?'Abgebrochen':'Nicht verarbeitet',detail:'In diesem Lauf nicht vollständig verarbeitet.'};api.result(index,item.result);try{await api.journal.result(info,index,item.result);}catch{fatal=true;}}
  const end: BatchEnd = { ms: clock() - start, state: fatal ? 'Angehalten' : api.aborted() ? 'Abgebrochen' : 'Beendet' };
  try { await api.journal.end(info, end); }
  catch { end.state = 'Angehalten'; }
  return { info, end, results: items.map(item => item.result) };
}

export function copyInfo(info: BatchInfo, results: FileResult[], end: BatchEnd | null) {
  const files = results.map(result => {
    const { source, name: _privateName, ...measurements } = result;
    if (!source) return measurements;
    const { originalName, filenameRole, ...delivery } = source;
    return { ...measurements, delivery };
  });
  return json({ schema: 'ewd-ka-batch-report-1', id: info.id, at: info.at, source: info.source, end, files, totals: totals(results) });
}

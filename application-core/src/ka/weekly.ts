import { filenameDiagnostic } from '../export-contract';
import { jsonFingerprint } from './json-fingerprint';
import { copyPeriodBlocks, copyCubeBlocks } from './cube-blocks';
import { matchAssignments } from './base-assignment';
import { copySlices, readSlices, type SlicedSource } from '../lw/sliced-history';
import type { LwKind } from '../lw/headers';
import { applyBaseParts } from './base-parts';
import { basePartIdentity, sameReferenceVersion } from '../export-contract';
import type { ScratchFolder } from '../csv-spill';
import { hashFile } from '../csv-stream';
import { activeTrace, readBuffer, type ProgressUnit } from '../io-metrics';
import type { FrozenForecast } from './freeze';
import type { ArchiveResult, Intake } from './intake-archive';
import type { Mapping } from './mappings';
import { digest, fail, hasKeys, isHash, isRecord, json, newId, type FileWriter } from '../contracts';
import { analysisSession, week, type Audit } from './analysis';
import { BatchJournal, execute, queue, totals, type BatchSnapshot } from './batch';
import { kpis, type Calculation } from './kpi';
import { KaLedger, seal, unseal, type Entry } from './ledger';
import { plusDays } from './planning';
import { checkedDraft, makeDraft, publish, releaseIndex, type Draft, type WeekRelease } from './publication';
import { kaTypes, limitMessage, cell, streamInputLimit, identity, isoDate, sourceTypes as types, type Kind, type Parsed, type Progress } from './schema';
import type { Design } from './board-settings';
import { checkScope, type Scope } from './profiles';
import type { StaffPlan } from './planning';

export type Delivery = { offset: number; cadence: 'weekly' | 'carry' };
export type WeekPolicy = { version: 1; deliveries: Record<Kind, Delivery>; invoiceMode: 'base-or-delta' | 'delta' | 'documented-legacy';
  openEnd?: boolean;
  limits?: Record<Kind, { minimum: number | null; maximum: number | null }> };

export const defaultWeekPolicy: WeekPolicy = {
  version: 1, deliveries: Object.fromEntries(types.map(kind => [kind, { offset: 0, cadence: kind.startsWith('KA_')?'weekly':'carry' }])) as WeekPolicy['deliveries'],
  invoiceMode: 'base-or-delta',
};
export function checkedPolicy(value: unknown): WeekPolicy {
  if (!isRecord(value) || !hasKeys(value, ['version', 'deliveries', 'invoiceMode', ...(Object.hasOwn(value, 'limits') ? ['limits'] : []), ...(Object.hasOwn(value, 'openEnd') ? ['openEnd'] : [])]) || value.version !== 1 ||
      Object.hasOwn(value, 'openEnd') && typeof value.openEnd !== 'boolean' ||
      !['base-or-delta', 'delta', 'documented-legacy'].includes(String(value.invoiceMode)) ||
      !isRecord(value.deliveries) || !hasKeys(value.deliveries, Object.keys(value.deliveries)) || types.slice(0,4).some(kind=>!Object.hasOwn(value.deliveries as object,kind)) || Object.keys(value.deliveries).some(kind=>!types.includes(kind as Kind)) ||
      Object.values(value.deliveries).some(setting => !isRecord(setting) || !hasKeys(setting, ['offset', 'cadence']) ||
        !Number.isSafeInteger(setting.offset) || Math.abs(Number(setting.offset)) > 6 ||
        !['weekly', 'carry'].includes(String(setting.cadence)))) {
    return fail('Die Lieferregel ist ungültig. Erlaubt sind 0 bis 6 Tage vor oder nach dem Quelltag.');
  }
  if (Object.hasOwn(value, 'limits') && (!isRecord(value.limits) || types.slice(0,4).some(kind=>!Object.hasOwn(value.limits as object,kind)) || Object.keys(value.limits).some(kind=>!types.includes(kind as Kind)) ||
      Object.entries(value.limits).some(([kind, bound]) => !isRecord(bound) || !hasKeys(bound, ['minimum', 'maximum']) ||
        [bound.minimum, bound.maximum].some(n => n !== null && (!Number.isSafeInteger(n) || Number(n) < 0 || kind.startsWith('KA_') && Number(n) > 1000000)) ||
        bound.minimum !== null && bound.maximum !== null && Number(bound.minimum) > Number(bound.maximum)))) {
    fail('Mindestens eine fachliche Mengengrenze ist ungültig. Leere Felder lassen die Grenze offen.');
  }
  return { ...value, deliveries: { ...defaultWeekPolicy.deliveries, ...value.deliveries }, ...(value.limits ? {limits: {...Object.fromEntries(types.map(kind=>[kind,{minimum:null,maximum:null}])), ...value.limits as object}} : {}) } as WeekPolicy;
}

const policyPattern = /^ka-week-policy-[0-9]{13}-[a-f0-9]{32}\.json$/;
export const runPattern = /^ka-week-run-[0-9]{13}-[a-f0-9]{32}\.json$/;
export const checkpointPattern = /^ka-week-checkpoint-([0-9]{13})-([a-f0-9]{32})-([1-5])\.json$/;
const checkpointPhases = ['Import und Speicherung', 'Archivprüfung', 'Historie und Kennzahlen', 'Prüfung des Freigabeentwurfs', 'Schreiben und Prüfen des Freigabemarkers'] as const;
type Checkpoint = { format: 1; id: string; started: string; stage: number; entries: number; previous: number | null };
export async function savedPolicy(folder: FileWriter) {
  const names = (await folder.names()).filter(name => policyPattern.test(name)).sort();
  const newest = names.at(-1);
  return { names, policy: newest ? checkedPolicy(await unseal(await folder.read(newest))) : defaultWeekPolicy };
}
export async function saveWeeklyValue(folder: FileWriter, kind: 'policy' | 'run' | 'backup' | 'review', value: unknown) {
  const name = 'ka-week-' + kind + '-' + Date.now() + '-' + newId() + '.json', text = await seal(value);
  await folder.create(name, text);
  if (await folder.read(name) !== text) fail('Ein Importlauf-Beleg ließ sich nicht verifizieren.');
}
export async function latestRun(folder: FileWriter) {
  for (const name of (await folder.names()).filter(name => runPattern.test(name)).sort().reverse()) {
    const text = await folder.read(name);
    if (text !== '') return await unseal(text) as WeekRun;
  }
}

export async function interruptedWeek(folder: FileWriter, latest?: WeekRun) {
  for (const name of (await folder.names()).filter(item => checkpointPattern.test(item)).sort().reverse()) {
    const [, stamp, id, stage] = checkpointPattern.exec(name)!;
    if (latest && (latest.id === id || Number(stamp) < Date.parse(latest.at))) return;
    const text = await folder.read(name,4096);
    if (text === '') continue;
    const value = await unseal(text);
    if (!isRecord(value) || !hasKeys(value,['format','id','started','stage','entries','previous']) || value.format !== 1 ||
        value.id !== id || value.stage !== Number(stage) || typeof value.started !== 'string' || Date.parse(value.started) !== Number(stamp) ||
        !Number.isSafeInteger(value.entries) || Number(value.entries)<0 || !(value.previous === null || Number.isSafeInteger(value.previous) && Number(value.previous)>0)) {
      fail('Ein privater Phasenbeleg des Importlaufs ist ungültig.');
    }
    return { ...value as Checkpoint, phase:checkpointPhases[Number(stage)-1] };
  }
}

export type SourceFile = Intake;
type Analysis = { invoiceStream?: boolean; syntheticDevelopment?: boolean; audit: Audit; kpi: Calculation; slicedLw?: SlicedSource[]; failedLw?: LwKind[]; kaFailure?: string; failedKa?: Partial<Record<import('./schema').KaKind,string>>; dependencyWarnings?:string[]; referenceDay?: string; referenceId?: string };
export type IntakeRecord={name:string;path:string;size:number;state:string;archive:string;publication:string};
export type WeekRun = {
  version: 1; at: string; id?: string; performanceId?:string; mode: 'initial' | 'weekly' | 'automatic'; week: string | null; cutoff: string | null;
  sources: Partial<Record<Kind, string>>; status: 'PASS' | 'WARN' | 'BLOCK';
  notes: string[]; phase: string; steps: { phase: string; ms: number; read: number; written: number }[];
  ms: number; unknown: number; outside: number;
  previous: number | null; released: number | null; checkedKpis: number; batch: BatchSnapshot | null;
  archive?: ArchiveResult[]; records?:IntakeRecord[]; referenceOnly?: true; multipartOnly?: true;
};
type Setup = {
  ledger: KaLedger; workspace: FileWriter; results: FileWriter; scope: Scope | null;
  policy: WeekPolicy; files: SourceFile[]; layout: Draft['layout']; design: Design; staffPlans: StaffPlan[]; mappings?: Mapping[]; mappingRevision?: number;
  correction?: { name: string; path?:string; kind: Kind; execution: string; hash: string; previous: string | null }; rollbackResolution?: string;
  signal: AbortSignal; scratch?: ScratchFolder; frozen?: FrozenForecast[];
  parse(file: File, progress: Progress): Promise<{ parsed: Parsed; payload: string }>;
  analyze(cutoff: string, signal: AbortSignal): Promise<Analysis>;
  assertConfiguration(): Promise<void>;
  archive?(source: Intake, entry: Entry): Promise<ArchiveResult>;
  archivePart?(source: Intake, entry: Entry): Promise<ArchiveResult>;
  verifyPartition?(store: KaLedger, entry: Entry): Promise<void>;
  fileStatus?(file: File, state: string): void;
  progress(phase: string, step: number, done?: number, total?: number, unit?: ProgressUnit): void;
};
const accepted = new Set(['Übernommen', 'Verspätet übernommen', 'Korrektur übernommen', 'Dublette']);

function invoiceCalendar(parsed: Parsed, run: WeekRun) {
  const { kind, rows } = parsed.partition;
  if (kind !== 'KA_001' && kind !== 'KA_006') return;
  const yearField = kind === 'KA_001' ? 'JAHR' : 'ANGELEGT_JAHR';
  const weekField = kind === 'KA_001' ? 'KALENDERWOCHE' : 'ANGELEGT_KW';
  let mismatch = 0;
  let index = 0;
  const years = new Map<number, { first: string; last: number }>();
  for (const row of rows) {
    index++;
    const year = cell(kind, row, yearField), wk = cell(kind, row, weekField);
    const y = year === null ? null : Number(year), w = wk === null ? null : Number(wk);
    if (y !== null && y >= 1 && y <= 9999 && !years.has(y)) {
      const prefix = String(y).padStart(4, '0');
      const first = week(prefix + '-01-04');
      years.set(y, { first, last: 1 + (Date.parse(week(prefix + '-12-28')) - Date.parse(first)) / (7 * 86400000) });
    }
    const pair = y === null ? undefined : years.get(y);
    const lastWeek = pair?.last ?? 53;
    if (y !== null && !pair || w !== null && (w < 1 || w > lastWeek)) {
      fail(kind + ': Ungültiges ISO-Jahr oder Kalenderwoche im normalisierten Datensatz ' + numberText(index) + '.');
    }
    const event = cell(kind, row, kind === 'KA_001' ? 'RECHNUNGSDATUM' : 'ANGELEGTAM');
    if (event && pair && w !== null &&
        week(event.slice(0, 10)) !== plusDays(pair.first, (w - 1) * 7)) mismatch++;
  }
  if (mismatch) run.notes.push(kind + ': ' + numberText(mismatch) + ' abweichende ' + (kind === 'KA_001' ? 'Rechnungswochen' : 'Anlagewochen') + ' im Export.');
}

function invoiceControl(parsed: Parsed, mode: WeekPolicy['invoiceMode'], run: WeekRun) {
  if (parsed.partition.kind !== 'KA_001') return;
  const values = new Set(parsed.partition.rows.map(row => cell('KA_001', row, 'EXPORT_TYP')?.trim().toUpperCase() ?? ''));
  if (!values.size) return;
  if (values.has('BASE') && values.has('DELTA')) fail('KA_001: BASE und DELTA sind in derselben Datei gemischt.');
  if (mode === 'delta' && values.has('BASE')) run.notes.push('KA_001: BASE ergänzt den gespeicherten Lieferhinweis DELTA.');
  const unknown = [...values].some(value => value !== 'BASE' && value !== 'DELTA');
  if (unknown && mode !== 'documented-legacy') fail('KA_001: EXPORT_TYP benötigt BASE oder DELTA. Prüfen Sie die Lieferung.');
  if (unknown && !run.notes.includes('KA_001: Alt-Exporttyp gemäß gespeicherter Lieferregel übernommen.')) {
    run.notes.push('KA_001: Alt-Exporttyp gemäß gespeicherter Lieferregel übernommen.');
  }
}

export function checkedBalances(analysis: Analysis) {
  const { audit, kpi: { report } } = analysis;
  for (const dataset of ['backlog', 'booking'] as const) {
    let before: number | null = null;
    for (const { values } of report.series[dataset] ?? []) {
      const { stock, incoming, outgoing, retained } = values;
      if (before !== null && (incoming == null || outgoing == null || retained == null ||
          stock !== retained + incoming || before !== retained + outgoing)) fail('Bestandsbilanz ist widersprüchlich.');
      for (const i of [0, 1]) {
        const [start, enter, into, leave, out, end] = ['before', 'incoming', 'shiftIn', 'outgoing', 'shiftOut', 'after']
          .map(field => values['error' + i + field]);
        if (start != null && enter != null && into != null && leave != null && out != null &&
            end !== start + enter + into - leave - out) fail('Die Fehlergruppenbilanz ist widersprüchlich.');
      }
      if (dataset === 'backlog' && values.planUnknown != null) {
        const planned = Object.entries(values).filter(([field]) => /^plan_20\d{4}$/.test(field))
          .reduce((sum, [, count]) => sum + (count ?? 0), 0);
        if (planned + values.planUnknown !== stock) fail('Die Planmonate ergeben zusammen einen abweichenden Bestand.');
      }
      before = stock;
    }
  }
  for (const point of report.series.joins ?? []) {
    const v = point.values;
    if (v.intersection! > Math.min(v.orders!, v.bookingOrders!) || v.union !== v.orders! + v.bookingOrders! - v.intersection!) {
      fail('Schnittmenge und Vereinigung sind widersprüchlich.');
    }
  }
  for (const row of audit.series) {
    const f = row.forecast;
    if (f && BigInt(f.regular) + BigInt(f.infinite) + BigInt(f.open) > BigInt(f.weight)) fail('Forecastgewichte sind widersprüchlich.');
  }
  return Object.values(kpis).filter(definition => report.series[definition.source]?.some(point =>
    definition.fields.some(([field]) => point.values[field] != null))).length;
}

const inputKey = (kind: Kind, day: string, hash: string) => kind + '/' + day + '/' + hash;
type InputRecord = { kind: Kind; day: string; hash: string };
const inputReceiptName = (hash: string) => 'ka-week-input-' + hash + '.json';
export const inputReceiptPattern = /^ka-week-input-[a-f0-9]{64}\.json$/;

async function saveInputReceipt(folder: FileWriter, fingerprint: string, inputs: InputRecord[]) {
  const text = await seal({ version: 1, occurrence: newId(), fingerprint, inputs });
  const sha = await digest(text), name = inputReceiptName(sha);
  await folder.create(name, text);
  if (await folder.read(name) !== text) fail('Die privaten Freigabe-Eingangsbelege konnten nicht bestätigt werden.');
  return sha;
}

async function verifiedInputs(folder: FileWriter, weekly: WeekRelease | undefined) {
  if (weekly?.rule !== 3) return [];
  const text = await folder.read(inputReceiptName(weekly.receipt));
  if (await digest(text) !== weekly.receipt) fail('Ein privater Eingangsbeleg zur Freigabe ist verändert.');
  const receipt = await unseal(text);
  if (!isRecord(receipt) || receipt.version !== 1 || receipt.fingerprint !== weekly.fingerprint ||
      !Array.isArray(receipt.inputs) || !receipt.inputs.every(input => isRecord(input) &&
        types.includes(input.kind as Kind) && isoDate(String(input.day)) && isHash(input.hash))) {
    fail('Ein privater Eingangsbeleg stimmt nicht mit der Freigabe überein.');
  }
  return receipt.inputs as InputRecord[];
}

export async function runWeek(api: Setup): Promise<WeekRun> {
  const started = performance.now(), { ledger, files, policy, signal } = api;
  const id = newId(), startedAt = Date.now();
  const run: WeekRun = { version: 1, id, ...(activeTrace?{performanceId:activeTrace.value.id}:{}), at: new Date(startedAt).toISOString(), mode: 'automatic', week: null, cutoff: null, sources: {},
    status: 'BLOCK', notes: [], phase: 'Dateien prüfen', steps: [], ms: 0, previous: null, released: null, checkedKpis: 0,
    unknown: 0, outside: 0, batch: null };
  const records=new Map(files.filter(s=>/\.csv$/i.test(s.file.name)).map(source=>[source.file,{name:source.file.name,path:source.relativePath??source.file.name,size:source.file.size,state:identity(source.file.name)?'In der Warteschlange':'Nicht unterstützt',archive:'Kein bestätigtes Archiv',publication:'Noch nicht bestätigt'}]));run.records=[...records.values()];
  const verifiedSources = new Map<File, string>();
  const unpublishedKinds = new Set<Kind>();
  let publishedInputs = new Set<string>();
  let publishedReceipt = false;
  const fileStatus=(file:File,state:string)=>{const record=records.get(file);if(record)record.state=state;api.fileStatus?.(file,state);};
  const complete = async () => {
    for (const [file, record] of records) {
      if (['In der Warteschlange','Datei wird gelesen','Validierung','Speichern und rücklesen'].includes(record.state)) {
        record.state = signal.aborted ? 'Abgebrochen' : 'Nicht verarbeitet';
      }
      const source = identity(file.name);
      const hash = verifiedSources.get(file);
      if (!source || !hash || !accepted.has(record.state) && !record.state.startsWith('BASE-Teil')) continue;
      if (publishedInputs.has(inputKey(source.kind, source.execution, hash))) {
        record.publication = 'Version ' + run.released + ' bestätigt';
      } else if (run.referenceOnly && source.kind === 'REF_001') {
        record.publication = 'Systemreferenz gespeichert · Fachfreigabe entfällt';
      } else if (run.released === null || unpublishedKinds.has(source.kind)) {
        record.publication = 'Gespeichert · Freigabe offen';
      } else {
        record.publication = publishedReceipt ? 'Gespeichert · keine aktive Revision dieser Freigabe' :
          'Gespeichert · Altfreigabe ohne dateibezogenen Eingangsbeleg';
      }
    }
    run.ms = performance.now() - started;
    await saveWeeklyValue(api.workspace, 'run', run);
    return run;
  };
  let mark = started, io = { ...ledger.io };
  const measure = (phase: string) => {
    const now = performance.now();
    run.steps.push({ phase, ms: now - mark, read: ledger.io.read - io.read, written: ledger.io.written - io.written });
    mark = now;
    io = { ...ledger.io };
  };
  const phase = (name: string, step: number) => {
    signal.throwIfAborted();
    run.phase = name;if(step>=3&&activeTrace)activeTrace.value.currentFile='';
    api.progress(name, step);
  };
  let lastCheckpoint = 0;
  const checkpoint = async (stage: number) => {
    if (stage <= lastCheckpoint) return;
    signal.throwIfAborted();
    const name = `ka-week-checkpoint-${startedAt}-${id}-${stage}.json`;
    const value: Checkpoint = { format:1, id, started:run.at, stage, entries:ledger.active().length, previous:run.previous };
    const content = await seal(value);
    await api.workspace.create(name,content);
    if (await api.workspace.read(name,4096) !== content) fail('Ein privater Phasenbeleg konnte nicht bestätigt werden.');
    lastCheckpoint = stage;
  };
  try {
    phase('Eingang und Lieferregeln prüfen', 1);
    checkedPolicy(policy);
    await ledger.assertUnchanged();
    await checkScope(api.workspace, api.scope);
    await checkScope(api.results, api.scope);
    const old = await releaseIndex(api.results, 'latest');
    run.previous = old.versions[0]?.generation ?? null;
    if (old.readLimit) fail(old.readLimit);
    if (old.incomplete) run.notes.push('Leere Freigabedateien aus früheren Unterbrechungen bleiben erhalten. Nur vollständige geprüfte Marker gelten als veröffentlicht.');
    if (old.versions.some(version => Boolean(version.pilot) !== Boolean(api.scope)) || old.conflict || old.rejected) fail('Der Ergebnisordner enthält widersprüchliche oder beschädigte Freigaben. Prüfen Sie ihn unter Freigabe und Rückfall.');
    const assignments=await matchAssignments(api.workspace,files.map(s=>s.file),signal);
    const multipart = files.filter(source => assignments.has(source.file)||basePartIdentity(source.file.name));
    const known = files.flatMap(source => {
      if (assignments.has(source.file)||basePartIdentity(source.file.name)) return [];

      const id = identity(source.file.name);
      if (!id) { run.unknown++; const record=records.get(source.file); if(record) record.state=filenameDiagnostic(source.file.name); return []; }
      return [{ ...source, ...id }];
    });
    const selected = known;
    if (old.versions[0]?.rollbackOf && !api.rollbackResolution?.trim()) fail('Nach einem Rückfall bleibt die automatische Veröffentlichung gesperrt. Prüfen oder korrigieren Sie den Datenstand und bestätigen Sie die Auflösung mit einem Grund im Ausnahmebereich.');
    if (run.unknown) run.notes.push(numberText(run.unknown) + ' nicht unterstützte Dateien wurden ignoriert.');
    measure('Bestandsprüfung und Eingang');
    phase('CSV prüfen und speichern', 2);
    await checkpoint(1);
    await ledger.finishPending();
    let receivedPart = false;
    if (api.scratch) {
      phase('LW_003 BASE-Teile prüfen', 2);
      const batch = await applyBaseParts(multipart, {
        ledger, workspace: api.workspace, scratch: api.scratch, signal, assignments, correction: api.correction,
        parse: api.parse, archivePart: api.archivePart && (async (source, entry) => {
          await checkpoint(2);
          return api.archivePart!(source,entry);
        }),
        progress: (name, done, total) => api.progress(name, 2, done, total),
      });
      run.notes.push(...batch.notes);
      for (const [file, state] of batch.statuses) fileStatus(file, state);
      for (const [file, hash] of batch.hashes) verifiedSources.set(file, hash);
      for (const [file, state] of batch.archived) records.get(file)!.archive = state;
      if (batch.archive.length) run.archive = batch.archive;
      receivedPart = batch.received;
    } else if (multipart.length) {
      run.notes.push('Mehrteiliger BASE benötigt einen verbundenen privaten Datenordner.');
    }
    const sources = new Map(selected.map(item => [item.file, item]));
    if (sources.size) {
      const items = queue(selected.map(item => item.file));
      const confirmations = new Map<File, { hash: string; correction: boolean }>();
      if (api.correction && !basePartIdentity(api.correction.name)) {
        const c = api.correction, chosen = items.find(item => item.file.name === c.name && item.meta.kind === c.kind && item.meta.execution === c.execution && (!c.path || sources.get(item.file)?.relativePath===c.path));
        const prior = ledger.entries.findLast(entry => entry.kind === c.kind && entry.execution === c.execution &&
          (c.kind !== 'REF_001' || sameReferenceVersion(entry.source?.originalName, c.name)));
        if (!chosen || (prior?.id ?? null) !== c.previous || await hashFile(chosen.file) !== c.hash) fail('Die gewählte Korrektur oder ihr Vorgänger wurde geändert. Prüfen Sie die Konfliktdatei erneut.');
        confirmations.set(chosen.file, { hash: c.hash, correction: Boolean(prior) });
        await saveWeeklyValue(api.workspace, 'review', { correction: c, at: new Date().toISOString() });
      }
      run.batch = await execute(items, 'Ordner', {
        ledger, journal: new BatchJournal(api.workspace),
        parse: async (file, progress) => {
          const limit = streamInputLimit(identity(file.name)?.kind ?? null);
          if (!file.size) fail('Datei prüfen · 0 Byte. Eine gefüllte CSV-Datei wählen.');
          if (file.size > limit) fail(limitMessage('Import vorbereiten',file.size,limit,'Byte'));
          const result = await api.parse(file, (name, done, total) => progress({ phase: name, done, total }));
          signal.throwIfAborted();
          progress({ phase: 'Original rücklesen', done: 0, total: file.size });
          const again = await sources.get(file)!.reread();
          if(again.size!==file.size||again.lastModified!==file.lastModified)fail('Die Datei hat sich während des Laufs verändert. Warten Sie auf den abgeschlossenen Export und starten Sie erneut.');
          const originalHash=await hashFile(again,(_,done,total)=>progress({phase:'Original rücklesen',done,total}),signal);progress({phase:'Original rückgelesen',done:again.size,total:again.size});
          if (originalHash !== result.parsed.hash) {
            fail('Die Datei hat sich während des Laufs verändert. Warten Sie auf den abgeschlossenen Export und starten Sie erneut.');
          }
          invoiceCalendar(result.parsed, run);
          invoiceControl(result.parsed, policy.invoiceMode, run);
          const bound = policy.limits?.[result.parsed.partition.kind];
          const rows = result.parsed.storedRows??result.parsed.partition.rows.length;
          if (bound && (bound.minimum !== null && rows < bound.minimum || bound.maximum !== null && rows > bound.maximum)) {
            fail('Die Datei liegt außerhalb der gespeicherten fachlichen Zeilengrenzen.');
          }
          verifiedSources.set(file, result.parsed.hash);
          return result;
        },
        progress: (index, item) => {const file=items[index].file;if(activeTrace)activeTrace.value.currentFile=file.name;fileStatus(file,/Speichern/.test(item.phase)?'Speichern und rücklesen':/Datei lesen|Original rücklesen/i.test(item.phase)?'Datei wird gelesen':'Validierung');const label = importPhaseLabel(item.phase);
          const unit: ProgressUnit | undefined = label.endsWith(' · Byte') ? 'Byte' :
            /Datensätze/.test(label) ? 'Datensätze' : /Partitionen/.test(label) ? 'Partitionen' : undefined;
          api.progress((items[index].meta.kind ?? 'CSV')+' · '+label, 2, item.done, item.total, unit);},
        result: (index,result) => {if(activeTrace){activeTrace.current.rows=result.readRows;activeTrace.current.acceptedRows=result.acceptedRows;activeTrace.current.rejectedRows=result.validRows!==null?0:null;activeTrace.current.duplicateRows=result.duplicates;if(result.state==='Abgebrochen')activeTrace.current.state='unterbrochen';else if(['Fehler','Speicherung prüfen'].includes(result.state))activeTrace.current.state='fehlgeschlagen';}fileStatus(items[index].file,result.state);
          api.progress((result.kind ?? 'CSV') + ' · ' + result.state + (result.acceptedRows === null ? '' : ' · Übernommene Datensätze: ' + numberText(result.acceptedRows)) + ' · Dateien bearbeitet', 2, index + 1, selected.length, 'Dateien');}, begun: () => {},
        aborted: () => signal.aborted,
      }, confirmations);
      if (api.archive && !signal.aborted && run.batch.end?.state === 'Beendet') {
        await checkpoint(2);
        run.archive ??= [];
        await ledger.assertUnchanged();
        const reopened = await new KaLedger(api.workspace).open();
        reopened.assertReadableHistory();
        for (const [index, item] of items.entries()) {
          if (signal.aborted) break;
          if (!accepted.has(run.batch.results[index].state)) continue;
          const source = sources.get(item.file)!;
          const entry = reopened.entries.find(candidate => candidate.hash === verifiedSources.get(item.file) &&
            candidate.kind === source.kind && candidate.execution === source.execution);
          if (!entry) continue;
          if(activeTrace)activeTrace.value.currentFile=source.relativePath??source.file.name;api.progress('Archivkopien und Historie prüfen', 2, index, items.length, 'Dateien');
          try {
            if(api.verifyPartition)await api.verifyPartition(reopened,entry);else await reopened.verify(entry);
            const archived=await api.archive(source,entry);run.archive.push(archived);const record=records.get(item.file);if(record)record.archive=archived.detail;
          } catch {
            run.archive.push({ kind: entry.kind, execution: entry.execution, state: 'open', detail: 'Historischer Inhalt konnte nicht geprüft werden.' });
          }
        }
        if (run.archive.some(item => item.state !== 'archived')) run.notes.push('Einzelne Archiveingänge sind noch offen.');
      }
      signal.throwIfAborted();
      if (run.batch.end?.state !== 'Beendet') fail('Der Import konnte nicht vollständig bestätigt werden. Öffnen Sie den Datenordner erneut.');
      const sum = totals(run.batch.results);
      for (const result of run.batch.results.filter(result => !accepted.has(result.state))) {
        run.notes.push([result.kind, result.execution, result.state, result.detail].filter(Boolean).join(' · '));
      }
      if (run.batch.results.some(result => result.duplicates)) run.notes.push('Identische Zeilen innerhalb einer Datei wurden zusammengeführt.');
      if (sum.successful === 0 && !sum.duplicate && !ledger.active().length && !receivedPart) fail('Es gibt keine überprüfte Lieferung.');
    }
    const active = ledger.active();
    if (!active.length && (receivedPart || multipart.length && run.notes.length)) {
      run.multipartOnly = true;
      run.status = receivedPart ? 'WARN' : 'BLOCK';
      run.phase = 'BASE-Teile geprüft · vollständige Gruppe erforderlich';
      return complete();
    }
    if (!active.length) fail('Es gibt noch keinen gültigen Quellstand für eine Freigabe.');
    const coverage: Partial<Record<Kind, { first: string; count: number }>> = {};
    const countedSources=new Set<string>();
    for (const entry of active) {
      if(countedSources.has(entry.kind+'/'+entry.execution))continue;countedSources.add(entry.kind+'/'+entry.execution);
      run.sources[entry.kind] = entry.execution;
      const previous = coverage[entry.kind];
      coverage[entry.kind] = { first: previous?.first ?? entry.execution, count: (previous?.count ?? 0) + 1 };
    }
    const onlyReferenceFiles = selected.length > 0 && !multipart.length && !receivedPart &&
      selected.every(source => source.kind === 'REF_001');
    if (active.every(entry => entry.kind === 'REF_001') || onlyReferenceFiles) {
      measure('Import und Kontrolllesen');
      phase('Gespeicherte Systemreferenz prüfen', 3);
      await checkpoint(3);
      for (const entry of active.filter(entry => entry.kind === 'REF_001')) {
        signal.throwIfAborted();
        if (api.verifyPartition) await api.verifyPartition(ledger, entry);
        else await ledger.verify(entry);
      }
      await ledger.assertUnchanged();
      await api.assertConfiguration();
      signal.throwIfAborted();
      measure('Referenzprüfung');

      run.referenceOnly = true;
      run.status = run.notes.length ? 'WARN' : 'PASS';
      run.phase = 'Systemreferenz gespeichert';
      run.notes.push(active.some(entry => entry.kind !== 'REF_001') ?
        'Systemreferenz gespeichert. Berechnung und Freigabe aus gespeicherten Daten können getrennt fortgesetzt werden.' :
        'Es liegen nur Systemreferenzen vor. Eine Fachfreigabe ist noch nicht erforderlich.');
      api.progress(run.phase, 6);
      return complete();
    }
    run.cutoff = active.at(-1)!.execution;
    const target = week(run.cutoff);
    run.week = target;
    for (const kind of types) {
      const day = run.sources[kind];
      if (!day) run.notes.push(kind + ': Keine Quelle verfügbar.');
      else if (week(plusDays(day, -policy.deliveries[kind].offset)) < target && policy.deliveries[kind].cadence === 'weekly') {
        run.notes.push(kind + ': Älterer erfasster Quellstand ' + day + '.');
      }
    }
    measure('Import und Kontrolllesen');
    phase('Historie, Kennzahlen und Forecast berechnen', 3);
    await checkpoint(3);
    const analysis = await api.analyze(run.cutoff, signal);
    if(analysis.dependencyWarnings?.length)run.notes.push(...analysis.dependencyWarnings);
    if (analysis.syntheticDevelopment) {
      if (api.scope) fail('Entwicklungsauswertungen sind im Pilotprofil gesperrt.');
      run.notes.push('Synthetische Entwicklungsfreigabe. Rechnungswerte und kombinierte Filter werden geprüft. Quellübergreifende Verknüpfungen und weitere Detailansichten sind noch nicht vollständig.');
    }
    if (analysis.invoiceStream) run.notes.push('KA_001 · Quellenübergreifende Verknüpfungen und weitere Detailansichten sind noch nicht vollständig.');
    if (analysis.referenceDay) {
      run.sources.REF_001 = analysis.referenceDay;
      coverage.REF_001 = { first: analysis.referenceDay, count: 1 };
    }
    const kaStatus: NonNullable<Draft['kaStatus']> = {};
    for (const [kind,reason] of Object.entries(analysis.failedKa ?? {}) as [import('./schema').KaKind,string][]) {
      if (analysis.kpi.report.cube?.sources[kind] || analysis.kpi.report.cubeBlocks?.[kind] ||
          analysis.audit.series.some(row=>row.totals[kind]!==null))
        fail(kind + ': Fehlgeschlagene Quelle darf keine ungeprüften Ergebnisse enthalten.');
      unpublishedKinds.add(kind);
      delete run.sources[kind];
      delete coverage[kind];
      kaStatus[kind] = 'missing';
      run.notes.push(kind + ' · Berechnung fehlgeschlagen. ' +
        (kind==='KA_001' && analysis.invoiceStream ? 'Früherer Quellstand wird geprüft. ' : 'Kein geprüfter Quellstand verfügbar. ') + reason);
    }
    run.checkedKpis = checkedBalances(analysis);
    function holdKa(reason: string) {
      for (const kind of kaTypes) {
        unpublishedKinds.add(kind);
        delete run.sources[kind];
        delete coverage[kind];
      }
      run.notes.push('Kundenabrechnung · Freigabe offen. ' + reason);
    }

    if (analysis.kaFailure) holdKa(analysis.kaFailure);

    if (Object.values(analysis.audit.gaps).some(gaps => gaps.length)) run.notes.push('Fehlende historische Wochen bleiben als Lücken sichtbar.');
    if (analysis.audit.series.some(row => row.forecast && (row.forecast.openRows || row.forecast.infiniteRows))) {
      run.notes.push('Nicht terminierbare oder unendliche Fristen sind getrennt ausgewiesen.');
    }
    if (analysis.audit.series.some(row => row.links.mismatch || row.links.unknownContract || row.links.chronology)) {
      run.notes.push('Unvollständige oder abweichende Zuordnungen sind getrennt ausgewiesen.');
    }
    measure('Berechnung und Bilanzkontrolle');
    phase('Freigabeentwurf prüfen', 4);
    await checkpoint(4);
    const checked = new Set(active.map(entry => entry.payloadHash));
    for (const entry of ledger.entries) {
      signal.throwIfAborted();
      if (checked.has(entry.payloadHash)) continue;
      if(api.verifyPartition)await api.verifyPartition(ledger,entry);else await ledger.verify(entry);
      checked.add(entry.payloadHash);
    }
    const slicedLw: SlicedSource[] = [];
    const failedLw = new Set(analysis.failedLw);
    for (const source of analysis.slicedLw ?? []) {
      signal.throwIfAborted();
      try {
        slicedLw.push(await copySlices(api.workspace, api.results, source));
      } catch (error) {
        signal.throwIfAborted();
        run.notes.push(source.source + ' · Ergebnisabschnitte konnten nicht bestätigt werden. ' + (error instanceof Error ? error.message : 'Ordnerzugriff prüfen.'));
        failedLw.add(source.source);
      }
    }
    // Independent block sources can be verified separately. If one fails,
    // retain only verified sources and withhold potentially dependent series.
    // Legacy reports without independent blocks still use the conservative
    // all-KA failure path below.
    let independentBlocksChecked = false;
    const segmented = analysis.kpi.report.cubeBlocks;
    const inlineSources = analysis.kpi.report.cube?.sources ?? {};
    const independentSourceCount = new Set([...Object.keys(segmented ?? {}), ...Object.keys(inlineSources)]).size;
    const separateSources = segmented && Object.keys(segmented).every(kind => !Object.hasOwn(inlineSources,kind));
    if (!analysis.kaFailure && analysis.kpi.report.version === 2 && segmented && separateSources && independentSourceCount > 1) {
      independentBlocksChecked = true;
      const failed = new Set<import('./schema').KaKind>();
      const copied: typeof segmented = {};
      let periods = analysis.kpi.report.periodBlocks;
      if (periods) {
        try { periods = await copyPeriodBlocks(api.workspace,api.results,periods); }
        catch { signal.throwIfAborted(); failed.add('KA_001'); periods = undefined; }
      }
      for (const [kind,index] of Object.entries(segmented) as [import('./schema').KaKind, NonNullable<typeof segmented[import('./schema').KaKind]>][]) {
        signal.throwIfAborted();
        if (failed.has(kind)) continue;
        try { copied[kind] = await copyCubeBlocks(api.workspace,api.results,index); }
        catch { signal.throwIfAborted(); failed.add(kind); }
      }
      if (failed.size) {
        const report = analysis.kpi.report;
        const sources = {...report.cube!.sources};
        const prior = old.selected;
        const recovered = new Set<import('./schema').KaKind>();
        for (const kind of failed) {
          delete sources[kind];
          delete copied[kind];
          delete run.sources[kind];
          delete coverage[kind];
          unpublishedKinds.add(kind);
          const previousIndex = prior?.kpi?.cubeBlocks?.[kind];
          const previousWeek = prior?.weekly;
          if (previousIndex && previousWeek && previousWeek.rule !== 1 && previousWeek.sources[kind] && previousWeek.coverage[kind]) {
            try {
              const receipts = await verifiedInputs(api.workspace,previousWeek);
              if (!receipts.some(input=>input.kind===kind)) fail('Der frühere KA-Quellenbeleg fehlt.');
              const index = await copyCubeBlocks(api.results,api.results,previousIndex);
              let previousPeriods = periods;
              if (kind === 'KA_001') {
                if (!prior?.kpi?.periodBlocks) fail('Die früheren Rechnungsperioden fehlen.');
                previousPeriods = await copyPeriodBlocks(api.results,api.results,prior.kpi.periodBlocks);
              }
              signal.throwIfAborted();
              copied[kind] = index;
              periods = previousPeriods;
              run.sources[kind] = previousWeek.sources[kind];
              coverage[kind] = previousWeek.coverage[kind];
              recovered.add(kind);
            } catch { signal.throwIfAborted(); }
          }
          kaStatus[kind] = recovered.has(kind) ? 'stale' : 'missing';
          run.notes.push(kind + ' · Ergebnisblöcke konnten nicht geprüft oder gespeichert werden. ' +
            (recovered.has(kind) ? 'Letzter geprüfter Quellstand bleibt verfügbar.' : 'Kein geprüfter Quellstand verfügbar.'));
        }
        const invoiceValid = (!failed.has('KA_001') || recovered.has('KA_001')) && Boolean(copied.KA_001 || sources.KA_001);
        const invoiceSeries = new Set(['output','created','invoiceStats','outputWeek','outputMonth','outputYear']);
        const invoiceReport = recovered.has('KA_001') ? prior!.kpi! : report;
        const series: typeof report.series = invoiceValid ? Object.fromEntries(Object.entries(invoiceReport.series).filter(([key])=>invoiceSeries.has(key))) : {};
        if (series.invoiceStats) series.invoiceStats = series.invoiceStats.map(point=>({...point,values:Object.fromEntries(
          Object.entries(point.values).filter(([field])=>field!=='backtests' && field!=='mae'))}));
        const available = (kind: import('./schema').KaKind) => (!failed.has(kind) || recovered.has(kind)) && Boolean(copied[kind] || sources[kind]);
        const sourceReport = (kind: import('./schema').KaKind) => recovered.has(kind) ? prior!.kpi! : report;
        const fresh = (kind: import('./schema').KaKind) => available(kind) && !recovered.has(kind);
        if (fresh('KA_003') && fresh('KA_006')) {
          for (const key of ['joins','orderLinks'] as const) if (report.series[key]) series[key] = report.series[key];
        }
        if (fresh('KA_001') && fresh('KA_006')) {
          for (const key of ['bookingLinks','bookingLinksWeekly'] as const) if (report.series[key]) series[key] = report.series[key];
        }
        if (available('KA_003')) {
          for (const key of ['backlog','backlogWeekly'] as const) {
            const points = sourceReport('KA_003').series[key];
            // Booking evidence joins KA001 with KA003 and must not be mixed
            // across a failed or recovered source boundary.
            if (points) series[key] = fresh('KA_001') && fresh('KA_003') ? points : points.map(point=>({...point,values:Object.fromEntries(
              Object.entries(point.values).filter(([field])=>!/^booked(?:Evidence|Group)/.test(field)))}));
          }
        }
        if (available('KA_006')) for (const key of ['booking','bookingWeekly'] as const) {
          const points = sourceReport('KA_006').series[key]; if (points) series[key] = points;
        }
        if (available('KA_005')) for (const key of ['terms','forecastStats'] as const) {
          const points = sourceReport('KA_005').series[key]; if (points) series[key] = points;
        }
        analysis.kpi.report = {...report, cube:{...report.cube!,sources}, series,
          ...(Object.keys(copied).length ? {cubeBlocks:copied} : {cubeBlocks:undefined}),
          ...(invoiceValid && periods ? {periodBlocks:periods} : {periodBlocks:undefined})};
        if (!analysis.kpi.report.cubeBlocks) delete analysis.kpi.report.cubeBlocks;
        if (!analysis.kpi.report.periodBlocks) delete analysis.kpi.report.periodBlocks;
        const oldRows = analysis.audit.series;
        const oldByDay = new Map(oldRows.map(row=>[row.execution,row]));
        const previousByDay = new Map((prior?.rows ?? []).map(row=>[row.date,row]));
        const empty = analysisSession(analysis.audit.month,analysis.audit.filter);
        const dates = new Set([...oldRows.map(row=>row.execution),...(recovered.size ? previousByDay.keys() : [])]);
        for (const day of [...dates].sort()) empty.add([{kind:'LW_003',execution:day,rows:[]}]);
        analysis.audit = empty.finish();
        for (const row of analysis.audit.series) {
          const previous = oldByDay.get(row.execution);
          const older = previousByDay.get(row.execution);
          for (const kind of kaTypes) {
            if (recovered.has(kind)) row.totals[kind] = older?.totals[kind] ?? null;
            else if (!failed.has(kind)) row.totals[kind] = previous?.totals[kind] ?? null;
          }
          if (invoiceValid) row.deltaStock = recovered.has('KA_001') ? older?.deltaStock ?? null : previous?.deltaStock ?? null;
        }
        run.checkedKpis = checkedBalances(analysis);
      } else {
        analysis.kpi.report = {...analysis.kpi.report,cubeBlocks:copied,...(periods?{periodBlocks:periods}:{})};
      }
    }
    if (!independentBlocksChecked && (analysis.kpi.report.periodBlocks || analysis.kpi.report.cubeBlocks)) {
      try {
        if (analysis.kpi.report.periodBlocks) analysis.kpi.report.periodBlocks = await copyPeriodBlocks(api.workspace,api.results,analysis.kpi.report.periodBlocks);
        const indexes = {...analysis.kpi.report.cubeBlocks};
        for (const [kind,index] of Object.entries(indexes)) {
          signal.throwIfAborted();
          indexes[kind as import('./schema').KaKind] = await copyCubeBlocks(api.workspace,api.results,index!);
        }
        if (analysis.kpi.report.cubeBlocks) analysis.kpi.report = {...analysis.kpi.report,cubeBlocks:indexes};
      } catch {
        signal.throwIfAborted();
        analysis.kaFailure = 'KA-Ergebnisblöcke konnten nicht geprüft oder gespeichert werden.';
        holdKa(analysis.kaFailure);
        const {lw} = analysis.kpi.report;
        analysis.kpi.report = {version:1,series:{},...(lw?{lw}:{})};
        // KA series include cross-source metrics. Keep none when a dependency
        // failed verification. Use dates only so LW still has a report cutoff.
        const empty = analysisSession(analysis.audit.month,analysis.audit.filter);
        for (const row of analysis.audit.series) empty.add([{kind:'LW_003',execution:row.execution,rows:[]}]);
        analysis.audit = empty.finish();
        run.checkedKpis = 0;
      }
    }
    if ((analysis.kaFailure || analysis.failedKa?.KA_001) && analysis.invoiceStream) {
      const prior=old.selected, report=prior?.kpi, index=report?.cubeBlocks?.KA_001;
      let recovered=false;
      if(index && report?.version===2 && report.profile==='ka-0.4.7-finance-v2' && report.periodBlocks && prior?.weekly && prior.weekly.rule!==1 && prior.weekly.sources.KA_001 && prior.weekly.coverage?.KA_001){
        try {
          const receipts=await verifiedInputs(api.workspace,prior.weekly);
          if(!receipts.some(input=>input.kind==='KA_001'))fail('Der frühere KA-Quellenbeleg fehlt.');
          const periodBlocks=await copyPeriodBlocks(api.results,api.results,report.periodBlocks);
          const invoice=await copyCubeBlocks(api.results,api.results,index);
          signal.throwIfAborted();
          const current=analysis.kpi.report, {lw}=current;
          const series={...current.series,...Object.fromEntries(['output','created','invoiceStats'].map(key=>[key,report.series[key as keyof typeof report.series]??[]]))};
          if (series.invoiceStats) series.invoiceStats = series.invoiceStats.map(point=>({...point,values:Object.fromEntries(
            Object.entries(point.values).filter(([field])=>field!=='backtests' && field!=='mae'))}));
          analysis.kpi.report={version:2,profile:report.profile,cube:current.version===2&&current.cube?current.cube:{version:4,profile:report.profile,sources:{}},
            cubeBlocks:{...current.cubeBlocks,KA_001:invoice},periodBlocks,series,...(lw?{lw}:{})};
          run.sources.KA_001=prior.weekly.sources.KA_001;
          coverage.KA_001=prior.weekly.coverage.KA_001;
          for(const oldRow of prior.rows.filter(row=>row.totals.KA_001!==null)){
            let row=analysis.audit.series.find(item=>item.execution===oldRow.date);
            if(!row){const empty=analysisSession(analysis.audit.month,analysis.audit.filter);empty.add([{kind:'LW_003',execution:oldRow.date,rows:[]}]);row=empty.finish().series[0];analysis.audit.series.push(row);}
            row.totals.KA_001=oldRow.totals.KA_001;
            row.deltaStock=oldRow.deltaStock;
          }
          analysis.audit.series.sort((a,b)=>a.execution.localeCompare(b.execution));
          recovered=true;
        } catch {signal.throwIfAborted();}
      }
      kaStatus.KA_001=recovered?'stale':'missing';
      run.notes.push('KA_001 · '+(recovered?'Letzter geprüfter Rechnungsstand bleibt verfügbar.':'Kein geprüfter Rechnungsstand verfügbar.'));
    }
    const lwStatus: NonNullable<Draft['lwStatus']> = {};
    for (const kind of failedLw) {
      unpublishedKinds.add(kind);
      const prior = old.selected;
      const previousIndex = prior?.slicedLw?.find(index => index.source === kind);
      let stale = false;
      if (previousIndex) {
        try {
          for await (const _ of readSlices(api.results, previousIndex)) signal.throwIfAborted();
          slicedLw.push(await copySlices(api.results,api.results,previousIndex));
          stale = true;
        } catch { signal.throwIfAborted(); }
      } else {
        const previousSource = prior?.kpi?.lw?.sources[kind];
        if (previousSource) {
          const lw = analysis.kpi.report.lw ??= { version: 1, calculation: 'lw-051.1', sources: {}, overlap: [] };
          lw.sources[kind] = previousSource;
          lw.overlap = [];
          stale = true;
        }
      }
      const previousSource = previousIndex?.metadata ?? prior?.kpi?.lw?.sources[kind];
      const days = previousSource?.provenance?.nominalDates ?? previousSource?.observed;
      if (stale && days?.length) {
        run.sources[kind] = days.at(-1)!;
        coverage[kind] = { first: days[0], count: days.length };
      } else {
        delete run.sources[kind];
        delete coverage[kind];
      }
      lwStatus[kind] = stale ? 'stale' : 'missing';
      run.notes.push(kind + ' · Neue Berechnung oder Freigabe fehlgeschlagen. ' +
        (stale ? 'Letzter geprüfter Quellstand bleibt verfügbar.' : 'Kein freigegebener Quellstand verfügbar.'));
    }
    if (!Object.keys(run.sources).some(kind => kind !== 'REF_001')) fail('Keine gültige Fachquelle verfügbar. Gespeicherte Eingänge bleiben erhalten.');
    const content = { ...makeDraft(analysis.audit, api.layout, analysis.kpi.report, api.design),
      ...(slicedLw.length ? { slicedLw } : {}), ...(failedLw.size ? { lwStatus } : {}), ...(Object.keys(kaStatus).length ? { kaStatus } : {}),
      ...(api.frozen?.length ? { frozen: api.frozen } : {}) };
    const checksum = jsonFingerprint(['lw-fixed-kpi-1',content, active.map((entry: Entry) => [entry.kind, entry.execution, entry.payloadHash]),
      api.policy, api.staffPlans, api.mappings ?? [], api.scope?.profile ?? 'synthetic', target, __KA_VERSION__]);
    const common = { week: target, cutoff: run.cutoff, sources: run.sources, coverage, fingerprint: checksum,
      program: __KA_VERSION__, policyHash: await digest(json(api.policy)), mappingRevision: api.mappingRevision ?? 0 };
    const beforeCommit = async () => {
      signal.throwIfAborted();
      await ledger.assertUnchanged();
      await api.assertConfiguration();
      await checkScope(api.results, api.scope);
      signal.throwIfAborted();
    };
    await beforeCommit();
    if (api.rollbackResolution?.trim() && old.versions[0]?.rollbackOf) await saveWeeklyValue(api.workspace, 'review', { rollback: old.versions[0].id, reason: api.rollbackResolution.trim(), at: new Date().toISOString(), fingerprint: checksum });
    const previous = old.selected;
    const legacyUnchanged = !analysis.kaFailure && previous?.kpi?.version === analysis.kpi.report.version && previous?.weekly?.rule === 1 && active.every(entry => entry.importedAt <= previous.at) &&
      !totals(run.batch?.results ?? []).successful &&
      previous.weekly.policyHash === common.policyHash && previous.weekly.mappingRevision === common.mappingRevision &&
      previous.layout === api.layout && json(previous.design) === json(api.design) &&
      (previous.kpi?.series.invoiceStats?.at(-1)?.values.financeRevision ?? null) ===
        (analysis.kpi.report.series.invoiceStats?.at(-1)?.values.financeRevision ?? null) &&
      json(previous.frozen ?? []) === json(api.frozen ?? []) &&
      types.every(kind => previous.weekly?.sources[kind] === run.sources[kind] &&
        previous.rows.filter(row => (row.totals as Partial<Record<Kind,number|null>>)[kind] !== null).length === coverage[kind]?.count);
    if (!legacyUnchanged && previous?.weekly?.fingerprint !== checksum) {
      const inputs = active.filter(entry => !unpublishedKinds.has(entry.kind) &&
        (entry.kind !== 'REF_001' || !analysis.referenceId || entry.id === analysis.referenceId)).flatMap(entry =>
        [entry.hash, ...entry.baseGroup?.parts ?? []].map(hash => ({ kind: entry.kind, day: entry.execution, hash })));
      if (failedLw.size || Object.values(kaStatus).includes('stale')) {
        const previousInputs = await verifiedInputs(api.workspace, previous?.weekly);
        inputs.push(...previousInputs.filter(input => lwStatus[input.kind as LwKind] === 'stale' || kaStatus[input.kind as import('./schema').KaKind] === 'stale'));
      }
      const receipt = await saveInputReceipt(api.workspace, checksum, inputs);
      const weekly: WeekRelease = { rule: 3, ...common, receipt };
      const proposal = checkedDraft({ ...content, weekly, ...(api.scope ? { pilot: true } : {}) });
      // The weekly flow rebuilds from the verified ledger after interruption.
      // Its input receipt and phase checkpoint suffice before the atomic marker.
      measure('Freigabeentwurf geprüft');
      phase('Freigabe schreiben und prüfen', 5);
      await checkpoint(5);
      const released = await publish(api.results, proposal, false, null, { expected: old.highest, beforeCommit, strict: true });
      run.released = released!.generation;
      publishedReceipt = released?.weekly?.rule === 3;
      publishedInputs = new Set((await verifiedInputs(api.workspace, released?.weekly)).map(input => inputKey(input.kind, input.day, input.hash)));
      measure('Freigabe');
    } else {
      run.released = run.previous;
      publishedReceipt = previous?.weekly?.rule === 3;
      publishedInputs = new Set((await verifiedInputs(api.workspace, previous?.weekly)).map(input => inputKey(input.kind, input.day, input.hash)));
      run.notes.push('Unveränderter fachlicher Inhalt. Die bisherige Freigabe wurde beibehalten.');
      measure('Unveränderten Stand prüfen');
    }
    run.status = run.notes.some(note => !note.startsWith('Unveränderter')) ? 'WARN' : 'PASS';
    run.phase = run.released === run.previous ? 'Keine neue Version erforderlich' : 'Freigabe bestätigt';
    api.progress(run.phase, 6);
  } catch (error) {
    run.notes.push(signal.aborted ? 'Abbruch bestätigt. Bereits gespeicherte private Stände bleiben erhalten.' :
      error instanceof DOMException ? 'Der Dateizugriff wurde unterbrochen oder verweigert. Prüfen Sie die ausgewählten Ordner.' :
      error instanceof Error ? error.message : 'Der Importlauf wurde angehalten.');
    measure(run.phase);run.phase=signal.aborted?'Abbruch bestätigt · Teilresultate erhalten':'Import angehalten · letzte Freigabe erhalten';
  }
  return complete();
}
const numberText = (value: number) => new Intl.NumberFormat('de-DE').format(value);
declare const __KA_VERSION__: string;

export function importPhaseLabel(phase: string) {
  if (phase === 'CSV-Zeilen gezählt') return 'Gelesene Datensätze';
  if (phase === 'CSV-Abschnitte bestätigt') return 'Gespeicherte und geprüfte Partitionen';
  if (phase === 'CSV-Zeilen vollständig bestätigt') return 'Im Parser übernommene Datensätze · Freigabe offen';
  if (phase === 'CSV-Zeilen prüfen') return 'CSV-Inhalt prüfen · UTF-16-Codeeinheiten';
  if (phase === 'Typisierte Beziehungen prüfen') return phase+' · Datensätze';
  if (/^(Original |Datei lesen|CSV lesen|Kodierung ·|Identischer geprüfter Originalinhalt)/.test(phase)) return phase+' · Byte';
  return phase;
}

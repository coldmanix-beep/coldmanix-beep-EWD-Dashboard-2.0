import { FileReadLimitError } from '../files';
import { checkedFrozen, type FrozenForecast } from './freeze';
import { digest, fail, hasKeys, isHash, isId, isLayout, isRecord, json, newId, type FileReader, type FileWriter } from '../contracts';
import { checkedDesign, type Design } from './board-settings';
import { week } from './analysis';
import { isoDate, sourceTypes as types, kaTypes, type Kind as SourceKind } from './schema';
import { checkedReport, type Report } from './kpi';
import type { Audit } from './analysis';

const kinds = ['KA_001', 'KA_003', 'KA_005', 'KA_006'] as const;
type Kind = typeof kinds[number];
const countKeys = ['deltaStock', 'matched001', 'matched006', 'multi', 'contractConflicts', 'unknownContract',
  'dateChecks', 'invoiceMatches', 'invoiceConflicts', 'invoiceUnassigned', 'ageChecks'] as const;
const weightedKeys = ['weight', 'regular', 'infinite', 'open', 'monthEnd'] as const;
type Weighted = Record<typeof weightedKeys[number], string> & { infiniteRows: number; openRows: number };
export type PublicRow = { date: string; totals: Record<Kind, number | null>; forecast: Weighted | null } &
  Record<typeof countKeys[number], number | null>;
export type Draft = { month: string; rows: PublicRow[]; layout: 'compact' | 'wide'; kpi?: Report; design?: Design; weekly?: WeekRelease; frozen?: FrozenForecast[]; pilot?: true };
export type Release = Draft & { schema: 'ewd-ka-release-1'; generation: number; id: string; at: string; rollbackOf: string | null };
type Marker = { id: string; generation: number; sha256: string };
const markerPattern = /^ka-view-(\d{7})-([a-f0-9]{32})\.ok\.json$/;
const markerName = (release: Release) => 'ka-view-' + String(release.generation).padStart(7, '0') + '-' + release.id + '.ok.json';
const fileName = (id: string) => 'ka-view-' + id + '.json';
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const maybeCount = (value: unknown) => value === null || count(value);
const amount = (value: unknown) => typeof value === 'string' && /^\d{1,32}$/.test(value);
const date = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

type SourceDates = Partial<Record<SourceKind, string>>;
type Coverage = { first: string; count: number };
type ReleaseRun = { week: string; cutoff: string; fingerprint: string; program: string; policyHash: string; mappingRevision: number };
export type WeekRelease = ReleaseRun & (
  { rule: 1; sources: Partial<Record<SourceKind, string>> } |
  { rule: 2; sources: SourceDates; coverage: Partial<Record<SourceKind, Coverage>> }
);
export function checkedWeekRelease(value: unknown): WeekRelease {
  const keys = ['rule', 'week', 'cutoff', 'sources', 'fingerprint', 'program', 'policyHash', 'mappingRevision'];
  if (!isRecord(value) || !hasKeys(value, value.rule === 2 ? [...keys, 'coverage'] : keys) ||
      (value.rule !== 1 && value.rule !== 2) ||
      typeof value.week !== 'string' || !isoDate(value.week) || week(value.week) !== value.week ||
      typeof value.cutoff !== 'string' || !isoDate(value.cutoff) || !isHash(value.fingerprint) || !isHash(value.policyHash) || !count(value.mappingRevision) ||
      typeof value.program !== 'string' || !/^\d+\.\d+\.\d+$/.test(value.program) || !isRecord(value.sources)) {
    return fail('Die Herkunftsangaben für den Importlauf sind ungültig.');
  }
  const sources = Object.entries(value.sources);
  if (!sources.length || value.rule === 1 && !hasKeys(value.sources, kaTypes) ||
      sources.some(([kind, day]) => !types.includes(kind as SourceKind) || typeof day !== 'string' || !isoDate(day) || day > String(value.cutoff))) {
    return fail('Die Quellstichtage der Freigabe sind ungültig.');
  }
  if (value.rule === 2) {
    const coverage = value.coverage;
    if (!isRecord(coverage) || !hasKeys(coverage, sources.map(([kind]) => kind)) ||
        sources.some(([kind, day]) => {
          const info = coverage[kind];
          return !isRecord(info) || !hasKeys(info, ['first', 'count']) || typeof info.first !== 'string' ||
            !isoDate(info.first) || info.first > String(day) || !count(info.count) || info.count === 0;
        })) return fail('Die Quellenabdeckung der Freigabe ist ungültig.');
  }
  return value as WeekRelease;
}
const optionalDraftKeys = ['kpi', 'design', 'weekly', 'frozen', 'pilot'] as const;
const present = (value: Record<string, unknown>) => optionalDraftKeys.filter(key => Object.hasOwn(value, key));

export function makeDraft(audit: Audit, layout: Draft['layout'], kpi?: Report, design?: Design): Draft {
  return { month: audit.month, layout, ...(kpi ? { kpi } : {}), ...(design ? { design } : {}), rows: audit.series.map(({ execution, totals, deltaStock, links, forecast, ageChecks }) => ({
    date: execution, totals, deltaStock, forecast, matched001: links.order001, matched006: links.order006,
    multi: links.multi, contractConflicts: links.mismatch, unknownContract: links.unknownContract,
    dateChecks: links.chronology, invoiceMatches: links.invoiceMatches, invoiceConflicts: links.invoiceConflicts,
    invoiceUnassigned: links.invoiceUnassigned, ageChecks,
  })) };
}

export function checkedDraft(value: unknown): Draft {
  if (!isRecord(value) || !hasKeys(value, ['month', 'layout', 'rows', ...present(value)]) || !isLayout(value.layout) ||
      typeof value.month !== 'string' || !date(value.month + '-01') || !Array.isArray(value.rows) ||
      !value.rows.length || value.rows.length > 5000) return fail('Es gibt keinen gültigen KA-Entwurf.');
  if (Object.hasOwn(value, 'kpi')) checkedReport(value.kpi);
  if (Object.hasOwn(value, 'design')) checkedDesign(value.design);
  if (Object.hasOwn(value, 'weekly')) checkedWeekRelease(value.weekly);
  if (Object.hasOwn(value, 'frozen')) checkedFrozen(value.frozen);
  if (Object.hasOwn(value, 'pilot') && value.pilot !== true) fail('Die Kennzeichnung des Ergebnisprofils ist ungültig.');
  let previous = '';
  for (const row of value.rows) {
    if (!isRecord(row) || !hasKeys(row, ['date', 'totals', 'forecast', ...countKeys]) || !date(row.date) ||
        String(row.date) <= previous || !isRecord(row.totals) || !hasKeys(row.totals, kinds) ||
        !Object.values(row.totals).every(maybeCount) || !countKeys.every(key => maybeCount(row[key]))) {
      fail('Eine veröffentlichte Zeile hat ein ungültiges Aggregatformat.');
    }
    const forecast = row.forecast;
    if (forecast !== null && (!isRecord(forecast) || !hasKeys(forecast, [...weightedKeys, 'infiniteRows', 'openRows']) ||
        !weightedKeys.every(key => amount(forecast[key])) || !count(forecast.infiniteRows) || !count(forecast.openRows))) {
      fail('Die veröffentlichte Vorschau hat ein ungültiges Aggregatformat.');
    }
    previous = String(row.date);
  }
  if (isRecord(value.weekly) && value.weekly.rule === 2) {
    const run = value.weekly as WeekRelease & { rule: 2 };
    const rows = value.rows as PublicRow[];
    for (const kind of kaTypes) {
      const observed = rows.filter(row => row.totals[kind] !== null);
      const coverage = run.coverage[kind];
      if (run.sources[kind] !== observed.at(-1)?.date ||
          coverage?.first !== observed[0]?.date || (coverage?.count ?? 0) !== observed.length) {
        fail('Die Quellenabdeckung stimmt nicht mit den geprüften Ergebnissen überein.');
      }
    }
    for(const kind of types.filter(k=>k.startsWith('LW_'))){
      const source=(value.kpi as Report|undefined)?.lw?.sources[kind as import('../lw/headers').LwKind],days=source?.provenance?.nominalDates??source?.observed??[],coverage=run.coverage[kind];
      if(run.sources[kind]!==days.at(-1)||coverage?.first!==days[0]||(coverage?.count??0)!==days.length)fail('LW-Quellenabdeckung widerspricht der geprüften Historie.');
    }
    if (run.cutoff !== rows.at(-1)?.date) fail('Der Berichtsstichtag stimmt nicht mit dem letzten Quellstand überein.');
  }
  return value as Draft;
}

async function verify(marker: unknown, payload: string): Promise<Release> {
  if (!isRecord(marker) || !hasKeys(marker, ['id', 'generation', 'sha256']) || !isId(marker.id) ||
      !count(marker.generation) || !isHash(marker.sha256) || await digest(payload) !== marker.sha256) fail('Die Freigabe-Prüfsumme stimmt nicht.');
  const value: unknown = JSON.parse(payload);
  if (!isRecord(value) || !hasKeys(value, ['schema', 'id', 'generation', 'at', 'rollbackOf', 'month', 'layout', 'rows', ...present(value)]) ||
      value.schema !== 'ewd-ka-release-1' || value.id !== marker.id || value.generation !== marker.generation ||
      Number(value.generation) < 1 || Number(value.generation) > 9999999 || typeof value.at !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.at) ||
      !(value.rollbackOf === null || isId(value.rollbackOf))) fail('Die veröffentlichte Versionsbeschreibung ist ungültig.');
  checkedDraft({ month: value.month, layout: value.layout, rows: value.rows, ...Object.fromEntries(present(value).map(key => [key, value[key]])) });
  return value as Release;
}

async function inspectReleases(folder: FileReader, keep: (release: Release) => void) {
  let rejected = 0, highest = 0;
  let readLimit: string | undefined;
  const occupied = new Map<number, number>();
  // Fixed-width marker numbers sort by generation before the release ID.
  for (const name of (await folder.names()).sort().reverse()) {
    const match = markerPattern.exec(name);
    if (!match) continue;
    const generation = Number(match[1]);
    highest = Math.max(highest, generation);
    occupied.set(generation, (occupied.get(generation) ?? 0) + 1);
    try {
      const current = await verify(JSON.parse(await folder.read(name)), await folder.read(fileName(match[2])));
      if (current.id !== match[2] || current.generation !== generation) fail('Versionsname stimmt nicht.');
      keep(current);
    } catch (error) {
      rejected++;
      if (error instanceof FileReadLimitError) readLimit ??= error.message;
    }
  }
  return { highest, rejected, readLimit, conflict: [...occupied.values()].some(value => value > 1) };
}

export async function releases(folder: FileReader) {
  const versions: Release[] = [];
  const scan = await inspectReleases(folder, release => versions.push(release));
  return { ...scan, versions };
}

type ReleaseSummary = Pick<Release, 'id' | 'generation' | 'at' | 'pilot' | 'rollbackOf'> & { rowCount: number };

export async function releaseIndex(folder: FileReader, selection?: 'latest' | { id: string }) {
  const versions: ReleaseSummary[] = [];
  let selected: Release | undefined;
  const scan = await inspectReleases(folder, release => {
    const { id, generation, at, pilot, rollbackOf, rows } = release;
    versions.push({ id, generation, at, pilot, rollbackOf, rowCount: rows.length });
    if (selection === 'latest' && !selected || typeof selection === 'object' && selection.id === id) selected = release;
  });
  return { ...scan, versions, selected };
}
export async function prepare(draft: Draft, generation: number, rollbackOf: string | null = null) {
  checkedDraft(draft);
  const release: Release = { ...draft, schema: 'ewd-ka-release-1', generation, id: newId(), at: new Date().toISOString(), rollbackOf };
  const payload = json(release);
  const marker: Marker = { id: release.id, generation, sha256: await digest(payload) };
  if (new TextEncoder().encode(json({ format: 'ewd-ka-view-package-1', marker, payload })).length > 64 * 1024 * 1024) {
    fail('Das Ergebnispaket überschreitet die Lesegrenze von 64 MiB. Es wurde keine Freigabe geschrieben.');
  }
  await verify(marker, payload);
  return { payload, marker, release };
}
type CommitCheck = { expected: number; beforeCommit(): Promise<void>; strict: boolean };
export async function publish(folder: FileWriter, draft: Draft, simulate = false, rollbackOf: string | null = null, check?: CommitCheck) {
  const scan = await releaseIndex(folder);
  if (scan.conflict || check && (scan.highest !== check.expected || check.strict && scan.rejected)) {
    fail('Versionskonflikt. Die bisherige Freigabe bleibt erhalten.');
  }
  const built = await prepare(draft, scan.highest + 1, rollbackOf);
  const name = fileName(built.release.id);
  await folder.create(name, built.payload);
  await verify(built.marker, await folder.read(name));
  if (simulate) return null;
  const current = await releaseIndex(folder);
  if (current.conflict || current.highest !== scan.highest || check?.strict && current.rejected) fail('Der Ergebnisordner wurde geändert. Prüfen Sie die Versionsliste erneut.');
  await check?.beforeCommit();
  await folder.create(markerName(built.release), json(built.marker));
  return verify(JSON.parse(await folder.read(markerName(built.release))), await folder.read(name));
}
export async function openPackage(text: string) {
  const value: unknown = JSON.parse(text);
  if (!isRecord(value) || !hasKeys(value, ['format', 'marker', 'payload']) || value.format !== 'ewd-ka-view-package-1' ||
      typeof value.payload !== 'string') return fail('Wählen Sie ein veröffentlichtes KA-Ergebnispaket.');
  return verify(value.marker, value.payload);
}

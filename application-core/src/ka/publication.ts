import { readPeriodGroups } from './cube-blocks';
import { cubeBlocks,cubeBlockName,verifyCubeBlocks,stageReportCubes } from './cube-blocks';
import { projectSmall } from '../lw/public-projection';
import { copySlices } from '../lw/sliced-history';
import type { LwKind } from '../lw/headers';
import { checkedSlicedSource, readSlices, sliceName, verifySliceHashes, type SlicedSource } from '../lw/sliced-history';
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
export type Draft = { month: string; rows: PublicRow[]; layout: 'compact' | 'wide'; kpi?: Report; design?: Design; weekly?: WeekRelease; frozen?: FrozenForecast[]; pilot?: true; slicedLw?: SlicedSource[]; lwStatus?: Partial<Record<import('../lw/headers').LwKind, 'stale' | 'missing'>>; kaStatus?: Partial<Record<import('./schema').KaKind, 'stale' | 'missing'>> };
export type Release = Draft & { schema: 'ewd-ka-release-1' | 'ewd-ka-release-2'; generation: number; id: string; at: string; rollbackOf: string | null };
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
  { rule: 2; sources: SourceDates; coverage: Partial<Record<SourceKind, Coverage>> } |
  { rule: 3; sources: SourceDates; coverage: Partial<Record<SourceKind, Coverage>>; receipt: string }
);
export function checkedWeekRelease(value: unknown): WeekRelease {
  const keys = ['rule', 'week', 'cutoff', 'sources', 'fingerprint', 'program', 'policyHash', 'mappingRevision'];
  if (!isRecord(value) || !hasKeys(value, value.rule === 3 ? [...keys, 'coverage', 'receipt'] : value.rule === 2 ? [...keys, 'coverage'] : keys) ||
      (value.rule !== 1 && value.rule !== 2 && value.rule !== 3) || value.rule === 3 && !isHash(value.receipt) ||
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
  if (value.rule !== 1) {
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
const optionalDraftKeys = ['kpi', 'design', 'weekly', 'frozen', 'pilot', 'slicedLw', 'lwStatus', 'kaStatus'] as const;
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
  const sliced = new Map<string, SlicedSource>();
  if (Object.hasOwn(value, 'slicedLw')) {
    if (!Array.isArray(value.slicedLw) || !value.slicedLw.length || value.slicedLw.length > 5) fail('Ungültige Gliederung der LW-Ergebnisse.');
    for (const candidate of value.slicedLw) {
      const index = checkedSlicedSource(candidate);
      if (sliced.has(index.source) || (value.kpi as Report | undefined)?.lw?.sources[index.source]) fail('Eine LW-Quelle ist doppelt freigegeben.');
      sliced.set(index.source, index);
    }
  }
  if (Object.hasOwn(value, 'lwStatus') && (!isRecord(value.lwStatus) ||
      Object.entries(value.lwStatus).some(([kind, state]) => !types.includes(kind as SourceKind) ||
        !kind.startsWith('LW_') || state !== 'stale' && state !== 'missing'))) fail('Ungültiger Status einer LW-Quelle.');
  if (Object.hasOwn(value, 'kaStatus') && (!isRecord(value.kaStatus) ||
      Object.entries(value.kaStatus).some(([kind, state]) => !kaTypes.includes(kind as import('./schema').KaKind) ||
        state !== 'stale' && state !== 'missing'))) fail('Ungültiger Status einer KA-Quelle.');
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
  if (isRecord(value.weekly) && value.weekly.rule !== 1) {
    const run = value.weekly as Extract<WeekRelease, { rule: 2 | 3 }>;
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
      const source=sliced.get(kind)?.metadata??(value.kpi as Report|undefined)?.lw?.sources[kind as import('../lw/headers').LwKind],days=source?.provenance?.nominalDates??source?.observed??[],coverage=run.coverage[kind];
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
      value.schema !== ((Object.hasOwn(value, 'slicedLw')||((value.kpi as Report|undefined)?.cubeBlocks || (value.kpi as Report|undefined)?.periodBlocks)) ? 'ewd-ka-release-2' : 'ewd-ka-release-1') || value.id !== marker.id || value.generation !== marker.generation ||
      Number(value.generation) < 1 || Number(value.generation) > 9999999 || typeof value.at !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.at) ||
      !(value.rollbackOf === null || isId(value.rollbackOf))) fail('Die veröffentlichte Versionsbeschreibung ist ungültig.');
  checkedDraft({ month: value.month, layout: value.layout, rows: value.rows, ...Object.fromEntries(present(value).map(key => [key, value[key]])) });
  return value as Release;
}

export const quarantinePattern = /^ka-view-rejected-\d{7}-[a-f0-9]{32}-[a-f0-9]{64}\.json$/;
const quarantineName = (marker: string, hash: string) => marker.replace('ka-view-', 'ka-view-rejected-').replace('.ok.json', '-' + hash + '.json');
type RejectedRelease = { marker: string; generation: number; hash: string };

export async function quarantineRelease(folder: FileWriter, candidate: RejectedRelease) {
  const match = markerPattern.exec(candidate.marker);
  if (!match || Number(match[1]) !== candidate.generation || !isHash(candidate.hash)) fail('Der Prüfbeleg der Freigabe ist ungültig.');
  const current = await releaseIndex(folder, undefined, true);
  if (!current.invalidMarkers.some(item => item.marker === candidate.marker && item.hash === candidate.hash)) {
    fail('Die fehlerhafte Freigabe hat sich geändert. Prüfen Sie die Versionsliste erneut.');
  }
  const name = quarantineName(candidate.marker, candidate.hash);
  const proof = json({ format: 'ewd-release-quarantine-1', marker: candidate.marker, hash: candidate.hash });
  await folder.create(name, proof);
  if (await folder.read(name, 4096) !== proof) fail('Die Kennzeichnung der Freigabe konnte nicht bestätigt werden.');
}

async function inspectReleases(folder: FileReader, keep: (release: Release) => void, checkSlices = false) {
  let rejected = 0, incomplete = 0, quarantined = 0, highest = 0;
  const invalidMarkers: RejectedRelease[] = [];
  let readLimit: string | undefined;
  const occupied = new Map<number, number>();
  // Fixed-width marker numbers sort by generation before the release ID.
  const names = new Set((await folder.names()).sort().reverse());
  for (const name of names) {
    const match = markerPattern.exec(name);
    if (!match) continue;
    const generation = Number(match[1]);
    highest = Math.max(highest, generation);
    let marker: string | undefined;
    try {
      marker = await folder.read(name, 16 * 1024);
      // createWritable can fail after creation of the marker handle. An empty
      // file has no checksum and never represented a release.
      if (marker === '') { incomplete++; continue; }
      const current = await verify(JSON.parse(marker), await folder.read(fileName(match[2])));
      if (current.id !== match[2] || current.generation !== generation) fail('Versionsname stimmt nicht.');
      const checkQuarantine = (current.slicedLw||current.kpi?.cubeBlocks) && names.has(quarantineName(name, await digest(marker)));
      for (const source of current.slicedLw ?? []) {
        if (source.slices.some(block => !names.has(sliceName(block.hash)))) fail('Ein freigegebener LW-Ergebnisabschnitt fehlt.');
        if (checkSlices || checkQuarantine) for await (const _ of readSlices(folder, source)) { /* Verify each bounded block. */ }
      }
      if(current.kpi?.periodBlocks){
        if(current.kpi.periodBlocks.blocks.some(b=>!names.has(cubeBlockName(b.hash)))) fail('Ein KA-Zeitreihenblock fehlt.');
        if(checkSlices) for await(const _ of readPeriodGroups(folder,current.kpi.periodBlocks)) {}
      }
      for(const index of Object.values(current.kpi?.cubeBlocks??{})){if([...cubeBlocks(index)].some(b=>!names.has(cubeBlockName(b.hash))))fail('Ein KA-Ergebnisblock fehlt.');if(checkSlices||checkQuarantine)await verifyCubeBlocks(folder,index);}
      occupied.set(generation, (occupied.get(generation) ?? 0) + 1);
      keep(current);
    } catch (error) {
      if (marker) {
        const hash = await digest(marker), candidate = quarantineName(name, hash);
        if (names.has(candidate)) {
          const proof = json({ format: 'ewd-release-quarantine-1', marker: name, hash });
          if (await folder.read(candidate, 4096).catch(() => undefined) === proof) {
            quarantined++;
            continue;
          }
        }
        invalidMarkers.push({ marker: name, generation, hash });
      }
      occupied.set(generation, (occupied.get(generation) ?? 0) + 1);
      rejected++;
      if (error instanceof FileReadLimitError) readLimit ??= error.message;
    }
  }
  return { highest, rejected, incomplete, quarantined, invalidMarkers, readLimit, conflict: [...occupied.values()].some(value => value > 1) };
}

export async function releases(folder: FileReader) {
  const versions: Release[] = [];
  const scan = await inspectReleases(folder, release => versions.push(release));
  return { ...scan, versions };
}

type ReleaseSummary = Pick<Release, 'id' | 'generation' | 'at' | 'pilot' | 'rollbackOf'> & { rowCount: number };

export async function releaseIndex(folder: FileReader, selection?: 'latest' | { id: string }, checkSlices = false) {
  const versions: ReleaseSummary[] = [];
  let selected: Release | undefined;
  const scan = await inspectReleases(folder, release => {
    const { id, generation, at, pilot, rollbackOf, rows } = release;
    versions.push({ id, generation, at, pilot, rollbackOf, rowCount: rows.length });
    if (selection === 'latest' && !selected || typeof selection === 'object' && selection.id === id) selected = release;
  }, checkSlices);
  return { ...scan, versions, selected };
}

export function fitsViewPackage(payload: string, marker: Marker, limit = 64 * 1024 * 1024) {
  const encoder = new TextEncoder();
  let bytes = encoder.encode(json({format:'ewd-ka-view-package-1', marker, payload:''})).byteLength;
  const chunkSize = 64 * 1024;
  for (let offset=0; offset<payload.length && bytes<=limit;) {
    let end = Math.min(offset + chunkSize,payload.length);
    const last = payload.charCodeAt(end - 1), following = payload.charCodeAt(end);
    // Keep a UTF-16 surrogate pair together so the escaped wire length stays exact.
    if (last>=0xd800 && last<=0xdbff && following>=0xdc00 && following<=0xdfff) end++;
    bytes += encoder.encode(json(payload.slice(offset,end))).byteLength - 2;
    offset = end;
  }
  return bytes<=limit;
}

export async function prepare(draft: Draft, generation: number, rollbackOf: string | null = null) {
  checkedDraft(draft);
  if(draft.slicedLw?.some(s=>!s.projection)||Object.values(draft.kpi?.lw?.sources??{}).some(s=>s&&!s.publicSummary))fail('Private LW-Kohorten dürfen nicht veröffentlicht werden. Geprüfte KPI-Projektion erforderlich.');
  const release: Release = { ...draft, schema: (draft.slicedLw||draft.kpi?.cubeBlocks||draft.kpi?.periodBlocks) ? 'ewd-ka-release-2' : 'ewd-ka-release-1', generation, id: newId(), at: new Date().toISOString(), rollbackOf };
  const payload = json(release);
  const marker: Marker = { id: release.id, generation, sha256: await digest(payload) };
  if (!fitsViewPackage(payload,marker)) {
    fail('Das Ergebnispaket überschreitet die Lesegrenze von 64 MiB. Es wurde keine Freigabe geschrieben.');
  }
  await verify(marker, payload);
  return { payload, marker, release };
}
type CommitCheck = { expected: number; beforeCommit(): Promise<void>; strict: boolean };
export async function publish(folder: FileWriter, draft: Draft, simulate = false, rollbackOf: string | null = null, check?: CommitCheck) {
  // Enforce the data boundary for every publishing path, including rollback/manual imports.
  const slicedLw=[];
  for(const index of draft.slicedLw??[])slicedLw.push(await copySlices(folder,folder,index));
  if(draft.kpi?.lw){const sources={...draft.kpi.lw.sources};for(const kind of Object.keys(sources) as LwKind[])sources[kind]=await projectSmall(kind,sources[kind]!);draft={...draft,kpi:{...draft.kpi,lw:{...draft.kpi.lw,sources,overlap:[]}}};}
  if(slicedLw.length)draft={...draft,slicedLw};
  if(draft.kpi){checkedReport(draft.kpi);draft={...draft,kpi:await stageReportCubes(draft.kpi,folder)};}
  const scan = await releaseIndex(folder);
  if (scan.conflict || check && (scan.highest !== check.expected || check.strict && scan.rejected)) {
    fail('Versionskonflikt. Die bisherige Freigabe bleibt erhalten.');
  }
  const built = await prepare(draft, scan.highest + 1, rollbackOf);
  const name = fileName(built.release.id);
  await folder.create(name, built.payload);
  await verify(built.marker, await folder.read(name));
  if (simulate) return null;
  for (const source of built.release.slicedLw ?? []) {
    if (check?.strict) await verifySliceHashes(folder, source);
    else for await (const _ of readSlices(folder, source)) { /* Verify standalone publication and rollback. */ }
  }
  if(built.release.kpi?.periodBlocks) for await(const _ of readPeriodGroups(folder,built.release.kpi.periodBlocks)) {}
  for(const index of Object.values(built.release.kpi?.cubeBlocks??{}))await verifyCubeBlocks(folder,index);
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
  const release = await verify(value.marker, value.payload);
  if (release.slicedLw||release.kpi?.cubeBlocks||release.kpi?.periodBlocks) fail('Diese Freigabe enthält externe Ergebnisabschnitte. Öffnen Sie den freigegebenen Ergebnisordner.');
  return release;
}

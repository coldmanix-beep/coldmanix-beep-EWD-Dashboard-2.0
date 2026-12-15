import { categoryCompare, categoryLabel } from './categories';
import { classifyErrors, errorCatalogVersion, publicErrorLabels, publicErrorClusters, emptyError, blockedError } from './error-catalog';
import { describeDelivery, summarizeDeliveries, checkedPublicCoverage, exportContracts, type Delivery, type PublicCoverage } from '../export-contract';
// Public query contract 2. Only approved dimensions, grouped measures and counted
// membership patterns cross the admin/viewer boundary. Source IDs remain local.
import { fail, hasKeys, isRecord } from '../contracts';
import { cell, isoDate, planMonth, rowKey, kaTypes as types, type KaKind as Kind, type Partition, type Row } from './schema';
import { dateOnly, days, safeStatus } from './snapshots';
import { financeV2 } from './finance';
import { deadline } from './forecast';
import { schedule } from './planning';
import { type Mapping, targets } from './mappings';

export const profile = 'ka-0.4.7-finance-v2' as const;
export const labels: Record<string, string> = { company: 'Gesellschaft', sector: 'Sparte', version: 'Vertragsversion', invoice: 'Rechnungsart',
  classification: 'Forderung/Guthaben', error: 'Fehlergruppe', errorCluster: 'Fehler-Obergruppe', status: 'Buchungsstatus', age: 'Altersklasse', overdue: 'Fristüberschreitung',
  lock: 'Abrechnungssperre', meter: 'Ableseart', rule: 'Frist', flavor: 'Fristart', frequency: 'Fristfrequenz', plan: 'Planmonat', planYear: 'Planjahr' };
export const profileColumns: Record<Kind, Record<string, string>> = {
  KA_001: { company: 'LIEFERANT', sector: 'VERTRAGSART', version: 'VERTRAGSVERSION', invoice: 'RECHNUNGSART', classification: 'Gutschrift/Forderung' },
  KA_003: { company: 'Gesellschaft', sector: 'Sparte', version: 'VertragVersion', invoice: 'Rechnungsart', error: 'Fehlergrund', lock: 'Abrechnungssperre', plan: 'Abrechnungsmonat' },
  KA_006: { company: 'LIEFERANT', sector: 'VERTRAGSART', version: 'VERTRAGSVERSION', invoice: 'RECHNUNGSART', error: 'FEHLERGRUND', status: 'RECHNUNGSSTATUS' },
  KA_005: { sector: 'VERTRAGSART', version: 'VERTRAGSVERSION', meter: 'ABLESEART', rule: 'FRIST' },
};
export type CubeCell = { date: string; origin: string; dims: Record<string, string>; sums: Record<string, number>; hist: Record<string, [number, number][]>; errors?: string[]; clusters?: string[]; until?: string };
export type Cohort = { cells: number[]; count: number; errors?: number[]; texts?: number[]; statuses?: number[]; evidence?: number[] };
export type SourceCube = { observed: string[]; cells: CubeCell[]; contracts: Cohort[]; entities: Cohort[]; weights: Cohort[]; future: number; horizons: Record<string, [string, string]>; coverage?: PublicCoverage; history?: SourceCube; changes?: SourceCube; mode?: 'register-history'; catalog?: string; planning?: 1 };
export type Cube = { version: 2 | 3 | 4; profile: typeof profile; sources: Partial<Record<Kind, SourceCube>> };
export type Query = { from?: string; to?: string; origin?: string; filters?: Record<string, string[]>; group?: string[] };
const numericFields = ['count', 'volume', 'volumeCount', 'receivable', 'credit', 'receivableCount', 'creditCount', 'receivableValid', 'creditValid', 'missingTotal', 'missingRest', 'unexpectedSign', 'unclassified', 'invalidLag', 'negativeLag', 'over30', 'over60', 'over90', 'locked', 'errorStatus', 'annual', 'monthly', 'single', 'invalidRule', 'openRule', 'bookingOverlap', 'bookingEvidence', 'invoiceEvidence', 'invoiceConflict', 'sourceComparable', 'termination', 'activeWeight', 'newIds', 'updatedIds', 'unchangedIds'];
const histFields = ['lag', 'age', 'overdue'];
export function safeLabel(raw: string) {
  return raw.length <= 128 && !/[\x00-\x1f<>@]|https?:|\b\d{8,}\b/i.test(raw);
}
const ageLabel = (n: number | null) => n === null ? 'Datum fehlt' : n < 0 ? 'Negativ' : n <= 7 ? '0–7 Tage' : n <= 30 ? '8–30 Tage' : n <= 60 ? '31–60 Tage' : n <= 90 ? '61–90 Tage' : 'Über 90 Tage';
export function dimensions(kind: Kind, row: Row, execution: string, mappings: Mapping[]) {
  const dims: Record<string, string> = {};
  for (const [dimension, column] of Object.entries(profileColumns[kind])) {
    const raw = cell(kind, row, column)?.trim() ?? '';
    let label = raw || 'Ohne Angabe';
    const local = mappings.findLast(rule => rule.kind === kind && rule.dimension === dimension && rule.raw === raw);
    if (dimension === 'error') {
      const found = classifyErrors(kind as 'KA_003' | 'KA_006', raw);
      label = local ? (!raw ? emptyError : local.code ? (local.label ?? targets.error[local.code] ?? blockedError) : blockedError) : found.labels.length === 1 ? found.labels[0] : 'Mehrere Fehlergruppen';
    }
    else if (local) label = local.code ? (local.label ?? targets[local.dimension]?.[local.code] ?? 'Nicht zugeordnet') : 'Nicht freigegeben';
    else if (dimension === 'sector' && kind !== 'KA_003') label = raw === 'Belief_S' ? 'Strom' : raw === 'Belief_G' ? 'Gas' : 'Nicht zugeordnet';
    else if (dimension === 'invoice') label = raw === 'JVA' ? 'Turnusrechnung' : raw === 'SR' ? 'Schlussrechnung' : label;
    else if (dimension === 'status') label = safeStatus.includes(raw as typeof safeStatus[number]) ? raw : 'Sonstige / Unbekannt';
    else if (dimension === 'lock') label = raw.toLowerCase() === 'ja' ? 'Ja' : raw.toLowerCase() === 'nein' ? 'Nein' : 'Unbekannt';
    else if (dimension === 'classification') label = raw === 'Forderung' || raw === 'Guthaben' ? raw : 'Nicht klassifiziert';
    else if (dimension === 'plan') label = planMonth(raw) ?? 'Planmonat fehlt / ungültig';
    dims[dimension] = safeLabel(label) ? label : 'Bezeichnung nicht freigegeben';
  }
  if (kind === 'KA_003' || kind === 'KA_006') {
    const classified = classifyErrors(kind, cell(kind, row, kind === 'KA_003' ? 'Fehlergrund' : 'FEHLERGRUND') ?? '');
    const local = mappings.findLast(rule => rule.kind === kind && rule.dimension === 'error' && rule.raw === (cell(kind, row, kind === 'KA_003' ? 'Fehlergrund' : 'FEHLERGRUND')?.trim() ?? ''));
    dims.errorCluster = local ? local.code ? 'Lokal freigegebene Fehlergruppe' : blockedError : classified.clusters.length === 1 ? classified.clusters[0] : 'Mehrere Fehler-Obergruppen';
  }
  if (kind === 'KA_003') dims.planYear = /^\d{4}-\d{2}$/.test(dims.plan) ? dims.plan.slice(0, 4) : 'Planjahr unbekannt';
  if (kind === 'KA_003' || kind === 'KA_006') {
    const start = dateOnly(cell(kind, row, kind === 'KA_003' ? 'Abrechnungsdatum' : 'ANGELEGTAM'));
    dims.age = ageLabel(start ? days(execution, start) : null);
    if (kind === 'KA_003') {
      const due = dateOnly(cell(kind, row, 'Überfällig Am'));
      dims.overdue = ageLabel(due ? days(execution, due) : null);
    }
  }
  if (kind === 'KA_005') {
    const rule = deadline(cell(kind, row, 'FRIST'));
    dims.flavor = rule.art;
    dims.frequency = rule.mode === 'annual' ? 'Jährlich' : rule.mode === 'month-end' ? 'Monatlich' : rule.mode === 'date' ? 'Einmalig' : rule.mode === 'invalid' ? 'Ungültig' : 'Fachregel offen';
  }
  return dims;
}
const empty = (): SourceCube => ({ observed: [], cells: [], contracts: [], entities: [], weights: [], future: 0, horizons: {} });
const plus = (sums: Record<string, number>, key: string, amount: number) => {
  const value = (sums[key] ?? 0) + amount;
  if (!Number.isSafeInteger(value)) fail('Das Aggregat überschreitet die sichere Zahlengröße. Die neue Freigabe wurde gestoppt.');
  sums[key] = value;
};
const histAdd = (cell: CubeCell, field: string, amount: number, weight = 1) => {
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(weight)) fail('Eine Verteilung ist nicht exakt berechenbar.');
  const histogram = cell.hist[field] ??= [];
  const prior = histogram.find(([n]) => n === amount);
  if (prior) prior[1] += weight; else histogram.push([amount, weight]);
};

/** Adds one booked invoice to its already selected public cell. */
export function addInvoiceMeasures(group: CubeCell, row: Row) {
  const sums = group.sums;
  plus(sums, 'count', 1);
  const finance = financeV2(cell('KA_001', row, 'Gutschrift/Forderung'), cell('KA_001', row, 'GESAMTRECHNUNG'), cell('KA_001', row, 'RESTBETRAG'));
  if (finance.volume !== null) { plus(sums, 'volume', Number(finance.volume)); plus(sums, 'volumeCount', 1); } else plus(sums, 'missingTotal', 1);
  if (finance.category) {
    plus(sums, finance.category + 'Count', 1);
    if (finance.rest === null) plus(sums, 'missingRest', 1);
    else { plus(sums, finance.category, Number(finance.category === 'receivable' ? -finance.rest : finance.rest)); plus(sums, finance.category + 'Valid', 1); }
  } else plus(sums, 'unclassified', 1);
  if (finance.unexpectedSign) plus(sums, 'unexpectedSign', 1);
  const bis = dateOnly(cell('KA_001', row, 'BIS')), lag = bis ? days(group.date, bis) : null;
  if (lag === null) plus(sums, 'invalidLag', 1); else if (lag < 0) plus(sums, 'negativeLag', 1);
  else { histAdd(group, 'lag', lag); for (const n of [30, 60, 90]) if (lag > n) plus(sums, 'over' + n, 1); }
}
/** Independent snapshot measures; cross-source evidence is added separately. */
export function addSnapshotMeasures(group: CubeCell, kind:'KA_003'|'KA_006', row:Row, execution:string) {
  plus(group.sums, 'count', 1);
  if (group.dims.lock === 'Ja') plus(group.sums, 'locked', 1);
  if (group.dims.status === 'Buchungsdaten fehlerhaft' || group.dims.status === 'geprüft hat Fehler') plus(group.sums, 'errorStatus', 1);
  const start = dateOnly(cell(kind, row, kind === 'KA_003' ? 'Abrechnungsdatum' : 'ANGELEGTAM'));
  if (start) histAdd(group, 'age', days(execution, start));
  const due = kind === 'KA_003' ? dateOnly(cell(kind, row, 'Überfällig Am')) : null;
  if (due) histAdd(group, 'overdue', days(execution, due));
}
type Membership = Map<string, { cells: Set<number>; count: number; errors?: Map<number, string>; texts?: Map<number, string>; statuses?: Map<number, string>; evidence?: number[] }>;
function membership(map: Membership, id: string | null, cell: number, count = 1, error?: string, status?: string, text?: string) {
  if (!id) return;
  const member = map.get(id) ?? { cells: new Set<number>(), count };
  map.set(id, member); member.cells.add(cell);
  if (text !== undefined) { member.texts ??= new Map(); member.texts.set(cell, text); }
  if (error !== undefined) { member.errors ??= new Map(); member.errors.set(cell, error); }
  if (status !== undefined) { member.statuses ??= new Map(); member.statuses.set(cell, status); }
}
function cohorts(map: Membership): Cohort[] {
  const groups = new Map<string, Cohort>();
  for (const member of map.values()) {
    const cells = [...member.cells].sort((a, b) => a - b);
    // Per-pattern equality ordinals are reset for every private entity. They do
    // not encode a source key, hash, text or a category identifier across cohorts.
    const equality = (values: Map<number, string>) => { const seen = new Map<string, number>(); return cells.map(i => { const value = values.get(i) ?? ''; if (!seen.has(value)) seen.set(value, seen.size); return seen.get(value)!; }); };
    const texts = member.texts ? equality(member.texts) : undefined;
    const errors = member.errors ? equality(member.errors) : undefined, statuses = member.statuses ? equality(member.statuses) : undefined;
    const signature = { cells, ...(member.evidence ? { evidence: member.evidence } : {}), ...(errors ? { errors } : {}), ...(texts ? { texts } : {}), ...(statuses ? { statuses } : {}) }, key = JSON.stringify(signature);
    const group = groups.get(key) ?? { ...signature, count: 0 };
    group.count += member.count; groups.set(key, group);
  }
  return [...groups.values()];
}
export function cubeSession(mappings: Mapping[] = []) {
  const deliveries = new Map<Kind, Delivery[]>();
  const snapshots: Partition[] = [], plans: Partition[] = [];
  const invoices = new Map<string, { row: Row; known: string }>();
  const invoiceHistory = new Map<string, { row: Row; known: string }[]>();
  const observations = new Map<Kind, Set<string>>();
  return {
    add(parts: Partition[]) {
      for (const part of parts) {
        if (!types.includes(part.kind as Kind)) continue;
        const history = deliveries.get(part.kind as Kind) ?? []; history.push(part.source ?? describeDelivery(exportContracts[part.kind], part.execution, part.rows)); deliveries.set(part.kind as Kind, history);
        const dates = observations.get(part.kind as Kind) ?? new Set<string>(); dates.add(part.execution); observations.set(part.kind as Kind, dates);
        if (part.kind === 'KA_001') for (const row of part.rows) { const id = rowKey(part.kind, row); invoices.set(id, { row, known: part.execution }); const history = invoiceHistory.get(id) ?? []; history.push({ row, known: part.execution }); invoiceHistory.set(id, history); }
        else if (part.kind === 'KA_005') plans.push(part);
        else snapshots.push(part);
      }
    },
    finish(): Cube {
      for (const [id, history] of invoiceHistory) { history.sort((a,b)=>a.known.localeCompare(b.known)); invoices.set(id,history.at(-1)!); }
      const historyForOrder = new Map<string, { row: Row; known: string }[]>();
      for (const history of invoiceHistory.values()) for (const item of history) { const id = cell('KA_001', item.row, 'ABRAUFTRAGID'); if (id) { const list = historyForOrder.get(id) ?? []; list.push(item); historyForOrder.set(id, list); } }
      const sources: Cube['sources'] = {};
      for (const [kind, dates] of observations) sources[kind] = { ...empty(), observed: [...dates].sort() };
      for (const kind of types) {
        const source = sources[kind]; if (!source) continue;
        if (kind === 'KA_005') source.planning = 1;
        if (kind === 'KA_003' || kind === 'KA_006') source.catalog = errorCatalogVersion;
        source.coverage = summarizeDeliveries(exportContracts[kind], deliveries.get(kind) ?? []);
        const keys = new Map<string, number>(), contractMap: Membership = new Map(), entityMap: Membership = new Map(), weights: Membership = new Map();
        let destination = source;
        const get = (date: string, origin: string, dims: CubeCell['dims'], errors?: string[], clusters?: string[], until?: string) => {
          const key = JSON.stringify([date, origin, dims, errors, clusters, until]); let index = keys.get(key);
          if (index === undefined) { index = destination.cells.length; keys.set(key, index); destination.cells.push({ date, origin, dims, sums: {}, hist: {}, ...(errors ? { errors, clusters } : {}), ...(until ? { until } : {}) }); }
          return { index, cell: destination.cells[index] };
        };
        if (kind === 'KA_001') {
          const cutoff = source.observed.at(-1)!;
          let activeContracts = contractMap;
          const addInvoice = (row: Row, origin = '', until?: string) => {
            if (cell(kind, row, 'RECHNUNGSSTATUS')?.trim() !== 'Gebucht') return;
            const date = dateOnly(cell(kind, row, 'RECHNUNGSDATUM')); if (!date) return;
            if (date > cutoff) { destination.future++; return; }
            const { index, cell: group } = get(date, origin, dimensions(kind, row, cutoff, mappings), undefined, undefined, until);
            membership(activeContracts, cell(kind, row, 'VERTRAGSID'), index);
            addInvoiceMeasures(group,row);
          };
          for (const { row } of invoices.values()) addInvoice(row);
          const history: SourceCube = { ...empty(), observed: [...source.observed], coverage: source.coverage, mode: 'register-history' };
          source.history = history; destination = history; keys.clear(); activeContracts = new Map();
          for (const versions of invoiceHistory.values()) for (const [i, version] of versions.entries()) addInvoice(version.row, version.known, versions[i + 1]?.known);
          history.contracts = cohorts(activeContracts);
          const changes: SourceCube = { ...empty(), observed: [...source.observed], coverage: source.coverage };
          source.changes = changes; destination = changes; keys.clear();
          for (const versions of invoiceHistory.values()) for (const [i, version] of versions.entries()) {
            const group = get(version.known, '', dimensions(kind, version.row, version.known, mappings)).cell;
            const business = (row: Row) => row.filter((_,index)=>!['EXPORT_TYP','EXPORT_GRUND'].includes(exportContracts.KA_001.columns[index]));
            plus(group.sums, !i ? 'newIds' : JSON.stringify(business(version.row)) === JSON.stringify(business(versions[i-1].row)) ? 'unchangedIds' : 'updatedIds', 1);
          }
          destination = source;
        } else if (kind === 'KA_005') {
          for (const part of plans) {
            // A finite three-year planning window per historical plan, including its whole calendar year.
            const from = part.execution.slice(0, 4) + '-01-01', to = String(Number(part.execution.slice(0, 4)) + 2) + '-12-31';
            source.horizons[part.execution] = [from, to];
            for (const row of part.rows) {
              const dims = dimensions(kind, row, part.execution, mappings), weight = Number(cell(kind, row, 'ANZAHL_VERTRAEGE'));
              const result = schedule([row], from, to, { openEnd: true, details: false });
              const id = part.execution + '/' + rowKey(kind, row);
              const start = dateOnly(cell(kind, row, 'VERTRAGSBEGINN')), end = dateOnly(cell(kind, row, 'VERTRAGSENDE'));
              if (start && end && start <= end) {
                if (start <= part.execution && end >= part.execution) plus(get(part.execution, part.execution, dims).cell.sums, 'activeWeight', weight);
                if (end !== '4999-12-31' && end > part.execution && end >= from && end <= to) plus(get(end, part.execution, dims).cell.sums, 'termination', weight);
              }
              for (const term of result.terms) {
                const { index, cell: group } = get(term.date, part.execution, dims);
                plus(group.sums, 'count', term.weight);
                plus(group.sums, dims.frequency === 'Monatlich' ? 'monthly' : dims.frequency === 'Jährlich' ? 'annual' : 'single', term.weight);
                membership(weights, id, index, weight);
              }
              if (result.infinite || result.open || !result.terms.length) {
                const { cell: quality } = get(part.execution, part.execution, dims);
                plus(quality.sums, result.infinite ? 'invalidRule' : result.open ? 'openRule' : 'single', result.infinite || result.open || 0);
              }
            }
          }
        } else {
          for (const part of snapshots.filter(part => part.kind === kind)) {
            const other = snapshots.find(p => p.execution === part.execution && p.kind === (kind === 'KA_003' ? 'KA_006' : 'KA_003'));
            const related = new Map<string, Set<string>>();
            for (const row of other?.rows ?? []) { const id = cell(other!.kind, row, other!.kind === 'KA_003' ? 'AbrechnungID' : 'ABRAUFTRAGID'), contract = cell(other!.kind, row, other!.kind === 'KA_003' ? 'VertragID' : 'VERTRAGSID'); if (id && contract) { const set = related.get(id) ?? new Set<string>(); set.add(contract); related.set(id, set); } }
            for (const row of part.rows) {
            const dims = dimensions(kind, row, part.execution, mappings);
            const rawError = cell(kind, row, kind === 'KA_003' ? 'Fehlergrund' : 'FEHLERGRUND')?.trim() ?? '';
            const localError = mappings.findLast(rule => rule.kind === kind && rule.dimension === 'error' && rule.raw === rawError);
            const found = classifyErrors(kind as 'KA_003' | 'KA_006', rawError);
            const errorLabels = localError ? [dims.error] : found.labels;
            const { index, cell: group } = get(part.execution, '', dims, errorLabels, localError ? [dims.errorCluster] : found.clusters);
            addSnapshotMeasures(group,kind as 'KA_003'|'KA_006',row,part.execution);
            const order = cell(kind, row, kind === 'KA_003' ? 'AbrechnungID' : 'ABRAUFTRAGID'), contract = cell(kind, row, kind === 'KA_003' ? 'VertragID' : 'VERTRAGSID');
            if (other) { plus(group.sums, 'sourceComparable', 1); if (order && contract && related.get(order)?.has(contract)) plus(group.sums, 'bookingOverlap', 1); }
            const evidence = kind === 'KA_003' && order ? historyForOrder.get(order) ?? [] : invoiceHistory.get(rowKey(kind, row)) ?? [];
            const register = new Map<string, Row>();
            for (const item of evidence) if (item.known <= part.execution) register.set(rowKey('KA_001', item.row), item.row);
            if ([...register.values()].some(invoice => cell('KA_001', invoice, 'RECHNUNGSSTATUS')?.trim() === 'Gebucht' && cell('KA_001', invoice, 'ABRAUFTRAGID') === order && contract && cell('KA_001', invoice, 'VERTRAGSID') === contract && dateOnly(cell('KA_001', invoice, 'RECHNUNGSDATUM')) && dateOnly(cell('KA_001', invoice, 'RECHNUNGSDATUM'))! <= part.execution && dateOnly(cell('KA_001', invoice, 'ANGELEGTAM')) && dateOnly(cell('KA_001', invoice, 'ANGELEGTAM'))! <= part.execution)) plus(group.sums, 'invoiceEvidence', 1);
            membership(entityMap, rowKey(kind, row), index, 1, JSON.stringify(errorLabels), kind === 'KA_006' ? cell(kind, row, 'RECHNUNGSSTATUS')?.trim() ?? '' : '', rawError);
            membership(contractMap, cell(kind, row, kind === 'KA_003' ? 'VertragID' : 'VERTRAGSID'), index);
          } }
        }
        if (kind === 'KA_003' || kind === 'KA_006') {
          const records = new Map<string, { date: string; contract: string | null; order: string | null }[]>();
          for (const part of snapshots.filter(p => p.kind === kind)) for (const row of part.rows) {
            const id = rowKey(kind, row), list = records.get(id) ?? [];
            list.push({ date: part.execution, contract: cell(kind, row, kind === 'KA_003' ? 'VertragID' : 'VERTRAGSID'), order: cell(kind, row, kind === 'KA_003' ? 'AbrechnungID' : 'ABRAUFTRAGID') }); records.set(id, list);
          }
          for (const [id, member] of entityMap) {
            member.evidence = [];
            for (const [dayIndex, day] of source.observed.entries()) {
              const context = records.get(id)?.findLast(r => r.date <= day); if (!context?.order || !context.contract) continue;
              const evidence = kind === 'KA_003' ? historyForOrder.get(context.order) ?? [] : invoiceHistory.get(id) ?? [];
              const latest = new Map<string, Row>();
              for (const invoice of evidence) if (invoice.known <= day) latest.set(rowKey('KA_001', invoice.row), invoice.row);
              if ([...latest.values()].some(invoice => cell('KA_001', invoice, 'RECHNUNGSSTATUS')?.trim() === 'Gebucht' && cell('KA_001', invoice, 'ABRAUFTRAGID') === context.order && cell('KA_001', invoice, 'VERTRAGSID') === context.contract && dateOnly(cell('KA_001', invoice, 'RECHNUNGSDATUM')) && dateOnly(cell('KA_001', invoice, 'RECHNUNGSDATUM'))! <= day && dateOnly(cell('KA_001', invoice, 'ANGELEGTAM')) && dateOnly(cell('KA_001', invoice, 'ANGELEGTAM'))! <= day)) member.evidence.push(dayIndex);
            }
          }
        }
        source.contracts = cohorts(contractMap); source.entities = cohorts(entityMap); source.weights = cohorts(weights);
      }
      return checkedCube({ version: 4, profile, sources });
    },
  };
}
export function dimensionValues(cell: CubeCell, dim: string): string[] { return dim === 'error' && cell.errors ? cell.errors : dim === 'errorCluster' && cell.clusters ? cell.clusters : [cell.dims[dim]].filter(Boolean); }
const datesIndex = new WeakMap<SourceCube,{days:string[]; byDay:Map<string,number[]>; quality:number[]; all:number[]}>();
const indexCache = new WeakMap<SourceCube, Map<string, number[]>>();
function indexes(source: SourceCube, query: Query) {
  const key = JSON.stringify([query.from ?? '', query.to ?? '', query.origin ?? '', Object.entries(query.filters ?? {}).filter(([, values]) => values.length).sort(([a], [b]) => a.localeCompare(b)).map(([key, values]) => [key, [...values].sort()])]);
  const cache = indexCache.get(source) ?? new Map<string, number[]>(); indexCache.set(source, cache);
  const prior = cache.get(key); if (prior) return prior;
  let dates = datesIndex.get(source);
  if (!dates) { const byDay=new Map<string,number[]>(),quality:number[]=[],all:number[]=[];source.cells.forEach((cell,index)=>{const list=byDay.get(cell.date)??[];list.push(index);byDay.set(cell.date,list);all.push(index);if((cell.sums.invalidRule??0)>0||(cell.sums.openRule??0)>0)quality.push(index);});dates={days:[...byDay.keys()].sort(),byDay,quality,all};datesIndex.set(source,dates); }
  let candidates = query.from || query.to ? dates.days.filter(day=>(!query.from||day>=query.from)&&(!query.to||day<=query.to)).flatMap(day=>dates!.byDay.get(day)!) : dates.all;
  if (query.origin && dates.quality.length) candidates=[...new Set([...candidates,...dates.quality])];
  const result=candidates.filter(index=>matchesCubeCell(source.cells[index],source.mode,query));

  if (cache.size >= 512) cache.clear(); cache.set(key, result); return result;
}
const reverseMembership = new WeakMap<Cohort[], Map<number, number[]>>();
function members(cohorts: Cohort[], selected: Set<number>) {
  if (!selected.size || !cohorts.length) return 0;
  if (selected.size > cohorts.length * 3) return cohorts.reduce((sum, group) => sum + (group.cells.some(index => selected.has(index)) ? group.count : 0), 0);
  let reverse = reverseMembership.get(cohorts);
  if (!reverse) { reverse = new Map(); cohorts.forEach((group, ordinal) => { for (const cell of group.cells) { const list = reverse!.get(cell) ?? []; list.push(ordinal); reverse!.set(cell,list); } }); reverseMembership.set(cohorts,reverse); }
  const found = new Set<number>(); for (const cell of selected) for (const ordinal of reverse.get(cell) ?? []) found.add(ordinal);
  let count = 0; for (const ordinal of found) count += cohorts[ordinal].count; return count;
}
export function histogram(source: SourceCube, query: Query, field: string, selection?: Set<number>) {
  const counts = new Map<number, number>();
  for (const index of indexes(source, query).filter(i => !selection || selection.has(i))) for (const [value, count] of source.cells[index].hist[field] ?? []) counts.set(value, (counts.get(value) ?? 0) + count);
  return [...counts].sort(([a], [b]) => a - b);
}
function statistics(hist: number[][]) {
  const count = hist.reduce((n, [, weight]) => n + weight, 0), total = hist.reduce((n, [value, weight]) => n + value * weight, 0);
  const rank = (position: number) => { let n = 0; for (const [value, weight] of hist) { n += weight; if (n > position) return value; } return null; };
  const median = count ? (rank(Math.floor((count - 1) / 2))! + rank(Math.floor(count / 2))!) / 2 : null;
  return { samples: count, mean: count ? total / count : null, median, p90: count ? rank(Math.ceil(.9 * count) - 1) : null };
}
export function matchesCubeCell(cell: CubeCell, mode: SourceCube['mode'], query: Query) {
  const quality = (cell.sums.invalidRule ?? 0) > 0 || (cell.sums.openRule ?? 0) > 0;
  if (!(query.origin && quality) && ((query.from && cell.date < query.from) || (query.to && cell.date > query.to))) return false;
  if (query.origin && (mode === 'register-history'
    ? cell.origin > query.origin || cell.date > query.origin || Boolean(cell.until && cell.until <= query.origin)
    : cell.origin !== query.origin)) return false;
  return Object.entries(query.filters ?? {}).every(([dimension,values]) =>
    !values.length || dimensionValues(cell,dimension).some(value=>values.includes(value)));
}

export function cubeQueryAccumulator(source: Pick<SourceCube,'observed'|'horizons'|'planning'|'mode'>, query: Query) {
  const sums: Record<string,number> = Object.fromEntries(numericFields.map(field=>[field,0]));
  const histograms = {lag:new Map<number,number>(),age:new Map<number,number>(),overdue:new Map<number,number>()};
  let activeWeight = 0, selected = false;
  let histogramEntries = 0;
  return {
    get histogramEntries() { return histogramEntries; },
    add(cell: CubeCell) {
      if (source.planning === 1 && matchesCubeCell(cell,source.mode,{origin:query.origin??source.observed.at(-1),filters:query.filters})) {
        activeWeight += cell.sums.activeWeight ?? 0;
      }
      if (!matchesCubeCell(cell,source.mode,query)) return false;
      selected = true;
      for (const [field,amount] of Object.entries(cell.sums)) plus(sums,field,amount);
      for (const [field,hist] of Object.entries(histograms)) for (const [value,count] of cell.hist[field] ?? []) {
        if(field==='lag'||value>=0) {
          if(!hist.has(value))histogramEntries++;
          hist.set(value,(hist.get(value)??0)+count);
        }
      }
      return true;
    },
    finish(contracts: number, weight: number) {
      const stats = (hist: Map<number,number>) => statistics([...hist].sort(([a],[b])=>a-b));
      const lag=stats(histograms.lag);
      const bounds=query.origin ? source.horizons[query.origin] : undefined;
      const present=selected || Boolean(bounds && (!query.from||query.from>=bounds[0]) && (!query.to||query.to<=bounds[1])) ||
        source.observed.some(date=>(!query.from||date>=query.from)&&(!query.to||date<=query.to));
      return {...sums,termination:source.planning===1?sums.termination:null,activeWeight:source.planning===1?activeWeight:null,
        count:sums.count,present,contracts,weight,mean:lag.mean,median:lag.median,p90:lag.p90,validLag:lag.samples,
        age:stats(histograms.age).mean,overdue:stats(histograms.overdue).mean,
        volume:sums.volumeCount?sums.volume:null,average:sums.volumeCount?sums.volume/sums.volumeCount:null,
        receivable:sums.receivableValid||!sums.receivableCount?sums.receivable:null,
        credit:sums.creditValid||!sums.creditCount?sums.credit:null};
    },
  };
}

export function queryCube(source: SourceCube, query: Query = {}, selection?: number[]) {
  const subset = selection ? new Set(selection) : undefined;
  const selected = new Set(indexes(source, query).filter(i => !subset || subset.has(i)));
  const sums: Record<string, number> = Object.fromEntries(numericFields.map(field => [field, 0]));
  for (const index of selected) for (const [field, amount] of Object.entries(source.cells[index].sums)) plus(sums, field, amount);
  const lag = statistics(histogram(source, query, 'lag', selected)), age = statistics(histogram(source, query, 'age', selected).filter(([n]) => n >= 0)), overdue = statistics(histogram(source, query, 'overdue', selected).filter(([n]) => n >= 0));
  const bounds = query.origin ? source.horizons[query.origin] : undefined;
  const covered = bounds && (!query.from || query.from >= bounds[0]) && (!query.to || query.to <= bounds[1]);
  const present = Boolean(covered) || source.observed.some(date => (!query.from || date >= query.from) && (!query.to || date <= query.to)) || selected.size > 0;
  const activeWeight = source.planning === 1 && !selection ? indexes(source,{origin:query.origin??source.observed.at(-1),filters:query.filters}).reduce((sum,index)=>sum+(source.cells[index].sums.activeWeight??0),0) : null;
  return { ...sums, termination: source.planning === 1 ? sums.termination : null, activeWeight, count: sums.count, present, contracts: members(source.contracts, selected), weight: members(source.weights, selected),
    mean: lag.mean, median: lag.median, p90: lag.p90, validLag: lag.samples, age: age.mean, overdue: overdue.mean,
    volume: sums.volumeCount ? sums.volume : null, average: sums.volumeCount ? sums.volume / sums.volumeCount : null,
    receivable: sums.receivableValid || !sums.receivableCount ? sums.receivable : null,
    credit: sums.creditValid || !sums.creditCount ? sums.credit : null };
}
export function groupCube(source: SourceCube, query: Query, dimensions: string[]) {
  if (new Set(dimensions).size !== dimensions.length || dimensions.length > 2 || dimensions.some(dim => !labels[dim])) fail('Wählen Sie zwei unterschiedliche unterstützte Gruppen.');
  const groups = new Map<string, { dims: Record<string, string>; indices: number[] }>();
  for (const index of indexes(source, query)) {
    let combinations: Record<string, string>[] = [{}];
    for (const dim of dimensions) combinations = combinations.flatMap(prior => dimensionValues(source.cells[index], dim).filter(value => !query.filters?.[dim]?.length || query.filters[dim].includes(value)).map(value => ({ ...prior, [dim]: value })));
    for (const dims of combinations) { const key = JSON.stringify(dims); const group = groups.get(key) ?? { dims, indices: [] }; group.indices.push(index); groups.set(key, group); }
  }
  return [...groups.values()].map(({ dims, indices }) => ({ label: Object.entries(dims).map(([dim, value]) => categoryLabel(dim, value)).join(' · '), dims,
    values: queryCube(source, query, indices) })).sort((a, b) => { for (const dim of dimensions) { const result = categoryCompare(dim, a.dims[dim], b.dims[dim]); if (result) return result; } return 0; });
}

export function availableCube(source: SourceCube, query: Query, dimension: string) {
  const filters = { ...query.filters }; delete filters[dimension];
  return [...new Set(indexes(source, { ...query, filters }).flatMap(index => dimensionValues(source.cells[index], dimension)).filter(Boolean))].sort((a, b) => categoryCompare(dimension, a, b));
}
type Movement = { before:number; after:number; incoming:number; outgoing:number; retained:number; newIds:number; removedIds:number; filterIn:number; filterOut:number; net:number; reentry:number; newOnly:number; errorChanges:number; statusChanges:number; rawTextChanges:number };
const moveCache = new WeakMap<SourceCube,Map<string,Movement>>();
const positionCache = new WeakMap<Cohort,Map<string,{index:number; ordinal:number}>>();
export function movementCube(source: SourceCube, query: Query, before: string, after: string) {
  if (!source.observed.includes(before) || !source.observed.includes(after) || before >= after) return null;
  const key = JSON.stringify([before,after,Object.entries(query.filters??{}).filter(([,values])=>values.length).sort(([a],[b])=>a.localeCompare(b)).map(([d,v])=>[d,[...v].sort()])]);
  const cache=moveCache.get(source)??new Map<string,Movement>(); moveCache.set(source,cache);const cached=cache.get(key);if(cached)return cached;
  const left = new Set(indexes(source, { ...query, from: before, to: before })), right = new Set(indexes(source, { ...query, from: after, to: after }));
  let incoming = 0, outgoing = 0, retained = 0, newIds = 0, removedIds = 0, filterIn = 0, filterOut = 0, reentry = 0, newOnly = 0, errorChanges = 0, statusChanges = 0, rawTextChanges = 0;
  for (const cohort of source.entities) {
    let positions=positionCache.get(cohort);if(!positions){positions=new Map();cohort.cells.forEach((index,ordinal)=>positions!.set(source.cells[index].date,{index,ordinal}));positionCache.set(cohort,positions);}
    const oldPosition=positions.get(before),newPosition=positions.get(after);
    const old = oldPosition?[oldPosition.index]:[], now = newPosition?[newPosition.index]:[];
    const l = old.some(i => left.has(i)), r = now.some(i => right.has(i)), n = cohort.count;
    if (r && !l) { incoming += n; if (!old.length) { newIds += n; if (cohort.cells.some(i => source.cells[i].date < before)) reentry += n; else newOnly += n; } else filterIn += n; }
    if (l && !r) { outgoing += n; if (!now.length) removedIds += n; else filterOut += n; }
    if (l && r) retained += n;
    if (old.length && now.length && (l || r)) {
      if (cohort.texts && cohort.texts[oldPosition!.ordinal] !== cohort.texts[newPosition!.ordinal]) rawTextChanges += n;
      if (cohort.errors ? cohort.errors[oldPosition!.ordinal] !== cohort.errors[newPosition!.ordinal] : source.cells[old[0]].dims.error !== source.cells[now[0]].dims.error) errorChanges += n;
      if (cohort.statuses ? cohort.statuses[oldPosition!.ordinal] !== cohort.statuses[newPosition!.ordinal] : source.cells[old[0]].dims.status !== source.cells[now[0]].dims.status) statusChanges += n;
    }
  }
  const result = { before: queryCube(source, { ...query, from: before, to: before }).count, after: queryCube(source, { ...query, from: after, to: after }).count,
    incoming, outgoing, retained, newIds, removedIds, filterIn, filterOut, net: incoming - outgoing, reentry, newOnly, errorChanges, statusChanges, rawTextChanges };
  if(cache.size>=512)cache.clear();cache.set(key,result);return result;
}
export function checkedCube(value: unknown): Cube {
  const invalid = () => fail('Die freigegebene Filtergrundlage ist ungültig. Die Version bleibt gesperrt.');
  if (!isRecord(value) || !hasKeys(value, ['version', 'profile', 'sources']) || ![2, 3, 4].includes(Number(value.version)) || value.profile !== profile || !isRecord(value.sources)) return invalid();
  for (const [kind, source] of Object.entries(value.sources)) {
    if (!types.includes(kind as Kind) || !isRecord(source) || !hasKeys(source, ['observed', 'cells', 'contracts', 'entities', 'weights', 'future', 'horizons', ...(Number(value.version) >= 3 ? ['coverage'] : []), ...(Object.hasOwn(source, 'history') ? ['history'] : []), ...(Object.hasOwn(source, 'changes') ? ['changes'] : []), ...(Object.hasOwn(source, 'mode') ? ['mode'] : []), ...(Object.hasOwn(source, 'catalog') ? ['catalog'] : []), ...(Object.hasOwn(source,'planning') ? ['planning'] : [])]) ||
      !Array.isArray(source.observed) || source.observed.length > 5000 || source.observed.some((day, i, all) => typeof day !== 'string' || !isoDate(day) || i > 0 && day <= String(all[i - 1])) ||
      !Array.isArray(source.cells) || source.cells.length > 250000 || !Number.isSafeInteger(source.future) || Number(source.future) < 0 || !isRecord(source.horizons)) return invalid();
    if (Number(value.version) >= 3) checkedPublicCoverage(source.coverage, exportContracts[kind as Kind], source.observed as string[]);
    for (const [day, range] of Object.entries(source.horizons)) if (!source.observed.includes(day) || !Array.isArray(range) || range.length !== 2 || range.some(d => typeof d !== 'string' || !isoDate(d)) || range[0] > range[1]) return invalid();
    if (value.version === 4 && kind === 'KA_005' && source.planning !== 1 || Object.hasOwn(source,'planning') && (value.version !== 4 || kind !== 'KA_005' || source.planning !== 1)) return invalid();
    if (value.version === 4 && ['KA_003','KA_006'].includes(kind) && !Object.hasOwn(source,'catalog')) return invalid();
    if (Object.hasOwn(source, 'catalog') && (value.version !== 4 || !['ka-errors-2026-12-05.1',errorCatalogVersion].includes(String(source.catalog)) || !['KA_003', 'KA_006'].includes(kind))) return invalid();
    if (Object.hasOwn(source, 'history')) {
      if (value.version !== 4 || kind !== 'KA_001' || Object.hasOwn(source, 'mode') || !isRecord(source.history) || Object.hasOwn(source.history, 'history') || source.history.mode !== 'register-history') return invalid();
      checkedCube({ version: 4, profile, sources: { KA_001: source.history } });
    }
    if (Object.hasOwn(source, 'changes')) {
      if (value.version !== 4 || kind !== 'KA_001' || Object.hasOwn(source, 'mode') || !isRecord(source.changes) || Object.hasOwn(source.changes, 'changes') || Object.hasOwn(source.changes, 'history') || Object.hasOwn(source.changes, 'mode')) return invalid();
      checkedCube({ version: 4, profile, sources: { KA_001: source.changes } });
    }
    if (Object.hasOwn(source, 'mode') && (value.version !== 4 || kind !== 'KA_001' || source.mode !== 'register-history')) return invalid();
    const allowed = new Set([...Object.keys(profileColumns[kind as Kind]), ...(value.version === 4 && ['KA_003', 'KA_006'].includes(kind) ? ['errorCluster'] : []), ...(kind === 'KA_003' ? ['age', 'overdue', 'planYear'] : kind === 'KA_006' ? ['age'] : kind === 'KA_005' ? ['flavor', 'frequency'] : [])]);
    for (const group of source.cells) {
      if (!isRecord(group) || !hasKeys(group, ['date', 'origin', 'dims', 'sums', 'hist', ...(Object.hasOwn(group, 'errors') ? ['errors', 'clusters'] : []), ...(Object.hasOwn(group, 'until') ? ['until'] : [])]) || typeof group.date !== 'string' || !isoDate(group.date) || (kind === 'KA_003' || kind === 'KA_006') && !source.observed.includes(group.date) || kind === 'KA_001' && group.date > String(source.observed.at(-1)) ||
        typeof group.origin !== 'string' || (kind === 'KA_005' || source.mode === 'register-history' ? !source.observed.includes(group.origin) : group.origin !== '') || !isRecord(group.dims) || !hasKeys(group.dims, [...allowed]) ||
        Object.entries(group.dims).some(([dim, label]) => !allowed.has(dim) || typeof label !== 'string' || !label || !safeLabel(label)) ||
        !isRecord(group.sums) || Object.entries(group.sums).some(([field, amount]) => !numericFields.includes(field) || Number(value.version)<4 && ['termination','activeWeight','newIds','updatedIds','unchangedIds'].includes(field) || (!Number.isSafeInteger(amount) || !['volume', 'receivable', 'credit'].includes(field) && Number(amount) < 0)) || !isRecord(group.hist)) return invalid();
      if (Object.hasOwn(group, 'until') && (source.mode !== 'register-history' || typeof group.until !== 'string' || !source.observed.includes(group.until) || group.until <= group.origin)) return invalid();
      if (value.version === 4 && ['KA_003','KA_006'].includes(kind) && !Object.hasOwn(group,'errors')) return invalid();
      if (Object.hasOwn(group, 'errors')) {
        if (value.version !== 4 || !['KA_003', 'KA_006'].includes(kind) || !Array.isArray(group.errors) || !group.errors.length || group.errors.length > 32 || new Set(group.errors).size !== group.errors.length || group.errors.some(label => typeof label !== 'string' || !safeLabel(label)) || !Array.isArray(group.clusters) || !group.clusters.length || group.clusters.some(label => !publicErrorClusters.has(String(label)))) return invalid();
      }
      for (const [field, rows] of Object.entries(group.hist)) if (!histFields.includes(field) || !Array.isArray(rows) || rows.some(row => !Array.isArray(row) || row.length !== 2 || !Number.isSafeInteger(row[0]) || !Number.isSafeInteger(row[1]) || Number(row[1]) <= 0)) return invalid();
    }
    for (const field of ['contracts', 'entities', 'weights']) {
      const groups = source[field];
      if (!Array.isArray(groups) || groups.length > 1000000) return invalid();
      for (const group of groups) if (!isRecord(group) || !hasKeys(group, ['cells', 'count', ...(Object.hasOwn(group, 'errors') ? ['errors'] : []), ...(Object.hasOwn(group, 'texts') ? ['texts'] : []), ...(Object.hasOwn(group, 'statuses') ? ['statuses'] : []), ...(Object.hasOwn(group, 'evidence') ? ['evidence'] : [])]) || !Number.isSafeInteger(group.count) || Number(group.count) <= 0 || !Array.isArray(group.cells) || !group.cells.length || group.cells.some((n, i, all) => !Number.isSafeInteger(n) || n < 0 || n >= (source.cells as unknown[]).length || i > 0 && n <= all[i - 1])) return invalid();
      for (const group of groups) if (Object.hasOwn(group, 'evidence')) {
        if (field !== 'entities' || !Array.isArray(group.evidence) || group.evidence.some((n: number, i: number, all: number[]) => !Number.isSafeInteger(n) || n < 0 || n >= (source.observed as unknown[]).length || i > 0 && n <= all[i - 1])) return invalid();
      }
      for (const group of groups) for (const fieldName of ['errors', 'statuses', 'texts']) if (Object.hasOwn(group, fieldName)) {
        if (fieldName === 'texts' && value.version !== 4) return invalid();
        const list = (group as Record<string, unknown>)[fieldName];
        if (field !== 'entities' || !Array.isArray(list) || list.length !== (group.cells as unknown[]).length || list.some(n => !Number.isSafeInteger(n) || n < 0 || n >= list.length)) return invalid();
      }
    }
  }
  return value as Cube;
}

export function lifecycleCube(source: SourceCube, query: Query, asOf: string) {
  const observed = new Set(indexes(source, { ...query, from: '', to: asOf }));
  const current = new Set(indexes(source, { ...query, from: asOf, to: asOf }));
  const day = source.observed.indexOf(asOf);
  if (day < 0) return null;
  let ever = 0, open = 0, withEvidence = 0, disappearedUnknown = 0, openWithEvidence = 0;
  for (const cohort of source.entities) {
    if (!cohort.cells.some(i => observed.has(i))) continue;
    const present = cohort.cells.some(i => current.has(i)), confirmed = cohort.evidence?.includes(day) ?? false, n = cohort.count;
    ever += n; if (present) open += n; if (confirmed) withEvidence += n;
    if (!present && !confirmed) disappearedUnknown += n; if (present && confirmed) openWithEvidence += n;
  }
  return { ever, open, withEvidence, disappearedUnknown, openWithEvidence };
}

// Snapshot curves only display additive object counts at each observed date.
// Distinct/quantile queries remain separate and exact for their actual population.
export function countsByDate(source: SourceCube, query: Query) {
  const counts = new Map<string, number>();
  for (const index of indexes(source, query)) {
    const group = source.cells[index]; counts.set(group.date, (counts.get(group.date) ?? 0) + (group.sums.count ?? 0));
  }
  return counts;
}

export function countsByDateDimension(source: SourceCube, query: Query, dimension: string) {
 const result=new Map<string,Map<string,number>>();
 for(const index of indexes(source,query)){const cell=source.cells[index];for(const label of dimensionValues(cell,dimension)){const dates=result.get(label)??new Map<string,number>();dates.set(cell.date,(dates.get(cell.date)??0)+(cell.sums.count??0));result.set(label,dates);}}
 return result;
}

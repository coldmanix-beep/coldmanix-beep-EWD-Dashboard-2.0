import { describeDelivery, summarizeDeliveries, checkedPublicCoverage, exportContracts, type Delivery, type PublicCoverage } from '../export-contract';
// Public query contract 2. Only approved dimensions, grouped measures and counted
// membership patterns cross the admin/viewer boundary. Source IDs remain local.
import { fail, hasKeys, isRecord } from '../contracts';
import { cell, isoDate, planMonth, rowKey, types, type Kind, type Partition, type Row } from './schema';
import { dateOnly, days, safeStatus } from './snapshots';
import { financeV2 } from './finance';
import { deadline } from './forecast';
import { schedule } from './planning';
import { type Mapping, targets } from './mappings';

export const profile = 'ka-0.4.7-finance-v2' as const;
export const labels: Record<string, string> = { company: 'Gesellschaft', sector: 'Sparte', version: 'Vertragsversion', invoice: 'Rechnungsart',
  classification: 'Forderung/Guthaben', error: 'Fehlergrund', status: 'Buchungsstatus', age: 'Altersklasse', overdue: 'Fristüberschreitung',
  lock: 'Abrechnungssperre', meter: 'Ableseart', rule: 'Frist', flavor: 'Fristart', frequency: 'Fristfrequenz', plan: 'Planmonat', planYear: 'Planjahr' };
export const profileColumns: Record<Kind, Record<string, string>> = {
  KA_001: { company: 'LIEFERANT', sector: 'VERTRAGSART', version: 'VERTRAGSVERSION', invoice: 'RECHNUNGSART', classification: 'Gutschrift/Forderung' },
  KA_003: { company: 'Gesellschaft', sector: 'Sparte', version: 'VertragVersion', invoice: 'Rechnungsart', error: 'Fehlergrund', lock: 'Abrechnungssperre', plan: 'Abrechnungsmonat' },
  KA_006: { company: 'LIEFERANT', sector: 'VERTRAGSART', version: 'VERTRAGSVERSION', invoice: 'RECHNUNGSART', error: 'FEHLERGRUND', status: 'RECHNUNGSSTATUS' },
  KA_005: { sector: 'VERTRAGSART', version: 'VERTRAGSVERSION', meter: 'ABLESEART', rule: 'FRIST' },
};
export type CubeCell = { date: string; origin: string; dims: Record<string, string>; sums: Record<string, number>; hist: Record<string, [number, number][]> };
export type Cohort = { cells: number[]; count: number; errors?: number[]; statuses?: number[]; evidence?: number[] };
export type SourceCube = { observed: string[]; cells: CubeCell[]; contracts: Cohort[]; entities: Cohort[]; weights: Cohort[]; future: number; horizons: Record<string, [string, string]>; coverage?: PublicCoverage };
export type Cube = { version: 2 | 3; profile: typeof profile; sources: Partial<Record<Kind, SourceCube>> };
export type Query = { from?: string; to?: string; origin?: string; filters?: Record<string, string[]>; group?: string[] };
const numericFields = ['count', 'volume', 'volumeCount', 'receivable', 'credit', 'receivableCount', 'creditCount', 'receivableValid', 'creditValid', 'missingTotal', 'missingRest', 'unexpectedSign', 'unclassified', 'invalidLag', 'negativeLag', 'over30', 'over60', 'over90', 'locked', 'errorStatus', 'annual', 'monthly', 'single', 'invalidRule', 'openRule', 'bookingOverlap', 'bookingEvidence', 'invoiceEvidence', 'invoiceConflict', 'sourceComparable'];
const histFields = ['lag', 'age', 'overdue'];
export function safeLabel(raw: string) {
  return raw.length <= 128 && !/[\x00-\x1f<>@]|https?:|\b\d{8,}\b/i.test(raw);
}
const ageLabel = (n: number | null) => n === null ? 'Datum fehlt' : n < 0 ? 'Negativ' : n <= 7 ? '0–7 Tage' : n <= 30 ? '8–30 Tage' : n <= 60 ? '31–60 Tage' : n <= 90 ? '61–90 Tage' : 'Über 90 Tage';
function dimensions(kind: Kind, row: Row, execution: string, mappings: Mapping[]) {
  const dims: Record<string, string> = {};
  for (const [dimension, column] of Object.entries(profileColumns[kind])) {
    const raw = cell(kind, row, column)?.trim() ?? '';
    let label = raw || 'Ohne Angabe';
    const local = mappings.findLast(rule => rule.kind === kind && rule.dimension === dimension && rule.raw === raw);
    if (dimension === 'error') label = !raw ? 'Ohne Fehlergrund' : local?.code ? (local.label ?? targets.error[local.code] ?? 'Nicht freigegebener Fehlergrund') : 'Nicht freigegebener Fehlergrund';
    else if (local) label = local.code ? (local.label ?? targets[local.dimension]?.[local.code] ?? 'Nicht zugeordnet') : 'Nicht freigegeben';
    else if (dimension === 'sector' && kind !== 'KA_003') label = raw === 'Belief_S' ? 'Strom' : raw === 'Belief_G' ? 'Gas' : 'Nicht zugeordnet';
    else if (dimension === 'invoice') label = raw === 'JVA' ? 'Turnusrechnung' : raw === 'SR' ? 'Schlussrechnung' : label;
    else if (dimension === 'status') label = safeStatus.includes(raw as typeof safeStatus[number]) ? raw : 'Sonstige / Unbekannt';
    else if (dimension === 'lock') label = raw.toLowerCase() === 'ja' ? 'Ja' : raw.toLowerCase() === 'nein' ? 'Nein' : 'Unbekannt';
    else if (dimension === 'classification') label = raw === 'Forderung' || raw === 'Guthaben' ? raw : 'Nicht klassifiziert';
    else if (dimension === 'plan') label = planMonth(raw) ?? 'Planmonat fehlt / ungültig';
    dims[dimension] = safeLabel(label) ? label : 'Bezeichnung nicht freigegeben';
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
type Membership = Map<string, { cells: Set<number>; count: number; errors?: Map<number, string>; statuses?: Map<number, string>; evidence?: number[] }>;
function membership(map: Membership, id: string | null, cell: number, count = 1, error?: string, status?: string) {
  if (!id) return;
  const member = map.get(id) ?? { cells: new Set<number>(), count };
  map.set(id, member); member.cells.add(cell);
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
    const errors = member.errors ? equality(member.errors) : undefined, statuses = member.statuses ? equality(member.statuses) : undefined;
    const signature = { cells, ...(member.evidence ? { evidence: member.evidence } : {}), ...(errors ? { errors } : {}), ...(statuses ? { statuses } : {}) }, key = JSON.stringify(signature);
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
        const history = deliveries.get(part.kind) ?? []; history.push(part.source ?? describeDelivery(exportContracts[part.kind], part.execution, part.rows)); deliveries.set(part.kind, history);
        const dates = observations.get(part.kind) ?? new Set<string>(); dates.add(part.execution); observations.set(part.kind, dates);
        if (part.kind === 'KA_001') for (const row of part.rows) { const id = rowKey(part.kind, row); invoices.set(id, { row, known: part.execution }); const history = invoiceHistory.get(id) ?? []; history.push({ row, known: part.execution }); invoiceHistory.set(id, history); }
        else if (part.kind === 'KA_005') plans.push(part);
        else snapshots.push(part);
      }
    },
    finish(): Cube {
      const historyForOrder = new Map<string, { row: Row; known: string }[]>();
      for (const history of invoiceHistory.values()) for (const item of history) { const id = cell('KA_001', item.row, 'ABRAUFTRAGID'); if (id) { const list = historyForOrder.get(id) ?? []; list.push(item); historyForOrder.set(id, list); } }
      const sources: Cube['sources'] = {};
      for (const [kind, dates] of observations) sources[kind] = { ...empty(), observed: [...dates].sort() };
      for (const kind of types) {
        const source = sources[kind]; if (!source) continue;
        source.coverage = summarizeDeliveries(exportContracts[kind], deliveries.get(kind) ?? []);
        const keys = new Map<string, number>(), contractMap: Membership = new Map(), entityMap: Membership = new Map(), weights: Membership = new Map();
        const get = (date: string, origin: string, dims: CubeCell['dims']) => {
          const key = JSON.stringify([date, origin, dims]); let index = keys.get(key);
          if (index === undefined) { index = source.cells.length; keys.set(key, index); source.cells.push({ date, origin, dims, sums: {}, hist: {} }); }
          return { index, cell: source.cells[index] };
        };
        if (kind === 'KA_001') {
          const cutoff = source.observed.at(-1)!;
          for (const { row } of invoices.values()) {
            if (cell(kind, row, 'RECHNUNGSSTATUS')?.trim() !== 'Gebucht') continue;
            const date = dateOnly(cell(kind, row, 'RECHNUNGSDATUM')); if (!date) continue;
            if (date > cutoff) { source.future++; continue; }
            const { index, cell: group } = get(date, '', dimensions(kind, row, cutoff, mappings)), sums = group.sums;
            plus(sums, 'count', 1);
            membership(contractMap, cell(kind, row, 'VERTRAGSID'), index);
            const finance = financeV2(cell(kind, row, 'Gutschrift/Forderung'), cell(kind, row, 'GESAMTRECHNUNG'), cell(kind, row, 'RESTBETRAG'));
            if (finance.volume !== null) { plus(sums, 'volume', Number(finance.volume)); plus(sums, 'volumeCount', 1); } else plus(sums, 'missingTotal', 1);
            if (finance.category) {
              plus(sums, finance.category + 'Count', 1);
              if (finance.rest === null) plus(sums, 'missingRest', 1);
              else { plus(sums, finance.category, Number(finance.category === 'receivable' ? -finance.rest : finance.rest)); plus(sums, finance.category + 'Valid', 1); }
            } else plus(sums, 'unclassified', 1);
            if (finance.unexpectedSign) plus(sums, 'unexpectedSign', 1);
            const bis = dateOnly(cell(kind, row, 'BIS')), lag = bis ? days(date, bis) : null;
            if (lag === null) plus(sums, 'invalidLag', 1); else if (lag < 0) plus(sums, 'negativeLag', 1);
            else { histAdd(group, 'lag', lag); for (const n of [30, 60, 90]) if (lag > n) plus(sums, 'over' + n, 1); }
          }
        } else if (kind === 'KA_005') {
          for (const part of plans) {
            // A finite three-year planning window per historical plan, including its whole calendar year.
            const from = part.execution.slice(0, 4) + '-01-01', to = String(Number(part.execution.slice(0, 4)) + 2) + '-12-31';
            source.horizons[part.execution] = [from, to];
            for (const row of part.rows) {
              const dims = dimensions(kind, row, part.execution, mappings), weight = Number(cell(kind, row, 'ANZAHL_VERTRAEGE'));
              const result = schedule([row], from, to, { openEnd: true, details: false });
              const id = part.execution + '/' + rowKey(kind, row);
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
            const { index, cell: group } = get(part.execution, '', dims);
            plus(group.sums, 'count', 1);
            const order = cell(kind, row, kind === 'KA_003' ? 'AbrechnungID' : 'ABRAUFTRAGID'), contract = cell(kind, row, kind === 'KA_003' ? 'VertragID' : 'VERTRAGSID');
            if (other) { plus(group.sums, 'sourceComparable', 1); if (order && contract && related.get(order)?.has(contract)) plus(group.sums, 'bookingOverlap', 1); }
            const evidence = kind === 'KA_003' && order ? historyForOrder.get(order) ?? [] : invoiceHistory.get(rowKey(kind, row)) ?? [];
            const register = new Map<string, Row>();
            for (const item of evidence) if (item.known <= part.execution) register.set(rowKey('KA_001', item.row), item.row);
            if ([...register.values()].some(invoice => cell('KA_001', invoice, 'RECHNUNGSSTATUS')?.trim() === 'Gebucht' && cell('KA_001', invoice, 'ABRAUFTRAGID') === order && contract && cell('KA_001', invoice, 'VERTRAGSID') === contract && dateOnly(cell('KA_001', invoice, 'RECHNUNGSDATUM')) && dateOnly(cell('KA_001', invoice, 'RECHNUNGSDATUM'))! <= part.execution && dateOnly(cell('KA_001', invoice, 'ANGELEGTAM')) && dateOnly(cell('KA_001', invoice, 'ANGELEGTAM'))! <= part.execution)) plus(group.sums, 'invoiceEvidence', 1);
            membership(entityMap, rowKey(kind, row), index, 1, cell(kind, row, kind === 'KA_003' ? 'Fehlergrund' : 'FEHLERGRUND')?.trim() ?? '', kind === 'KA_006' ? cell(kind, row, 'RECHNUNGSSTATUS')?.trim() ?? '' : '');
            membership(contractMap, cell(kind, row, kind === 'KA_003' ? 'VertragID' : 'VERTRAGSID'), index);
            if (dims.lock === 'Ja') plus(group.sums, 'locked', 1);
            if (dims.status === 'Buchungsdaten fehlerhaft' || dims.status === 'geprüft hat Fehler') plus(group.sums, 'errorStatus', 1);
            const start = dateOnly(cell(kind, row, kind === 'KA_003' ? 'Abrechnungsdatum' : 'ANGELEGTAM'));
            if (start) histAdd(group, 'age', days(part.execution, start));
            const due = kind === 'KA_003' ? dateOnly(cell(kind, row, 'Überfällig Am')) : null;
            if (due) histAdd(group, 'overdue', days(part.execution, due));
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
      return checkedCube({ version: 3, profile, sources });
    },
  };
}
const indexCache = new WeakMap<SourceCube, Map<string, number[]>>();
function indexes(source: SourceCube, query: Query) {
  const key = JSON.stringify([query.from ?? '', query.to ?? '', query.origin ?? '', Object.entries(query.filters ?? {}).filter(([, values]) => values.length).sort(([a], [b]) => a.localeCompare(b)).map(([key, values]) => [key, [...values].sort()])]);
  const cache = indexCache.get(source) ?? new Map<string, number[]>(); indexCache.set(source, cache);
  const prior = cache.get(key); if (prior) return prior;
  const result = source.cells.flatMap((cell, index) =>
    ((query.origin && ((cell.sums.invalidRule ?? 0) > 0 || (cell.sums.openRule ?? 0) > 0)) || ((!query.from || cell.date >= query.from) && (!query.to || cell.date <= query.to))) && (!query.origin || cell.origin === query.origin) &&
    Object.entries(query.filters ?? {}).every(([dim, values]) => !values.length || values.includes(cell.dims[dim])) ? [index] : []);
  if (cache.size >= 512) cache.clear(); cache.set(key, result); return result;
}
const members = (cohorts: Cohort[], selected: Set<number>) => cohorts.reduce((sum, group) => sum + (group.cells.some(index => selected.has(index)) ? group.count : 0), 0);
export function histogram(source: SourceCube, query: Query, field: string) {
  const counts = new Map<number, number>();
  for (const index of indexes(source, query)) for (const [value, count] of source.cells[index].hist[field] ?? []) counts.set(value, (counts.get(value) ?? 0) + count);
  return [...counts].sort(([a], [b]) => a - b);
}
function statistics(hist: number[][]) {
  const count = hist.reduce((n, [, weight]) => n + weight, 0), total = hist.reduce((n, [value, weight]) => n + value * weight, 0);
  const rank = (position: number) => { let n = 0; for (const [value, weight] of hist) { n += weight; if (n > position) return value; } return null; };
  const median = count ? (rank(Math.floor((count - 1) / 2))! + rank(Math.floor(count / 2))!) / 2 : null;
  return { samples: count, mean: count ? total / count : null, median, p90: count ? rank(Math.ceil(.9 * count) - 1) : null };
}
export function queryCube(source: SourceCube, query: Query = {}) {
  const selected = new Set(indexes(source, query));
  const sums: Record<string, number> = Object.fromEntries(numericFields.map(field => [field, 0]));
  for (const index of selected) for (const [field, amount] of Object.entries(source.cells[index].sums)) plus(sums, field, amount);
  const lag = statistics(histogram(source, query, 'lag')), age = statistics(histogram(source, query, 'age').filter(([n]) => n >= 0)), overdue = statistics(histogram(source, query, 'overdue').filter(([n]) => n >= 0));
  const bounds = query.origin ? source.horizons[query.origin] : undefined;
  const covered = bounds && (!query.from || query.from >= bounds[0]) && (!query.to || query.to <= bounds[1]);
  const present = Boolean(covered) || source.observed.some(date => (!query.from || date >= query.from) && (!query.to || date <= query.to)) || selected.size > 0;
  return { ...sums, count: sums.count, present, contracts: members(source.contracts, selected), weight: members(source.weights, selected),
    mean: lag.mean, median: lag.median, p90: lag.p90, validLag: lag.samples, age: age.mean, overdue: overdue.mean,
    volume: sums.volumeCount ? sums.volume : null, average: sums.volumeCount ? sums.volume / sums.volumeCount : null,
    receivable: sums.receivableValid || !sums.receivableCount ? sums.receivable : null,
    credit: sums.creditValid || !sums.creditCount ? sums.credit : null };
}
export function groupCube(source: SourceCube, query: Query, dimensions: string[]) {
  if (new Set(dimensions).size !== dimensions.length || dimensions.length > 2 || dimensions.some(dim => !labels[dim])) fail('Wählen Sie zwei unterschiedliche unterstützte Gruppen.');
  const groups = new Map<string, Record<string, string>>();
  for (const index of indexes(source, query)) {
    const dims = Object.fromEntries(dimensions.map(dim => [dim, source.cells[index].dims[dim]]));
    groups.set(JSON.stringify(dims), dims);
  }
  return [...groups.values()].map(dims => ({ label: Object.values(dims).join(' · '), dims,
    values: queryCube(source, { ...query, filters: { ...query.filters, ...Object.fromEntries(Object.entries(dims).map(([key, value]) => [key, [value]])) } }) }));
}
export function availableCube(source: SourceCube, query: Query, dimension: string) {
  const filters = { ...query.filters }; delete filters[dimension];
  return [...new Set(indexes(source, { ...query, filters }).map(index => source.cells[index].dims[dimension]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
}
export function movementCube(source: SourceCube, query: Query, before: string, after: string) {
  if (!source.observed.includes(before) || !source.observed.includes(after) || before >= after) return null;
  const left = new Set(indexes(source, { ...query, from: before, to: before })), right = new Set(indexes(source, { ...query, from: after, to: after }));
  let incoming = 0, outgoing = 0, retained = 0, newIds = 0, removedIds = 0, filterIn = 0, filterOut = 0, reentry = 0, newOnly = 0, errorChanges = 0, statusChanges = 0;
  for (const cohort of source.entities) {
    const old = cohort.cells.filter(i => source.cells[i].date === before), now = cohort.cells.filter(i => source.cells[i].date === after);
    const l = old.some(i => left.has(i)), r = now.some(i => right.has(i)), n = cohort.count;
    if (r && !l) { incoming += n; if (!old.length) { newIds += n; if (cohort.cells.some(i => source.cells[i].date < before)) reentry += n; else newOnly += n; } else filterIn += n; }
    if (l && !r) { outgoing += n; if (!now.length) removedIds += n; else filterOut += n; }
    if (l && r) retained += n;
    if (old.length && now.length && (l || r)) {
      if (cohort.errors ? cohort.errors[cohort.cells.indexOf(old[0])] !== cohort.errors[cohort.cells.indexOf(now[0])] : source.cells[old[0]].dims.error !== source.cells[now[0]].dims.error) errorChanges += n;
      if (cohort.statuses ? cohort.statuses[cohort.cells.indexOf(old[0])] !== cohort.statuses[cohort.cells.indexOf(now[0])] : source.cells[old[0]].dims.status !== source.cells[now[0]].dims.status) statusChanges += n;
    }
  }
  return { before: queryCube(source, { ...query, from: before, to: before }).count, after: queryCube(source, { ...query, from: after, to: after }).count,
    incoming, outgoing, retained, newIds, removedIds, filterIn, filterOut, net: incoming - outgoing, reentry, newOnly, errorChanges, statusChanges };
}
export function checkedCube(value: unknown): Cube {
  const invalid = () => fail('Die freigegebene Filtergrundlage ist ungültig. Die Version bleibt gesperrt.');
  if (!isRecord(value) || !hasKeys(value, ['version', 'profile', 'sources']) || (value.version !== 2 && value.version !== 3) || value.profile !== profile || !isRecord(value.sources)) return invalid();
  for (const [kind, source] of Object.entries(value.sources)) {
    if (!types.includes(kind as Kind) || !isRecord(source) || !hasKeys(source, ['observed', 'cells', 'contracts', 'entities', 'weights', 'future', 'horizons', ...(value.version === 3 ? ['coverage'] : [])]) ||
      !Array.isArray(source.observed) || source.observed.length > 5000 || source.observed.some((day, i, all) => typeof day !== 'string' || !isoDate(day) || i > 0 && day <= String(all[i - 1])) ||
      !Array.isArray(source.cells) || source.cells.length > 250000 || !Number.isSafeInteger(source.future) || Number(source.future) < 0 || !isRecord(source.horizons)) return invalid();
    if (value.version === 3) checkedPublicCoverage(source.coverage, exportContracts[kind as Kind], source.observed as string[]);
    for (const [day, range] of Object.entries(source.horizons)) if (!source.observed.includes(day) || !Array.isArray(range) || range.length !== 2 || range.some(d => typeof d !== 'string' || !isoDate(d)) || range[0] > range[1]) return invalid();
    const allowed = new Set([...Object.keys(profileColumns[kind as Kind]), ...(kind === 'KA_003' ? ['age', 'overdue', 'planYear'] : kind === 'KA_006' ? ['age'] : kind === 'KA_005' ? ['flavor', 'frequency'] : [])]);
    for (const group of source.cells) {
      if (!isRecord(group) || !hasKeys(group, ['date', 'origin', 'dims', 'sums', 'hist']) || typeof group.date !== 'string' || !isoDate(group.date) || (kind === 'KA_003' || kind === 'KA_006') && !source.observed.includes(group.date) || kind === 'KA_001' && group.date > String(source.observed.at(-1)) ||
        typeof group.origin !== 'string' || (kind === 'KA_005' ? !source.observed.includes(group.origin) : group.origin !== '') || !isRecord(group.dims) || !hasKeys(group.dims, [...allowed]) ||
        Object.entries(group.dims).some(([dim, label]) => !allowed.has(dim) || typeof label !== 'string' || !label || !safeLabel(label)) ||
        !isRecord(group.sums) || Object.entries(group.sums).some(([field, amount]) => !numericFields.includes(field) || (!Number.isSafeInteger(amount) || !['volume', 'receivable', 'credit'].includes(field) && Number(amount) < 0)) || !isRecord(group.hist)) return invalid();
      for (const [field, rows] of Object.entries(group.hist)) if (!histFields.includes(field) || !Array.isArray(rows) || rows.some(row => !Array.isArray(row) || row.length !== 2 || !Number.isSafeInteger(row[0]) || !Number.isSafeInteger(row[1]) || Number(row[1]) <= 0)) return invalid();
    }
    for (const field of ['contracts', 'entities', 'weights']) {
      const groups = source[field];
      if (!Array.isArray(groups) || groups.length > 1000000) return invalid();
      for (const group of groups) if (!isRecord(group) || !hasKeys(group, ['cells', 'count', ...(Object.hasOwn(group, 'errors') ? ['errors'] : []), ...(Object.hasOwn(group, 'statuses') ? ['statuses'] : []), ...(Object.hasOwn(group, 'evidence') ? ['evidence'] : [])]) || !Number.isSafeInteger(group.count) || Number(group.count) <= 0 || !Array.isArray(group.cells) || !group.cells.length || group.cells.some((n, i, all) => !Number.isSafeInteger(n) || n < 0 || n >= (source.cells as unknown[]).length || i > 0 && n <= all[i - 1])) return invalid();
      for (const group of groups) if (Object.hasOwn(group, 'evidence')) {
        if (field !== 'entities' || !Array.isArray(group.evidence) || group.evidence.some((n: number, i: number, all: number[]) => !Number.isSafeInteger(n) || n < 0 || n >= (source.observed as unknown[]).length || i > 0 && n <= all[i - 1])) return invalid();
      }
      for (const group of groups) for (const fieldName of ['errors', 'statuses']) if (Object.hasOwn(group, fieldName)) {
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

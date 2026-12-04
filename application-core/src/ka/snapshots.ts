import { facetField, lookupMappings, type Mapping } from './mappings';
import { week } from './analysis';
import { cell, rowKey, type Partition, type Row } from './schema';

export type SnapshotKind = 'KA_003' | 'KA_006';
export type Snapshot = { kind: SnapshotKind; execution: string; rows: Row[] };
export const days = (later: string, earlier: string) => (Date.parse(later) - Date.parse(earlier)) / 86400000;
export const dateOnly = (value: string | null) => value?.slice(0, 10) ?? null;

export const safeStatus = ['Buchungsdaten fehlerhaft', 'geprüft hat Fehler', 'Prognose', 'Entwurf',
  'für Buchung', 'Buchungsdaten geprüft', 'geprüft_OK'] as const;
export type Filter = { company?: string; sector?: string; version?: string; invoiceType?: string; locked?: string; error?: string };
const columns: Record<keyof Filter, string> = { company: 'Gesellschaft', sector: 'Sparte', version: 'VertragVersion',
  invoiceType: 'Rechnungsart', locked: 'Abrechnungssperre', error: 'Fehlergrund' };
const clean = (value: string | null) => value?.trim() || null;
const errorGroup = (kind: SnapshotKind, row: Row) => clean(cell(kind, row, kind === 'KA_003' ? 'Fehlergrund' : 'FEHLERGRUND'));
const errorLabel = (error: string | null) => error === null ? 0 : 1;
const statusCode = (row: Row) => safeStatus.findIndex(value => value === clean(cell('KA_006', row, 'RECHNUNGSSTATUS'))) + 1;
const lockCode = (row: Row) => {
  const value = clean(cell('KA_003', row, 'Abrechnungssperre'))?.toLowerCase();
  return value === 'ja' ? 1 : value === 'nein' ? 0 : 2;
};

export const ageLabels = ['Negativ', '0–7 Tage', '8–28 Tage', '29–90 Tage', 'Ab 91 Tagen', 'Datum fehlt'];
function ageGroup(execution: string, value: string | null) {
  if (!value) return 5;
  const age = days(execution, value.slice(0, 10));
  return age < 0 ? 0 : age <= 7 ? 1 : age <= 28 ? 2 : age <= 90 ? 3 : 4;
}

export type GroupMovement = { before: number; incoming: number; shiftIn: number; outgoing: number; shiftOut: number; after: number };
export type Measures = Record<string, number | null>;
export type SnapshotPoint = { date: string; week: string; previous?: string; values: Measures };
export const errorFields = ['before', 'incoming', 'shiftIn', 'outgoing', 'shiftOut', 'after'] as const;
const groupInitial = (): GroupMovement => ({ before: 0, incoming: 0, shiftIn: 0, outgoing: 0, shiftOut: 0, after: 0 });
const canonical = (row: Row, column: string) => clean(cell('KA_003', row, column));

export function dimensionChoices(rows: Row[]) {
  return Object.fromEntries(Object.entries(columns).map(([field, column]) =>
    [field, [...new Set(rows.map(row => canonical(row, column)))].sort((a, b) => (a ?? '').localeCompare(b ?? '', 'de'))]));
}

export function snapshotSeries(kind: SnapshotKind, filters: Filter = {}, mappings: Mapping[] = []) {
  const compiled = lookupMappings(mappings);
  const series: SnapshotPoint[] = [];
  let previous: Snapshot | undefined;
  let pending: Snapshot | undefined;
  const seen = new Set<string>();
  let rawGroups: { name: string | null; changes: GroupMovement }[] = [];
  let dimensions: ReturnType<typeof dimensionChoices> = {};
  const userFilters = Object.entries(filters) as [keyof Filter, string][];
  function evaluate(current: Snapshot) {
    const rows = kind === 'KA_003' ? current.rows.filter(row =>
      userFilters.every(([key, value]) => canonical(row, columns[key]) === value)) : current.rows;
    const before = new Map((previous?.rows ?? []).map(row => [rowKey(kind, row), row]));
    const after = new Map(rows.map(row => [rowKey(kind, row), row]));
    const values: Measures = { stock: after.size, interval: previous ? days(current.execution, previous.execution) : null };
    const groups = new Map<string | null, GroupMovement>();
    const publicGroups = [groupInitial(), groupInitial()];
    const byError = (reason: string | null) => {
      if (!groups.has(reason)) groups.set(reason, groupInitial());
      return groups.get(reason)!;
    };
    const statusMoves = Array.from({ length: 64 }, () => 0);
    const errorMoves = [0, 0, 0, 0];
    const age = Array.from({ length: 6 }, () => 0), overdue = age.slice(), bookingAge = age.slice();
    const sectors = [0, 0, 0], types = [0, 0, 0, 0, 0];
    const knownTypes = ['JVA', 'SR', 'Turnusrechnung', 'Schlussrechnung'];
    const risk = Array.from({ length: 36 }, () => 0), observedExit = risk.slice();
    const ageError = Array.from({ length: 12 }, () => 0);
    const statuses = Array.from({ length: 8 }, () => 0), locks = [0, 0, 0];
    let incoming = 0, outgoing = 0, shifts = 0, retained = 0, reentry = 0, missingOrders = 0, mismatchedAge = 0;
    for (const [id, row] of after) {
      const error = errorGroup(kind, row), category = errorLabel(error);
      const old = before.get(id);
      for (const [dimension, code] of compiled(kind, row)) {
        const metrics = ['stock'];
        if (kind === 'KA_006') {
          const status = statusCode(row);
          if (status === 1 || status === 2) metrics.push('statusError');
          if (status === 3 || status === 5) metrics.push('status' + status);
        }
        for (const metric of metrics) {
          const field = facetField(dimension, code, metric);
          values[field] = (values[field] ?? 0) + 1;
        }
      }
      byError(error).after++;
      publicGroups[category].after++;
      if (kind === 'KA_003') {
        const a = ageGroup(current.execution, cell(kind, row, 'Abrechnungsdatum'));
        const b = ageGroup(current.execution, cell(kind, row, 'Überfällig Am'));
        age[a]++;
        overdue[b]++;
        ageError[b * 2 + category]++;
        locks[lockCode(row)]++;
        const sector = canonical(row, 'Sparte');
        sectors[sector === 'Strom' ? 0 : sector === 'Gas' ? 1 : 2]++;
        types[knownTypes.indexOf(canonical(row, 'Rechnungsart') ?? '') + 1]++;
        const reported = cell(kind, row, 'Überfälligkeit IN Tagen'), due = dateOnly(cell(kind, row, 'Überfällig Am'));
        if (reported !== null && due && Number(reported) !== days(current.execution, due)) mismatchedAge++;
      } else {
        statuses[statusCode(row)]++;
        bookingAge[ageGroup(current.execution, cell(kind, row, 'ANGELEGTAM'))]++;
        if (!clean(cell(kind, row, 'ABRAUFTRAGID'))) missingOrders++;
        if (old) statusMoves[statusCode(old) * 8 + statusCode(row)]++;
      }
      if (!old) {
        incoming++;
        if (seen.has(id)) reentry++;
        byError(error).incoming++;
        publicGroups[category].incoming++;
      } else {
        retained++;
        const oldError = errorGroup(kind, old);
        if (oldError !== error) {
          shifts++;
          byError(oldError).shiftOut++;
          byError(error).shiftIn++;
          errorMoves[errorLabel(oldError) * 2 + category]++;
          if (errorLabel(oldError) !== category) {
            publicGroups[errorLabel(oldError)].shiftOut++;
            publicGroups[category].shiftIn++;
          }
        }
      }
    }
    for (const [id, row] of before) {
      const error = errorGroup(kind, row), category = errorLabel(error);
      if (kind === 'KA_003' && previous) {
        const age = ageGroup(previous.execution, cell(kind, row, 'Überfällig Am'));
        const segment = age * 6 + category * 3 + lockCode(row);
        risk[segment]++;
        if (!after.has(id)) observedExit[segment]++;
      }
      byError(error).before++;
      publicGroups[category].before++;
      if (!after.has(id)) {
        outgoing++;
        byError(error).outgoing++;
        publicGroups[category].outgoing++;
      }
    }
    const pair = Boolean(previous);
    Object.assign(values, { incoming: pair ? incoming : null, outgoing: pair ? outgoing : null,
      retained: pair ? retained : null, shifts: pair ? shifts : null, reentry: pair ? reentry : null,
      newOnly: pair ? incoming - reentry : null });
    for (const [index, group] of publicGroups.entries()) {
      for (const field of errorFields) values['error' + index + field] = field === 'after' || pair ? group[field] : null;
      values['errorNet' + index] = pair ? group.after - group.before : null;
    }
    const add = (prefix: string, counts: number[], available = true) => counts.forEach((value, i) => {
      values[prefix + i] = available ? value : null;
    });
    if (kind === 'KA_003') {
      add('sector', sectors);
      add('rawType', types);
      add('age', age);
      add('overdue', overdue);
      add('lock', locks);
      add('errorMove', errorMoves, pair);
      add('ageError', ageError);
      add('risk', risk, pair);
      add('observedExit', observedExit, pair);
      values.ageQuality = mismatchedAge;
      dimensions = dimensionChoices(current.rows);
    } else {
      add('bookingAge', bookingAge);
      add('status', statuses);
      add('statusMove', statusMoves, pair);
      values.statusError = statuses[1] + statuses[2];
      values.missingOrder = missingOrders;
    }
    if (pair && [...groups.values()].some(group => group.before + group.incoming + group.shiftIn -
        group.outgoing - group.shiftOut !== group.after)) throw new Error('Die private Fehlergruppenbilanz ist widersprüchlich.');
    rawGroups = [...groups].map(([name, changes]) => ({ name, changes }));
    series.push({ date: current.execution, week: week(current.execution), previous: previous?.execution, values });
    after.forEach((_row, id) => seen.add(id));
    previous = { ...current, rows };
  }
  return {
    add(part: Partition) {
      if (part.kind !== kind) return;
      const snapshot: Snapshot = { ...part, kind };
      if (pending && week(pending.execution) !== week(snapshot.execution)) evaluate(pending);
      pending = snapshot;
    },
    finish() {
      if (pending) { evaluate(pending); pending = undefined; }
      return { series, rawGroups, dimensions };
    },
  };
}

export function distinctOrders(orders: Snapshot, bookings: Snapshot) {
  const a = new Set(orders.rows.map(row => rowKey('KA_003', row)));
  const b = new Set<string>();
  let withoutOrder = 0;
  for (const row of bookings.rows) {
    const id = clean(cell('KA_006', row, 'ABRAUFTRAGID'));
    if (id) b.add(id);
    else withoutOrder++;
  }
  let intersection = 0;
  for (const id of b) if (a.has(id)) intersection++;
  return { orders: a.size, bookingOrders: b.size, intersection, union: a.size + b.size - intersection, withoutOrder };
}

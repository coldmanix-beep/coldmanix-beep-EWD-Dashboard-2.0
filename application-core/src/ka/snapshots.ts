import { errorBreakdown } from './snapshot-groups';
import { facetField, lookupMappings, type Mapping } from './mappings';
import { week } from './analysis';
import { cell, planMonth, rowKey, type Partition, type Row } from './schema';

export type SnapshotKind = 'KA_003' | 'KA_006';
export type Snapshot = { kind: SnapshotKind; execution: string; rows: Row[] };
export const days = (later: string, earlier: string) => (Date.parse(later) - Date.parse(earlier)) / 86400000;
export const dateOnly = (value: string | null) => value?.slice(0, 10) ?? null;

export const safeStatus = ['Buchungsdaten fehlerhaft', 'geprüft hat Fehler', 'Prognose', 'Entwurf',
  'für Buchung', 'Buchungsdaten geprüft', 'geprüft_OK', 'Buchungsdaten vorbereitet'] as const;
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

/** Exact private categories used by the legacy stock movement rules. */
export function snapshotMovementClass(kind:SnapshotKind,row:Row,execution:string) {
  const hasError=errorLabel(errorGroup(kind,row));
  if(kind==='KA_006')return statusCode(row)*2+hasError;
  return ageGroup(execution,cell(kind,row,'Überfällig Am'))*6+hasError*3+lockCode(row);
}

/** Additive fields that cannot be reconstructed from normalized cube labels. */
export function snapshotIndependentMeasures(kind: SnapshotKind, row: Row, execution: string): Record<string,number> {
  const result:Record<string,number>={};
  result.stock=1;
  const category=errorLabel(errorGroup(kind,row));
  result['error'+category+'after']=1;
  const contract=clean(cell(kind,row,kind==='KA_003'?'VertragID':'VERTRAGSID'));
  if(!contract) result.missingContract=1;
  if(kind==='KA_003'){
    const age=ageGroup(execution,cell(kind,row,'Abrechnungsdatum'));
    const overdue=ageGroup(execution,cell(kind,row,'Überfällig Am'));
    const lock=lockCode(row);
    result['age'+age]=1;result['overdue'+overdue]=1;result['lock'+lock]=1;
    result['ageError'+(overdue*2+category)]=1;
    result['riskNow'+(overdue*6+category*3+lock)]=1;
    const sector=clean(cell(kind,row,'Sparte'));
    result['sector'+(sector==='Strom'?0:sector==='Gas'?1:2)]=1;
    const month=cell(kind,row,'Abrechnungsmonat'),plan=planMonth(month);
    if(plan) result['plan_'+plan.replace('-','')]=1;
    else { result.planUnknown=1;result[month?.trim()?'planInvalid':'planMissing']=1; }
    const type=clean(cell(kind,row,'Rechnungsart'));
    result['rawType'+(['JVA','SR','Turnusrechnung','Schlussrechnung'].indexOf(type??'')+1)]=1;
    const reported=cell(kind,row,'Überfälligkeit IN Tagen'),due=dateOnly(cell(kind,row,'Überfällig Am'));
    if(due&&reported!==null&&Number(reported)!==days(execution,due))result.ageQuality=1;
    if(due){const late=days(execution,due);if(late>=0){result.overdueCases=1;result.overdueDays=late;}}
  } else {
    const status=statusCode(row);
    result['status'+status]=1;result['statusGroup'+status+'after']=1;
    result['bookingAge'+ageGroup(execution,cell(kind,row,'ANGELEGTAM'))]=1;
    if(status===1||status===2)result.statusError=1;
    if(!clean(cell(kind,row,'ABRAUFTRAGID')))result.missingOrder=1;
  }
  return result;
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

export function snapshotSeries(kind: SnapshotKind, filters: Filter = {}, mappings: Mapping[] = [], weekly = false) {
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
    const statusMoves = Array.from({ length: (safeStatus.length + 1) ** 2 }, () => 0);
    const errorMoves = [0, 0, 0, 0];
    const age = Array.from({ length: 6 }, () => 0), overdue = age.slice(), bookingAge = age.slice();
    const sectors = [0, 0, 0], types = [0, 0, 0, 0, 0];
    const knownTypes = ['JVA', 'SR', 'Turnusrechnung', 'Schlussrechnung'];
    const risk = Array.from({ length: 36 }, () => 0), observedExit = risk.slice(), riskNow = risk.slice();
    const ageError = Array.from({ length: 12 }, () => 0);
    const statuses = Array.from({ length: safeStatus.length + 1 }, () => 0), locks = [0, 0, 0];
    const statusFlow = statuses.map(() => groupInitial());
    const contracts = new Set<string>();
    const contractGroups = new Map<string, Set<string>>();
    let overdueDays = 0, overdueCases = 0, missingContract = 0;
    const addValue = (field: string, value: number) => { values[field] = (values[field] ?? 0) + value; };
    let incoming = 0, outgoing = 0, shifts = 0, retained = 0, reentry = 0, missingOrders = 0, mismatchedAge = 0;
    for (const [id, row] of after) {
      const error = errorGroup(kind, row), category = errorLabel(error);
      const old = before.get(id);
      const facets = compiled(kind, row);
      for (const dimension of ['company', 'version', 'invoice', 'sector']) {
        if (!facets.some(([key]) => key === dimension)) addValue('unknown_' + dimension, 1);
      }
      const contract = clean(cell(kind, row, kind === 'KA_003' ? 'VertragID' : 'VERTRAGSID'));
      if (contract) contracts.add(contract);
      else missingContract++;
      for (const [dimension, code] of facets) {
        if (contract) {
          const key = facetField(dimension, code, 'contracts');
          const group = contractGroups.get(key) ?? new Set<string>();
          group.add(contract);
          contractGroups.set(key, group);
        }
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
        const independent = snapshotIndependentMeasures(kind,row,current.execution);
        for(const [field,amount] of Object.entries(independent))if(field.startsWith('plan'))addValue(field,amount);
        const a = ageGroup(current.execution, cell(kind, row, 'Abrechnungsdatum'));
        const b = ageGroup(current.execution, cell(kind, row, 'Überfällig Am'));
        age[a]++;
        overdue[b]++;
        ageError[b * 2 + category]++;
        const locked = lockCode(row);
        locks[locked]++;
        riskNow[b * 6 + category * 3 + locked]++;
        const sector = canonical(row, 'Sparte');
        sectors[sector === 'Strom' ? 0 : sector === 'Gas' ? 1 : 2]++;
        const typeIndex=knownTypes.indexOf(canonical(row, 'Rechnungsart') ?? '') + 1;
        types[typeIndex] += independent['rawType'+typeIndex] ?? 0;
        const due = dateOnly(cell(kind, row, 'Überfällig Am'));
        if (due) {
          const difference = days(current.execution, due);
          mismatchedAge += independent.ageQuality ?? 0;
          if (difference >= 0) {
            overdueDays += difference;
            overdueCases++;
            for (const [dimension, code] of facets) {
              addValue(facetField(dimension, code, 'overdueCases'), 1);
              addValue(facetField(dimension, code, 'overdueDays'), difference);
            }
          }
        }
        if (lockCode(row) === 1) {
          for (const [dimension, code] of facets) addValue(facetField(dimension, code, 'lock1'), 1);
        }
      } else {
        const activeStatus = statusCode(row);
        const currentStatus = statusFlow[activeStatus];
        statuses[activeStatus]++;
        currentStatus.after++;
        if (!old) currentStatus.incoming++;
        else {
          const previousStatus = statusCode(old);
          if (previousStatus !== activeStatus) {
            statusFlow[previousStatus].shiftOut++;
            currentStatus.shiftIn++;
          }
        }
        bookingAge[ageGroup(current.execution, cell(kind, row, 'ANGELEGTAM'))]++;
        if (!clean(cell(kind, row, 'ABRAUFTRAGID'))) missingOrders++;
        if (old) {
          const from = statusCode(old), to = statusCode(row);
          statusMoves[from < 8 && to < 8 ? from * 8 + to : from === 8 ? 72 + to : 64 + from]++;
        }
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
      if (kind === 'KA_006') {
        const flow = statusFlow[statusCode(row)];
        flow.before++;
        if (!after.has(id)) flow.outgoing++;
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
    for (const dimension of ['company', 'version', 'invoice', 'sector']) values['unknown_' + dimension] ??= 0;
    values.contracts = contracts.size;
    values.missingContract = missingContract;
    for (const [field, members] of contractGroups) values[field] = members.size;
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
      add('riskNow', riskNow);
      add('observedExit', observedExit, pair);
      values.ageQuality = mismatchedAge;
      values.planUnknown ??= 0;
      values.planMissing ??= 0;
      values.planInvalid ??= 0;
      values.overdueCases = overdueCases;
      values.overdueMean = overdueCases ? overdueDays / overdueCases : null;
      for (const field of Object.keys(values).filter(key => key.endsWith('_overdueCases'))) {
        const prefix = field.slice(0, -'overdueCases'.length);
        values[prefix + 'overdueMean'] = values[prefix + 'overdueDays']! / values[field]!;
      }
      dimensions = dimensionChoices(current.rows);
    } else {
      add('bookingAge', bookingAge);
      add('status', statuses);
      add('statusMove', statusMoves, pair);
      statusFlow.forEach((group, i) => {
        for (const field of errorFields) values['statusGroup' + i + field] = field === 'after' || pair ? group[field] : null;
        if (pair && group.before + group.incoming + group.shiftIn - group.outgoing - group.shiftOut !== group.after) {
          throw new Error('Die Buchungsstatus-Bilanz ist widersprüchlich.');
        }
      });
      values.statusError = statuses[1] + statuses[2];
      values.missingOrder = missingOrders;
    }
    if (pair && [...groups.values()].some(group => group.before + group.incoming + group.shiftIn -
        group.outgoing - group.shiftOut !== group.after)) throw new Error('Die private Fehlergruppenbilanz ist widersprüchlich.');
    Object.assign(values, errorBreakdown(kind, current.execution, before, after, pair, compiled));
    rawGroups = [...groups].map(([name, changes]) => ({ name, changes }));
    series.push({ date: current.execution, week: week(current.execution), previous: previous?.execution, values });
    after.forEach((_row, id) => seen.add(id));
    previous = { ...current, rows };
  }
  return {
    add(part: Partition) {
      if (part.kind !== kind) return;
      const snapshot: Snapshot = { ...part, kind };
      if (!weekly) { evaluate(snapshot); return; }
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

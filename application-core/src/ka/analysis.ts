import { adapters, addAmounts, cell, rowKey, kaTypes as types, type Kind, type Partition, type Row } from './schema';
import { forecast, type Fristart } from './forecast';

export const week = (date: string) => {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
export function weekGaps(dates: string[]) {
  const weeks = [...new Set(dates.map(week))].sort();
  const gaps: string[] = [];
  for (let i = 1; i < weeks.length; i++) {
    const start = new Date(weeks[i - 1] + 'T00:00:00Z');
    start.setUTCDate(start.getUTCDate() + 7);
    while (start.toISOString().slice(0, 10) < weeks[i]) {
      gaps.push(start.toISOString().slice(0, 10));
      start.setUTCDate(start.getUTCDate() + 7);
    }
  }
  return gaps;
}

function indexed(kind: Kind, rows: Row[]) {
  return new Map(rows.map(row => [rowKey(kind, row), row]));
}
function compare(kind: 'KA_003' | 'KA_006', rows: Row[], before: Partition | undefined) {
  if (!before) return { previous: null, in: null, out: null, changed: null, statusChanges: null, blocks: null };
  const previous = indexed(kind, before.rows), current = indexed(kind, rows);
  let incoming = 0, outgoing = 0, changed = 0, statusChanges = 0, blocks = 0;
  const status = kind === 'KA_003' ? 'Fehlergrund' : 'RECHNUNGSSTATUS';
  for (const [key, row] of current) {
    const old = previous.get(key);
    if (!old) incoming++;
    else {
      if (JSON.stringify(row) !== JSON.stringify(old)) changed++;
      if ((cell(kind, row, status)?.trim() || null) !== (cell(kind, old, status)?.trim() || null)) statusChanges++;
      if (kind === 'KA_003' && cell(kind, row, 'Abrechnungssperre') !== cell(kind, old, 'Abrechnungssperre')) blocks++;
    }
  }
  for (const key of previous.keys()) if (!current.has(key)) outgoing++;
  return { previous: before.execution, in: incoming, out: outgoing, changed, statusChanges, blocks: kind === 'KA_003' ? blocks : null };
}

export const dimensionRegistry = { Gesellschaft: 'KA_003', Sparte: 'KA_003', ForecastGesellschaft: null } as const;

function ageDiscrepancies(rows: Row[], execution: string) {
  let ageChecks = 0;
  for (const row of rows) {
    const due = cell('KA_003', row, 'Überfällig Am')?.slice(0, 10);
    const age = cell('KA_003', row, 'Überfälligkeit IN Tagen');
    if (due && age !== null && (Date.parse(execution) - Date.parse(due)) / 86400000 !== Number(age)) ageChecks++;
  }
  return ageChecks;
}

function addByOrder(index: Map<string, Row[]>, kind: 'KA_001' | 'KA_006', row: Row) {
  const id = cell(kind, row, 'ABRAUFTRAGID');
  if (id) {
    const found = index.get(id);
    if (found) found.push(row);
    else index.set(id, [row]);
  }
}
function joins(orders: Partition | undefined, delta: Map<string, Row>, issuedByOrder: Map<string, Map<string, Row>>,
  unposted: Partition | undefined, execution: string, deltaAvailable: boolean) {
  const unpostedByOrder = new Map<string, Row[]>();
  for (const row of unposted?.rows ?? []) addByOrder(unpostedByOrder, 'KA_006', row);
  let order001 = 0, order006 = 0, multi = 0, mismatch = 0, unknownContract = 0, noMatch = 0, chronology = 0;
  for (const row of orders?.rows ?? []) {
    const id = cell('KA_003', row, 'AbrechnungID')!;
    const contract = cell('KA_003', row, 'VertragID');
    let badContract = false, missing = false, badDate = false;
    const find = (kind: 'KA_001' | 'KA_006', candidates: Iterable<Row>) => {
      let matches = 0;
      for (const invoice of candidates) {
        const theirContract = cell(kind, invoice, 'VERTRAGSID');
        if (!contract || !theirContract) { missing = true; continue; }
        if (theirContract !== contract) { badContract = true; continue; }
        const date = cell(kind, invoice, 'ANGELEGTAM')?.slice(0, 10) ?? cell(kind, invoice, 'RECHNUNGSDATUM')?.slice(0, 10);
        if (!date || date > execution) { badDate = true; continue; }
        matches++;
      }
      return matches;
    };
    const a = find('KA_001', issuedByOrder.get(id)?.values() ?? []);
    const b = find('KA_006', unpostedByOrder.get(id) ?? []);
    if (a) order001++;
    if (b) order006++;
    if (a > 1 || b > 1) multi++;
    if (badContract) mismatch++;
    if (missing) unknownContract++;
    if (badDate) chronology++;
    if (!a && !b) noMatch++;
  }
  let invoiceMatches = 0, invoiceConflicts = 0, invoiceUnassigned = 0;
  for (const row of unposted?.rows ?? []) {
    const found = delta.get(rowKey('KA_006', row));
    if (!found) { invoiceUnassigned++; continue; }
    invoiceMatches++;
    if (['VERTRAGSID', 'RECHNUNGSDATUM', 'RECHNUNGSSTATUS', 'ABRAUFTRAGID'].some(column =>
      cell('KA_001', found, column) !== cell('KA_006', row, column))) invoiceConflicts++;
  }
  return { order001: orders && deltaAvailable ? order001 : null, order006: orders && unposted ? order006 : null,
    multi: orders && (deltaAvailable || unposted) ? multi : null,
    mismatch: orders && (deltaAvailable || unposted) ? mismatch : null,
    unknownContract: orders && (deltaAvailable || unposted) ? unknownContract : null,
    noMatch: orders && deltaAvailable && unposted ? noMatch : null, chronology: orders && (deltaAvailable || unposted) ? chronology : null,
    invoiceMatches: unposted && deltaAvailable ? invoiceMatches : null,
    invoiceConflicts: unposted && deltaAvailable ? invoiceConflicts : null,
    invoiceUnassigned: unposted && deltaAvailable ? invoiceUnassigned : null };
}

function groupDays(partitions: Partition[]) {
  const byDate = new Map<string, Map<Kind, Partition>>();
  for (const part of partitions) {
    let list = byDate.get(part.execution);
    if (!list) byDate.set(part.execution, list = new Map());
    list.set(part.kind, part);
  }
  return [...byDate].sort(([a], [b]) => a.localeCompare(b));
}

export function analysisSession(month: string, filter: Fristart | '' = '', openEnd = false) {
  const delta = new Map<string, Row>();
  const issuedByOrder = new Map<string, Map<string, Row>>();
  const previous = new Map<Kind, Partition>();
  const observed = new Map<Kind, string[]>(types.map(kind => [kind, []]));
  let hasInvoiceHistory = false;
  function oneDay(execution: string, snapshot: Map<Kind, Partition>) {
    for (const kind of snapshot.keys()) observed.get(kind)?.push(execution);
    const invoices = snapshot.get('KA_001');
    let newInvoices = 0, changedInvoices = 0;
    for (const row of invoices?.rows ?? []) {
      const key = rowKey('KA_001', row);
      const old = delta.get(key);
      if (!old) newInvoices++;
      else if (JSON.stringify(row) !== JSON.stringify(old)) changedInvoices++;
      const oldOrder = old && cell('KA_001', old, 'ABRAUFTRAGID');
      if (oldOrder) {
        const indexed = issuedByOrder.get(oldOrder);
        indexed?.delete(key);
        if (!indexed?.size) issuedByOrder.delete(oldOrder);
      }
      const order = cell('KA_001', row, 'ABRAUFTRAGID');
      if (order) {
        let indexed = issuedByOrder.get(order);
        if (!indexed) issuedByOrder.set(order, indexed = new Map());
        indexed.set(key, row);
      }
      delta.set(key, row);
    }
    hasInvoiceHistory ||= Boolean(invoices);
    const orders = snapshot.get('KA_003'), unposted = snapshot.get('KA_006'), weighted = snapshot.get('KA_005');
    const orderChanges = orders ? compare('KA_003', orders.rows, previous.get('KA_003')) : null;
    const unpostedChanges = unposted ? compare('KA_006', unposted.rows, previous.get('KA_006')) : null;
    const links = joins(orders, delta, issuedByOrder, unposted, execution, hasInvoiceHistory);
    const totals = {
      KA_001: invoices?.rows.length ?? null, KA_003: orders?.rows.length ?? null,
      KA_005: weighted?.rows.length ?? null, KA_006: unposted?.rows.length ?? null,
    };
    const dimensions = new Map<string, { company: string | null; sector: string | null; count: number }>();
    for (const row of orders?.rows ?? []) {
      const company = cell('KA_003', row, 'Gesellschaft'), sector = cell('KA_003', row, 'Sparte');
      const key = JSON.stringify([company, sector]);
      const group = dimensions.get(key) ?? { company, sector, count: 0 };
      group.count++;
      dimensions.set(key, group);
    }
    if (orders) previous.set('KA_003', orders);
    if (unposted) previous.set('KA_006', unposted);
    return {
      execution, totals, deltaStock: hasInvoiceHistory ? delta.size : null,
      newInvoices: invoices ? newInvoices : null, changedInvoices: invoices ? changedInvoices : null,
      amounts: invoices ? addAmounts([...delta.values()].map(row => cell('KA_001', row, 'GESAMTRECHNUNG'))) : null,
      orderChanges, unpostedChanges, links,
      ageChecks: orders ? ageDiscrepancies(orders.rows, execution) : null, dimensions: [...dimensions.values()],
      forecast: weighted ? forecast(weighted.rows, month, filter, openEnd) : null,
    };
  }
  const series: ReturnType<typeof oneDay>[] = [];
  return {
    add(partitions: Partition[]) {
      for (const [execution, snapshot] of groupDays(partitions)) {
        if (series.at(-1) && series.at(-1)!.execution >= execution) throw new Error('Analysestände müssen chronologisch gelesen werden.');
        series.push(oneDay(execution, snapshot));
      }
    },
    finish() {
      const gaps = Object.fromEntries(types.map(kind => [kind, weekGaps(observed.get(kind)!)])) as Record<Kind, string[]>;
      return { month, filter, series, gaps };
    },
  };
}

export function calculate(partitions: Partition[], month: string, filter: Fristart | '' = '') {
  const session = analysisSession(month, filter);
  session.add(partitions);
  return session.finish();
}
export type Audit = ReturnType<typeof calculate>;

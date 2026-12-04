import { facetField, lookupMappings, type Mapping } from './mappings';
import { cell, rowKey, type Partition } from './schema';
import { dateOnly, days } from './snapshots';
import { distribution, monthKey } from './planning';

export const rawTypes = ['JVA', 'SR', 'Turnusrechnung', 'Schlussrechnung'] as const;
type Invoice = {
  id: string; order: string | null; contract: string | null; date: string | null; bis: string | null;
  created: string | null; booked: boolean; invoiceType: number; originalLag: number | null; knownAt: string; facets: ReturnType<ReturnType<typeof lookupMappings>>;
};
export function invoiceRegister(mappings: Mapping[] = []) {
  const groups = lookupMappings(mappings);
  const records = new Map<string, Invoice>();
  let observed = '';
  return {
    add(part: Partition) {
      if (part.kind !== 'KA_001') return;
      if (part.execution < observed) throw new Error('Das Rechnungsregister erwartet chronologische Ausführungsdaten.');
      observed = part.execution;
      for (const row of part.rows) {
        const id = rowKey('KA_001', row);
        const original = cell('KA_001', row, 'LATENZ_RECHNUNG_TAGE');
        records.set(id, { id, order: cell('KA_001', row, 'ABRAUFTRAGID'), contract: cell('KA_001', row, 'VERTRAGSID'),
          date: dateOnly(cell('KA_001', row, 'RECHNUNGSDATUM')), bis: dateOnly(cell('KA_001', row, 'BIS')),
          created: dateOnly(cell('KA_001', row, 'ANGELEGTAM')), booked: cell('KA_001', row, 'RECHNUNGSSTATUS')?.trim() === 'Gebucht',
          invoiceType: rawTypes.findIndex(value => value === cell('KA_001', row, 'RECHNUNGSART')) + 1,
          originalLag: original === null ? null : Number(original), knownAt: part.execution, facets: groups('KA_001', row) });
      }
    },
    rows() { return records.values(); },
    observed() { return observed; },
  };
}

export function outputByDate(invoices: Iterable<Invoice>, cutoff: string) {
  const dates = new Map<string, Record<string, number>>();
  const cohort = new Map<string, number>();
  const created = new Map<string, number>();
  const sample: { days: number; weight: number }[] = [];
  let stock = 0, future = 0, missingDate = 0, missingBis = 0, negativeLag = 0, lagMismatch = 0;
  const lagGroups = Array.from({ length: 5 }, () => [] as typeof sample);
  const lagBins = [0, 0, 0, 0, 0, 0];
  for (const invoice of invoices) {
    if (invoice.knownAt > cutoff) throw new Error('Die Rechnungsversion liegt nach dem Auswertungsstichtag.');
    stock++;
    if (invoice.created && invoice.created <= cutoff) created.set(invoice.created, (created.get(invoice.created) ?? 0) + 1);
    if (!invoice.booked) continue;
    if (!invoice.date) { missingDate++; continue; }
    if (invoice.date > cutoff) { future++; continue; }
    const group = dates.get(invoice.date) ?? { issued: 0 };
    group.issued++;
    for (const [dimension, code] of invoice.facets) {
      const field = facetField(dimension, code, 'issued');
      group[field] = (group[field] ?? 0) + 1;
    }
    const type = 'type' + invoice.invoiceType;
    group[type] = (group[type] ?? 0) + 1;
    dates.set(invoice.date, group);
    if (!invoice.bis) { missingBis++; continue; }
    const month = monthKey(invoice.bis);
    cohort.set(month, (cohort.get(month) ?? 0) + 1);
    const lag = days(invoice.date, invoice.bis);
    if (invoice.originalLag !== null && invoice.originalLag !== lag) lagMismatch++;
    if (lag < 0) { negativeLag++; lagBins[0]++; continue; }
    const x = { days: lag, weight: 1 };
    sample.push(x);
    lagGroups[invoice.invoiceType].push(x);
    lagBins[lag <= 7 ? 1 : lag <= 28 ? 2 : lag <= 60 ? 3 : lag <= 90 ? 4 : 5]++;
  }
  const latency = distribution(sample);
  const groupLatency = lagGroups.flatMap((group, i) => {
    const result = distribution(group);
    return [['sample' + i, result.count], ['p50_' + i, result.p50], ['p75_' + i, result.p75], ['p90_' + i, result.p90]] as const;
  });
  return { dates, created, cohort, stock, future, missingDate, missingBis, negativeLag, lagMismatch, latency, groupLatency, lagBins };
}

export function departureEvidence(invoices: Iterable<Invoice>, departed: Map<string, { contract: string | null }>, earlier: string, later: string) {
  const matches = new Set<string>();
  for (const invoice of invoices) {
    if (!invoice.order || !invoice.contract || departed.get(invoice.order)?.contract !== invoice.contract ||
        !invoice.booked || !invoice.date || invoice.date > later || invoice.knownAt <= earlier || invoice.knownAt > later ||
        !invoice.created || invoice.created > later) continue;
    matches.add(invoice.order);
  }
  return matches;
}

export function bookedTransitions(invoices: Iterable<Invoice>, gone: ReturnType<typeof import('./relations').removedBookings>,
  previous: string, current: string) {
  let confirmed = 0, contradictions = 0, missingContext = 0, outsideWindow = 0;
  for (const invoice of invoices) {
    const former = gone.get(invoice.id);
    if (!former) continue;
    if (invoice.knownAt > current || invoice.knownAt <= previous || !invoice.date || invoice.date > current ||
        !invoice.created || invoice.created > current) { outsideWindow++; continue; }
    if (!invoice.order?.trim() || !invoice.contract?.trim() || !former.order?.trim() ||
        !former.contract?.trim()) { missingContext++; continue; }
    if (!invoice.booked || invoice.order !== former.order || invoice.contract !== former.contract) { contradictions++; continue; }
    confirmed++;
  }
  return { removed: gone.size, confirmed, other: gone.size - confirmed, contradictions, missingContext, outsideWindow };
}

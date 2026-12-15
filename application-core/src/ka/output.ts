import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { amountFor, financeV2, type Finance } from './finance';
import { facetField, lookupMappings, type Mapping } from './mappings';
import { cell, rowKey, type Partition } from './schema';
import { dateOnly, days } from './snapshots';
import { distributionFromCounts, monthKey, plusDays, shiftMonth } from './planning';
import { week } from './analysis';
import type { Point } from './kpi';

export const rawTypes = ['JVA', 'SR', 'Turnusrechnung', 'Schlussrechnung'] as const;
type Invoice = {
  id: string; order: string | null; contract: string | null; date: string | null; bis: string | null;
  financialV2?: ReturnType<typeof financeV2>; financial?: ReturnType<typeof amountFor>; created: string | null; booked: boolean; invoiceType: number; originalLag: number | null; knownAt: string; facets: ReturnType<ReturnType<typeof lookupMappings>>;
};
export function invoiceRegister(mappings: Mapping[] = [], finance?: Finance) {
  const groups = lookupMappings(mappings);
  const records = new Map<string, Invoice>();
  let observed = '';
  const deliveries = new Map<string, number>();
  return {
    add(part: Partition) {
      if (part.kind !== 'KA_001') return;
      if (part.execution < observed) throw new Error('Das Rechnungsregister erwartet chronologische Ausführungsdaten.');
      observed = part.execution;
      let types = part.source?.role === 'BASE' || part.source?.role === 'LEGACY_BASE' ? 1 : 0;
      for (const row of part.rows) {
        const mode = cell('KA_001', row, 'EXPORT_TYP')?.trim().toUpperCase();
        types |= mode === 'BASE' ? 1 : mode === 'DELTA' ? 2 : 4;
        const id = rowKey('KA_001', row);
        const original = cell('KA_001', row, 'LATENZ_RECHNUNG_TAGE');
        records.set(id, { id, order: cell('KA_001', row, 'ABRAUFTRAGID'), contract: cell('KA_001', row, 'VERTRAGSID'),
          date: dateOnly(cell('KA_001', row, 'RECHNUNGSDATUM')), bis: dateOnly(cell('KA_001', row, 'BIS')),
          financialV2: finance?.version === 2 && finance.status === 'approved' ? financeV2(cell('KA_001', row, 'Gutschrift/Forderung'), cell('KA_001', row, 'GESAMTRECHNUNG'), cell('KA_001', row, 'RESTBETRAG')) : undefined,
          financial: finance ? amountFor(finance, cell('KA_001', row, 'Gutschrift/Forderung'), cell('KA_001', row, finance.basis)) : undefined,
          created: dateOnly(cell('KA_001', row, 'ANGELEGTAM')), booked: cell('KA_001', row, 'RECHNUNGSSTATUS')?.trim() === 'Gebucht',
          invoiceType: rawTypes.findIndex(value => value === cell('KA_001', row, 'RECHNUNGSART')) + 1,
          originalLag: original === null ? null : Number(original), knownAt: part.execution, facets: groups('KA_001', row) });
      }
      deliveries.set(observed, types || 4);
    },
    coverage() {
      const flags = [...deliveries.values()];
      return { baseFiles: flags.filter(flag => flag === 1).length,
        deltaFiles: flags.filter(flag => flag === 2).length,
        unknownDelivery: flags.filter(flag => flag !== 1 && flag !== 2).length };
    },
    rows() { return records.values(); },
    observed() { return observed; },
  };
}

export function outputDateAccumulator(cutoff: string) {
  const dates = new Map<string, Record<string, number>>();
  const cohort = new Map<string, number>();
  const created = new Map<string, number>();
  const sample = new Map<number, number>();
  let stock = 0, future = 0, missingDate = 0, missingBis = 0, negativeLag = 0, lagMismatch = 0;
  const lagGroups = Array.from({ length: 5 }, () => new Map<number, number>());
  const lagBins = [0, 0, 0, 0, 0, 0];
  function add(invoice: Invoice) {
    if (invoice.knownAt > cutoff) throw new Error('Die Rechnungsversion liegt nach dem Auswertungsstichtag.');
    stock++;
    if (invoice.created && invoice.created <= cutoff) created.set(invoice.created, (created.get(invoice.created) ?? 0) + 1);
    if (!invoice.booked) return;
    if (!invoice.date) { missingDate++; return; }
    if (invoice.date > cutoff) { future++; return; }
    const group = dates.get(invoice.date) ?? { issued: 0 };
    group.issued++;
    for (const [dimension, code] of invoice.facets) {
      const field = facetField(dimension, code, 'issued');
      group[field] = (group[field] ?? 0) + 1;
    }
    const type = 'type' + invoice.invoiceType;
    group[type] = (group[type] ?? 0) + 1;
    dates.set(invoice.date, group);
    if (!invoice.bis) { missingBis++; return; }
    const month = monthKey(invoice.bis);
    cohort.set(month, (cohort.get(month) ?? 0) + 1);
    const lag = days(invoice.date, invoice.bis);
    if (invoice.originalLag !== null && invoice.originalLag !== lag) lagMismatch++;
    if (lag < 0) { negativeLag++; lagBins[0]++; return; }
    sample.set(lag, (sample.get(lag) ?? 0) + 1);
    const groupLag = lagGroups[invoice.invoiceType];
    groupLag.set(lag, (groupLag.get(lag) ?? 0) + 1);
    lagBins[lag <= 7 ? 1 : lag <= 28 ? 2 : lag <= 60 ? 3 : lag <= 90 ? 4 : 5]++;
  }
  function finish() {
  const latency = distributionFromCounts(sample);
  const groupLatency = lagGroups.flatMap((group, i) => {
    const result = distributionFromCounts(group);
    return [['sample' + i, result.count], ['p50_' + i, result.p50], ['p75_' + i, result.p75], ['p90_' + i, result.p90]] as const;
  });
  return { dates, created, cohort, stock, future, missingDate, missingBis, negativeLag, lagMismatch, latency, groupLatency, lagBins };
  }
  return {add,finish};
}

export function outputByDate(invoices: Iterable<Invoice>, cutoff: string) {
  const aggregate=outputDateAccumulator(cutoff);
  for(const invoice of invoices)aggregate.add(invoice);
  return aggregate.finish();
}

export const outputPeriodKinds = ['outputWeek', 'outputMonth', 'outputYear'] as const;
export type OutputPeriod = typeof outputPeriodKinds[number];
export const outputPeriodMetrics = ['issued', 'contracts', 'withoutContract', 'validLag', 'invalidLag', 'negativeLag',
  'lagMismatch', 'median', 'mean', 'over30', 'over60', 'over90', 'lag0', 'lag1', 'lag2', 'lag3', 'lag4',
  'receivableCents', 'creditCents', 'volumeCents', 'financeCount', 'unexpectedSign', 'missingRest', 'receivableValid', 'creditValid', 'averageCents', 'receivableCount', 'creditCount', 'excluded', 'unclassified'] as const;

type Counter = {
  invoices: number; contracts: Set<string>; withoutContract: number; withoutBis: number; negative: number; mismatch: number;
  lag: Map<number, number>; samples: number; days: number; over30: number; over60: number; over90: number;
  bins: number[];
  receivableValid: number; creditValid: number; volumeCents: bigint; volumeCount: number; v2: boolean; unexpectedSign: number; missingRest: number;
  receivableCents: bigint; creditCents: bigint; receivableCount: number; creditCount: number; excluded: number; unclassified: number;
};
const counter = (): Counter => ({ invoices: 0, contracts: new Set(), withoutContract: 0, withoutBis: 0, negative: 0,
  mismatch: 0, lag: new Map(), samples: 0, days: 0, over30: 0, over60: 0, over90: 0,
  bins: [0, 0, 0, 0, 0],
  receivableValid: 0, creditValid: 0, volumeCents: 0n, volumeCount: 0, v2: false, unexpectedSign: 0, missingRest: 0,
  receivableCents: 0n, creditCents: 0n, receivableCount: 0, creditCount: 0, excluded: 0, unclassified: 0 });

function capture(counter: Counter, invoice: Invoice, lag: number | null, trackContracts = true) {
  counter.invoices++;
  const v2 = invoice.financialV2;
  if (v2) {
    counter.v2 = true;
    if (v2.volume !== null) { counter.volumeCents += v2.volume; counter.volumeCount++; }
    else counter.excluded++;
    if (!v2.category) counter.unclassified++;
    else {
      counter[v2.category === 'receivable' ? 'receivableCount' : 'creditCount']++;
      if (v2.rest === null) counter.missingRest++;
      else if (v2.category === 'receivable') { counter.receivableCents -= v2.rest; counter.receivableValid++; }
      else { counter.creditCents += v2.rest; counter.creditValid++; }
    }
    if (v2.unexpectedSign) counter.unexpectedSign++;
  }
  const amount = v2 ? undefined : invoice.financial;
  if (amount?.state === 'unclassified') counter.unclassified++;
  if (amount?.state === 'excluded') counter.excluded++;
  if (amount?.state === 'included') {
    counter[amount.category + 'Cents' as 'receivableCents' | 'creditCents'] += amount.cents;
    counter[amount.category + 'Count' as 'receivableCount' | 'creditCount']++;
  }
  if (invoice.contract && trackContracts) counter.contracts.add(invoice.contract);
  else if (!invoice.contract) counter.withoutContract++;
  if (lag === null) { counter.withoutBis++; return; }
  if (invoice.originalLag !== null && invoice.originalLag !== lag) counter.mismatch++;
  if (lag < 0) { counter.negative++; return; }
  counter.samples++;
  counter.bins[lag <= 7 ? 0 : lag <= 28 ? 1 : lag <= 60 ? 2 : lag <= 90 ? 3 : 4]++;
  counter.days += lag;
  counter.lag.set(lag, (counter.lag.get(lag) ?? 0) + 1);
  if (lag > 30) counter.over30++;
  if (lag > 60) counter.over60++;
  if (lag > 90) counter.over90++;
}

function exactlyMedian(counter: Counter) {
  if (!counter.samples) return null;
  const left = Math.floor((counter.samples - 1) / 2), right = Math.floor(counter.samples / 2);
  let count = 0, first: number | undefined;
  for (const [days, occurrences] of [...counter.lag].sort(([a], [b]) => a - b)) {
    count += occurrences;
    if (count > left) first ??= days;
    if (count > right) return (first! + days) / 2;
  }
  throw new Error('Die Latenzverteilung ist unvollständig.');
}
function safeCents(cents: bigint) {
  if (cents > BigInt(Number.MAX_SAFE_INTEGER) || cents < -BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(cents);
}

function values(counter: Counter, financial: boolean, contracts = counter.contracts.size) {
  const count = counter.v2 ? counter.volumeCount : counter.receivableCount + counter.creditCount;
  const volume = safeCents(counter.v2 ? counter.volumeCents : counter.receivableCents + counter.creditCents);
  return {
    issued: counter.invoices, contracts, withoutContract: counter.withoutContract,
    validLag: counter.samples, invalidLag: counter.withoutBis + counter.negative, negativeLag: counter.negative,
    lagMismatch: counter.mismatch, median: exactlyMedian(counter), mean: counter.samples ? counter.days / counter.samples : null,
    over30: counter.over30, over60: counter.over60, over90: counter.over90,
    ...Object.fromEntries(counter.bins.map((count, i) => ['lag' + i, count])),
    ...(financial ? {
      receivableCents: (counter.v2 ? counter.receivableValid || !counter.receivableCount : count) ? safeCents(counter.receivableCents) : null,
      creditCents: (counter.v2 ? counter.creditValid || !counter.creditCount : count) ? safeCents(counter.creditCents) : null,
      volumeCents: count ? volume : null,
      averageCents: count && volume !== null ? volume / count : null,
      financeCount: count, receivableValid: counter.receivableValid, creditValid: counter.creditValid, unexpectedSign: counter.unexpectedSign, missingRest: counter.missingRest, receivableCount: counter.receivableCount,
      creditCount: counter.creditCount, excluded: counter.excluded, unclassified: counter.unclassified,
    } : {}),
  };
}

export function periodEnd(period: OutputPeriod, beginning: string) {
  if (period === 'outputWeek') return plusDays(beginning, 6);
  if (period === 'outputMonth') return plusDays(shiftMonth(beginning.slice(0, 7), 1) + '-01', -1);
  return beginning.slice(0, 4) + '-12-31';
}

export function outputPeriods(invoices: Iterable<Invoice>, cutoff: string, financial = false) {
  const groupsByPeriod = new Map(outputPeriodKinds.map(period => [period, new Map<string, Map<string, Counter>>()] as const));
  for (const invoice of invoices) {
    if (!invoice.booked || !invoice.date || invoice.knownAt > cutoff || invoice.date > cutoff) continue;
    const lag = invoice.bis ? days(invoice.date, invoice.bis) : null;
    const periods = [week(invoice.date), invoice.date.slice(0, 7) + '-01', invoice.date.slice(0, 4) + '-01-01'];
    outputPeriodKinds.forEach((period, index) => {
      const byDate = groupsByPeriod.get(period)!;
      const counters = byDate.get(periods[index]) ?? new Map<string, Counter>();
      byDate.set(periods[index], counters);
      const facets = ['', ...invoice.facets.map(([dimension, code]) => facetField(dimension, code, ''))];
      for (const facet of facets) {
        const cell = counters.get(facet) ?? counter();
        counters.set(facet, cell);
        capture(cell, invoice, lag);
      }
    });
  }
  const result = {} as Record<OutputPeriod, Point[]>;
  for (const [period, dates] of groupsByPeriod) {
    result[period] = [...dates].sort(([a], [b]) => a.localeCompare(b)).map(([date, counters]) => {
      const end = periodEnd(period, date);
      return { date, values: { windowEnd: Number((end > cutoff ? cutoff : end).replaceAll('-', '')),
        ...Object.fromEntries([...counters].flatMap(([prefix, stats]) =>
          Object.entries(values(stats, financial)).map(([field, amount]) => [prefix + field, amount]))) } };
    });
  }
  return result;
}

/**
 * Shares the period/finance rules with outputPeriods. Contract memberships are
 * reduced externally by full identity across every invoice leaf.
 */
export async function* reduceOutputPeriodGroups(invoices: AsyncIterable<Invoice>, cutoff: string,
    scratch: ScratchFolder, financial = false, signal?: AbortSignal) {
  const memberships = await createHistorySpill(scratch,undefined,true);
  const groups = await createHistorySpill(scratch,undefined,true);
  try {
    for await (const invoice of invoices) {
      signal?.throwIfAborted();
      if (!invoice.booked || !invoice.date || invoice.knownAt > cutoff || invoice.date > cutoff) continue;
      const encoded = JSON.stringify(invoice, (_, value) =>
        typeof value === 'bigint' ? {exactCents: value.toString()} : value);
      const dates = [week(invoice.date),invoice.date.slice(0,7)+'-01',invoice.date.slice(0,4)+'-01-01'];
      for (const [i,period] of outputPeriodKinds.entries()) {
        for (const prefix of ['',...invoice.facets.map(([dimension,code])=>facetField(dimension,code,''))]) {
          const key = JSON.stringify([period,dates[i],prefix]);
          await groups.add(key,[key,encoded]);
          if(invoice.contract) {
            const membership=JSON.stringify([invoice.contract,key]);
            await memberships.add(membership,[membership,key]);
          }
        }
      }
    }
    for await (const leaf of memberships.leaves()) {
      const unique=new Set<string>();
      for await (const line of leaf) {
        signal?.throwIfAborted();
        const [, [membership,key]]=JSON.parse(line) as [string,[string,string]];
        if (!unique.has(membership)) {
          unique.add(membership);
          await groups.add(key,[key,null]);
        }
      }
    }
    for await(const leaf of groups.leaves()){
      const counters=new Map<string,{period:OutputPeriod;date:string;prefix:string;counter:Counter;contracts:number}>();
      for await(const line of leaf){
        signal?.throwIfAborted();
        const [, [key,encoded]]=JSON.parse(line) as [string,[string,string|null]];
        let group=counters.get(key);
        if(!group){
          const [period,date,prefix]=JSON.parse(key) as [OutputPeriod,string,string];
          group={period,date,prefix,counter:counter(),contracts:0};
          counters.set(key,group);
        }
        if(encoded===null)group.contracts++;
        else {
          const invoice=JSON.parse(encoded,(_,value)=>value&&typeof value==='object'&&Object.keys(value).length===1&&typeof value.exactCents==='string'?BigInt(value.exactCents):value) as Invoice;
          capture(group.counter,invoice,invoice.bis?days(invoice.date!,invoice.bis):null,false);
        }
      }
      for (const {period,date,prefix,counter,contracts} of counters.values()) {
        yield {period,date,prefix,values:values(counter,financial,contracts)};
      }
    }
  } finally {
    await Promise.all([memberships.close(), groups.close()]);
  }
}

// Compatibility adapter for releases with inline KPI series.
export async function streamedOutputPeriods(invoices: AsyncIterable<Invoice>, cutoff: string,
    scratch: ScratchFolder, financial = false, signal?: AbortSignal) {
  const datesByPeriod = new Map(outputPeriodKinds.map(period=>[period,new Map<string,Point>()] as const));
  for await (const group of reduceOutputPeriodGroups(invoices,cutoff,scratch,financial,signal)) {
    const dates=datesByPeriod.get(group.period)!;
    let point=dates.get(group.date);
    if(!point){
      const end=periodEnd(group.period,group.date);
      point={date:group.date,values:{windowEnd:Number((end>cutoff?cutoff:end).replaceAll('-',''))}};
      dates.set(group.date,point);
    }
    for(const [field,value] of Object.entries(group.values))point.values[group.prefix+field]=value;
  }
  return Object.fromEntries(outputPeriodKinds.map(period=>[period,[...datesByPeriod.get(period)!.values()].sort((a,b)=>a.date.localeCompare(b.date))])) as Record<OutputPeriod,Point[]>;
}

export function departureEvidence(invoices: Iterable<Pick<Invoice,'order'|'contract'|'date'|'created'|'knownAt'|'booked'>>, departed: Map<string, { contract: string | null }>, earlier: string, later: string) {
  const matches = new Set<string>();
  for (const invoice of invoices) {
    if (!invoice.order || !invoice.contract || departed.get(invoice.order)?.contract !== invoice.contract ||
        !invoice.booked || !invoice.date || invoice.date > later || invoice.knownAt <= earlier || invoice.knownAt > later ||
        !invoice.created || invoice.created > later) continue;
    matches.add(invoice.order);
  }
  return matches;
}

export type BookingObservation = Pick<Invoice,'id'|'order'|'contract'|'date'|'created'|'knownAt'|'booked'>;
export function bookedTransitions(invoices: Iterable<BookingObservation>, gone: ReturnType<typeof import('./relations').removedBookings>,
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

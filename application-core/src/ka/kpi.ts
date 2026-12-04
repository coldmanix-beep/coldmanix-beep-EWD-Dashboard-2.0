import { fail, hasKeys, isRecord } from '../contracts';
import { type Dataset, type Kpi, referenceKpis, businessKpis } from './kpi-catalog';
import { distinctOrders, snapshotSeries, type Filter, type Measures, type Snapshot } from './snapshots';
import { week } from './analysis';
import { businessSession, type ModelOptions } from './business';
import { isoDate, type Partition } from './schema';

export type Point = { date: string; values: Measures };
export const datasets: readonly Dataset[] = ['backlog', 'booking', 'output', 'invoiceStats', 'forecast', 'scenario', 'joins'];
export type Report = { version: 1; series: Partial<Record<Dataset, Point[]>> };
export const kpis: Readonly<Record<string, Kpi>> = { ...referenceKpis, ...businessKpis };

const extras: Record<Dataset, readonly string[]> = {
  backlog: ['interval', 'bookedEvidence', 'retained', 'shifts', 'newOnly', 'error0before', 'error1before'], booking: ['interval', 'missingOrder'], output: [], invoiceStats: ['invoiceStock', 'confirmedOutput'], forecast: [], scenario: [],
  joins: ['orders', 'bookingOrders', 'intersection', 'union', 'withoutOrder'],
};
const dataKeys = Object.fromEntries(datasets.map(dataset => [dataset, new Set([...extras[dataset],
  ...Object.values(kpis).filter(definition => definition.source === dataset).flatMap(definition => definition.fields.map(([field]) => field))])]));
export function publicSeries(dataset: Dataset, series: Point[]): Point[] {
  return series.map(({ date, values }) => ({ date, values: Object.fromEntries(
    Object.entries(values).filter(([field]) => dataKeys[dataset].has(field))) }));
}

export function checkedReport(value: unknown): Report {
  if (!isRecord(value) || !hasKeys(value, ['version', 'series']) || value.version !== 1 || !isRecord(value.series)) {
    return fail('Das veröffentlichte KPI-Format ist ungültig.');
  }
  for (const [dataset, points] of Object.entries(value.series)) {
    if (!Object.hasOwn(dataKeys, dataset) || !Array.isArray(points) || points.length > 10000) {
      return fail('Die Freigabe enthält eine unbekannte oder zu große KPI-Zeitreihe.');
    }
    let previous = '';
    for (const point of points) {
      if (!isRecord(point) || !hasKeys(point, ['date', 'values']) || typeof point.date !== 'string' ||
          !isoDate(point.date) || point.date <= previous || !isRecord(point.values) ||
          Object.entries(point.values).some(([field, amount]) => !dataKeys[dataset].has(field) ||
            !(amount === null || typeof amount === 'number' && Number.isFinite(amount) && Math.abs(amount) <= Number.MAX_SAFE_INTEGER))) {
        return fail('Eine veröffentlichte Kennzahl hat ein ungültiges Aggregatformat.');
      }
      previous = point.date;
    }
  }
  return value as Report;
}

export function pointsFor(report: Report, definition: Kpi, start = '', end = '') {
  const available = report.series[definition.source] ?? [];
  if (definition.window) {
    const cutoff = report.series.invoiceStats?.at(-1)?.date;
    if (!cutoff) return [];
    const pivot = end && end < cutoff ? end : cutoff;
    const floor = definition.window === 'week' ? week(pivot) : pivot.slice(0, 7) + '-01';
    if (!start || floor > start) start = floor;
    end = pivot;
  }
  const visible = available.filter(point => (!end || point.date <= end) &&
    (!start || definition.reducer === 'latest' && definition.period === 'stock' || point.date >= start));
  if (definition.reducer === 'latest') return visible.slice(-1);
  if (!definition.bucket && definition.reducer === 'series') return visible;
  if (!visible.length && definition.source === 'output' && available.length && definition.window && (!start || !end || start <= end)) {
    const fallback = end || report.series.invoiceStats?.at(-1)?.date;
    return fallback ? [{ date: fallback, values: { [definition.measure]: 0 } }] : [];
  }
  const buckets = new Map<string, Point>();
  for (const point of visible) {
    const label = definition.bucket === 'week' ? week(point.date) : definition.bucket === 'month' ? point.date.slice(0, 7) + '-01' :
      definition.bucket === 'year' ? point.date.slice(0, 4) + '-01-01' : visible.at(-1)!.date;
    const group = buckets.get(label) ?? { date: label, values: {} };
    for (const [field] of definition.fields) {
      const current = point.values[field];
      group.values[field] = current == null ? group.values[field] ?? null : (group.values[field] ?? 0) + current;
    }
    buckets.set(label, group);
  }
  return [...buckets.values()];
}

export function kpiSession(filter: Filter = {}, model: ModelOptions = {}) {
  const backlog = snapshotSeries('KA_003', filter);
  const booking = snapshotSeries('KA_006');
  const business = businessSession(model);
  const joins: Point[] = [];
  let orders: Snapshot | undefined;
  let bookings: Snapshot | undefined;
  return {
    add(partitions: Partition[], originalPlans: Partition[] = []) {
      if (model.asOf) partitions = partitions.filter(part => part.execution <= model.asOf!);
      if (!partitions.length) return;
      business.add(partitions, originalPlans);
      let changed = false;
      for (const part of partitions) {
        if (part.kind === 'KA_003') { backlog.add(part); orders = { ...part, kind: part.kind }; changed = true; }
        if (part.kind === 'KA_006') { booking.add(part); bookings = { ...part, kind: part.kind }; changed = true; }
      }
      if (!Object.keys(filter).length && changed && orders && bookings && orders.execution === bookings.execution) {
        joins.push({ date: orders.execution, values: distinctOrders(orders, bookings) });
      }
    },
    finish() {
      const current = backlog.finish();
      const monitored = booking.finish();
      const { output, invoiceStats, forecast, scenario, quality } = business.finish(current.series);
      const evidence = new Map(quality.map(point => [point.date, point.values]));
      for (const point of current.series) {
        const observed = evidence.get(point.date);
        if (!Object.keys(filter).length && observed) Object.assign(point.values, observed);
      }
      const full = { backlog: current.series, booking: monitored.series, joins, output, invoiceStats, forecast, scenario };
      const report = checkedReport({ version: 1, series: Object.fromEntries(datasets.map(dataset =>
        [dataset, publicSeries(dataset, full[dataset])])) });
      return { report, groups: current.rawGroups, dimensions: current.dimensions };
    },
  };
}

export type Calculation = ReturnType<ReturnType<typeof kpiSession>['finish']>;

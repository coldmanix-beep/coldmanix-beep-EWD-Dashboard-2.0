import { fail, hasKeys, isRecord } from '../contracts';
import { type Dataset, type Kpi, referenceKpis } from './kpi-catalog';
import { distinctOrders, snapshotSeries, type Filter, type Measures, type Snapshot } from './snapshots';
import { isoDate, type Partition } from './schema';

export type Point = { date: string; values: Measures };
export const datasets: readonly Dataset[] = ['backlog', 'booking', 'output', 'forecast', 'joins'];
export type Report = { version: 1; series: Partial<Record<Dataset, Point[]>> };
export const kpis: Readonly<Record<string, Kpi>> = referenceKpis;

const extras: Record<Dataset, readonly string[]> = {
  backlog: ['interval', 'retained', 'shifts', 'newOnly', 'error0before', 'error1before'], booking: [], output: [], forecast: [],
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
  const visible = available.filter(point => (!end || point.date <= end) &&
    (!start || definition.reducer === 'latest' && definition.period === 'stock' || point.date >= start));
  if (definition.reducer === 'latest') return visible.slice(-1);
  if (definition.reducer === 'series' || !visible.length) return visible;
  const values: Measures = {};
  for (const [field] of definition.fields) {
    const valid = visible.flatMap(point => point.values[field] == null ? [] : [point.values[field]!]);
    values[field] = valid.length ? valid.reduce((total, current) => total + current, 0) : null;
  }
  return [{ date: visible.at(-1)!.date, values }];
}

export function kpiSession(filter: Filter = {}) {
  const backlog = snapshotSeries('KA_003', filter);
  const booking = snapshotSeries('KA_006');
  const joins: Point[] = [];
  let orders: Snapshot | undefined;
  let bookings: Snapshot | undefined;
  return {
    add(partitions: Partition[]) {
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
      const report = checkedReport({ version: 1, series: { backlog: publicSeries('backlog', current.series),
        booking: publicSeries('booking', monitored.series), joins } });
      return { report, groups: current.rawGroups, dimensions: current.dimensions };
    },
  };
}

export type Calculation = ReturnType<ReturnType<typeof kpiSession>['finish']>;

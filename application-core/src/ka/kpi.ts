import { checkedPeriodIndex,type PeriodIndex, checkedCubeIndex,type CubeSourceIndex } from './cube-blocks';
import { lwSession, checkedLwCube, type LwCube } from '../lw/model';
import { cubeSession, checkedCube, profile, queryCube, histogram, type Cube } from './cube';
import { facetField, targets, mappingFields, type Dimension } from './mappings';
import { fail, hasKeys, isRecord } from '../contracts';
import { type Dataset, type Kpi, referenceKpis, businessKpis } from './kpi-catalog';
import { orderRelation } from './relations';
import { distinctOrders, snapshotSeries, type Filter, type Measures, type Snapshot } from './snapshots';
import { week } from './analysis';
import { businessSession, type ModelOptions } from './business';
import { outputPeriodKinds, outputPeriodMetrics, type OutputPeriod, periodEnd } from './output';
import { isoDate, type Partition } from './schema';

export type Point = { date: string; values: Measures };
export const datasets: readonly Dataset[] = ['backlog', 'booking', 'output', 'created', 'invoiceStats', 'forecast', 'scenario', 'joins', 'orderLinks', 'bookingLinks', 'terms', 'forecastStats', 'outlook', 'backlogWeekly', 'bookingWeekly', 'bookingLinksWeekly', ...outputPeriodKinds];
export type Report = { version: 1 | 2; series: Partial<Record<Dataset, Point[]>>; profile?: typeof profile; cube?: Cube;cubeBlocks?:Partial<Record<import('./schema').KaKind,CubeSourceIndex>>; lw?:LwCube;periodBlocks?:PeriodIndex };
export const kpis: Readonly<Record<string, Kpi>> = { ...referenceKpis, ...businessKpis };

export type Facet = { dimension: Dimension; code: string };
const facetMetrics: Partial<Record<Dataset, readonly string[]>> = { output: ['issued'], backlog: ['stock', 'contracts', 'lock1', 'overdueCases', 'overdueMean'],
  booking: ['stock', 'contracts', 'statusError', 'status3', 'status5'],
  outputWeek: outputPeriodMetrics, outputMonth: outputPeriodMetrics, outputYear: outputPeriodMetrics,
  terms: ['scheduled', 'annualRule', 'monthlyRule', 'singleRule', 'standardRule', 'fixedRule', 'specialRule'] };
export function supportsFacet(definition: Kpi) {
  return definition.fields.every(([field]) => facetMetrics[definition.source]?.includes(field));
}
export function facetAvailable(report: Report, definition: Kpi, facet: Facet) {
  const prefix = 'm_' + facet.dimension + '_' + facet.code + '_';
  return supportsFacet(definition) && Boolean(report.series[definition.source]?.some(point =>
    Object.keys(point.values).some(field => field.startsWith(prefix))));
}

const extras: Record<Exclude<Dataset, 'backlogWeekly' | 'bookingWeekly' | 'bookingLinksWeekly'>, readonly string[]> = {
  backlog: ['interval', 'bookedEvidence', 'retained', 'shifts', 'newOnly', 'error0before', 'error1before', 'planUnknown', 'planMissing', 'planInvalid'], booking: ['interval', 'missingOrder', 'retained', 'shifts'], output: [], created: [], invoiceStats: ['invoiceStock', 'confirmedOutput'], forecast: [], scenario: [],
  orderLinks: [], bookingLinks: [], terms: ['unknown_sector', 'unknown_version', 'unknown_meter'], forecastStats: [], outlook: [],
  outputWeek: ['windowEnd', ...outputPeriodMetrics], outputMonth: ['windowEnd', ...outputPeriodMetrics], outputYear: ['windowEnd', ...outputPeriodMetrics],
  joins: ['orders', 'bookingOrders', 'intersection', 'union', 'withoutOrder'],
};
const weeklySource = { backlogWeekly: 'backlog', bookingWeekly: 'booking', bookingLinksWeekly: 'bookingLinks' } as const;
const dataKeys = Object.fromEntries(datasets.map(dataset => {
  const definition = weeklySource[dataset as keyof typeof weeklySource] ?? dataset as keyof typeof extras;
  return [dataset, new Set([...extras[definition], ...mappingFields(facetMetrics[definition] ?? []),
    ...Object.values(kpis).filter(item => item.source === definition).flatMap(item => item.fields.map(([field]) => field))])];
}));
const isPlanMeasure = (dataset: string, field: string) => ['backlog', 'backlogWeekly'].includes(dataset) && /^plan_20\d{2}(0[1-9]|1[0-2])$/.test(field);
const isPublicField = (dataset: string, field: string) => dataKeys[dataset].has(field) || isPlanMeasure(dataset, field);
export function publicSeries(dataset: Dataset, series: Point[]): Point[] {
  return series.map(({ date, values }) => ({ date, values: Object.fromEntries(
    Object.entries(values).filter(([field]) => isPublicField(dataset, field))) }));
}

export function checkedReport(value: unknown): Report {
  if (!isRecord(value) || !hasKeys(value, value.version === 2 ? ['version', 'series', 'profile', 'cube',...(Object.hasOwn(value,'cubeBlocks')?['cubeBlocks']:[]), ...(Object.hasOwn(value,'periodBlocks')?['periodBlocks']:[]), ...(Object.hasOwn(value,'lw')?['lw']:[])] : ['version', 'series', ...(Object.hasOwn(value,'periodBlocks')?['periodBlocks']:[]), ...(Object.hasOwn(value,'lw')?['lw']:[])]) || (value.version !== 1 && value.version !== 2) || !isRecord(value.series)) {
    return fail('Das veröffentlichte KPI-Format ist ungültig.');
  }
  if(Object.hasOwn(value,'periodBlocks')) checkedPeriodIndex(value.periodBlocks);
  if(Object.hasOwn(value,'lw'))checkedLwCube(value.lw);
  if(value.cubeBlocks){if(!isRecord(value.cubeBlocks)||!Object.keys(value.cubeBlocks).length||Object.keys(value.cubeBlocks).length>4)fail('Ungültige KA-Quellgliederung.');for(const[k,index]of Object.entries(value.cubeBlocks)){const checked=checkedCubeIndex(index);if(k!==checked.kind||(value.cube as Cube)?.sources[k as import('./schema').KaKind])fail('Doppelte oder abweichende KA-Quelle.');}}
  if (value.version === 2) { if (value.profile !== profile) fail('Unbekanntes Fachprofil.'); checkedCube(value.cube); }
  for (const [dataset, points] of Object.entries(value.series)) {
    if (!Object.hasOwn(dataKeys, dataset) || !Array.isArray(points) || points.length > 10000) {
      return fail('Die Freigabe enthält eine unbekannte oder zu große KPI-Zeitreihe.');
    }
    let previous = '';
    for (const point of points) {
      if (!isRecord(point) || !hasKeys(point, ['date', 'values']) || typeof point.date !== 'string' ||
          !isoDate(point.date) || point.date <= previous || !isRecord(point.values) ||
          Object.entries(point.values).some(([field, amount]) => !isPublicField(dataset, field) || isPlanMeasure(dataset, field) && (!Number.isSafeInteger(amount) || Number(amount) < 0) ||
            !(amount === null || typeof amount === 'number' && Number.isFinite(amount) && Math.abs(amount) <= Number.MAX_SAFE_INTEGER))) {
        return fail('Eine veröffentlichte Kennzahl hat ein ungültiges Aggregatformat.');
      }
      previous = point.date;
    }
  }
  return value as Report;
}

export function pointsFor(report: Report, definition: Kpi, start = '', end = '',
  bucket?: Kpi['bucket'], facet?: Facet, strictStart = false) {
  if (facet && !facetAvailable(report, definition, facet)) return [];
  if (report.version === 2 && report.cube?.sources.KA_001 && outputPeriodKinds.includes(definition.source as OutputPeriod)) {
    const source = report.cube.sources.KA_001;
    const filters = facet ? { [facet.dimension]: [targets[facet.dimension]?.[facet.code] ?? 'Nicht zugeordnet'] } : {};
    const dates = [...new Set(source.cells.map(cell => cell.date))].filter(day => (!start || day >= start) && (!end || day <= end)).sort();
    const period = definition.source === 'outputWeek' ? 'week' : definition.source === 'outputMonth' ? 'month' : 'year';
    const buckets = definition.reducer === 'latest' || definition.reducer === 'sum' ? [start || dates[0]] :
      [...new Set(dates.map(day => period === 'week' ? week(day) : period === 'month' ? day.slice(0, 7) + '-01' : day.slice(0, 4) + '-01-01'))];
    return buckets.filter((day): day is string => Boolean(day)).map(day => {
      const limit = definition.reducer === 'latest' || definition.reducer === 'sum' ? end : periodEnd(definition.source as OutputPeriod, day);
      const query = { from: start && start > day ? start : day, to: end && (!limit || end < limit) ? end : limit, filters };
      const values = queryCube(source, query), hist = histogram(source, query, 'lag');
      const translated = { ...values, issued: values.count, mean: values.mean, median: values.median, p90: values.p90,
        volumeCents: values.volume, averageCents: values.average, receivableCents: values.receivable, creditCents: values.credit,
        financeCount: (values as Record<string, unknown>).volumeCount, excluded: (values as Record<string, unknown>).missingTotal,
        ...Object.fromEntries([[0, 7], [8, 30], [31, 60], [61, 90], [91, Infinity]].map(([lo, hi], i) => ['lag' + i, hist.reduce((n, [d, count]) => n + (d >= lo && d <= hi ? count : 0), 0)])) };
      return { date: day, values: Object.fromEntries(definition.fields.map(([field]) => [field, (translated as Record<string, number | boolean | null>)[field] as number | null ?? null])) };
    });
  }

  let source = definition.source;
  if (source === 'outputYear' && start && end) {
    const endNumber = Number(end.replaceAll('-', ''));
    const matches = (name: OutputPeriod) => report.series[name]?.some(
      point => point.date === start && endNumber === point.values.windowEnd);
    if (matches('outputMonth')) source = 'outputMonth';
    else if (matches('outputWeek')) source = 'outputWeek';
  }
  const original = report.series[source] ?? [];
  if (source === 'forecastStats' && !facet) return original.slice(-1);
  const exactPeriod = outputPeriodKinds.includes(definition.source as OutputPeriod);
  const nonAdditive = exactPeriod && original.filter(point =>
    (!start || point.date >= start) && (!end || Number(end.replaceAll('-', '')) >= (point.values.windowEnd ?? Infinity)));
  if (nonAdditive && nonAdditive.length > 1 && definition.fields.some(([field]) => ['contracts', 'median', 'mean', 'averageCents'].includes(field))) return [];
  const population = nonAdditive || original;
  const available = facet ? population.map(point => ({
    date: point.date, values: Object.fromEntries(definition.fields.map(([field]) => [
      field, point.values[field] == null ? null : point.values[facetField(facet.dimension, facet.code, field)] ?? ((exactPeriod && (field === 'mean' || field === 'median' || field.endsWith('Cents'))) || field === 'overdueMean' ? null : 0),
    ])),
  })) : population;
  if (definition.window) {
    const cutoff = report.series.invoiceStats?.at(-1)?.date;
    if (!cutoff) return [];
    const pivot = end && end < cutoff ? end : cutoff;
    const floor = definition.window === 'week' ? week(pivot) : pivot.slice(0, 7) + '-01';
    if (!start || floor > start) start = floor;
    end = pivot;
  }
  const visible = available.filter(point => (!end || point.date <= end) &&
    (!start || !strictStart && definition.reducer === 'latest' && definition.period === 'stock' || point.date >= start));
  if (definition.reducer === 'latest') return visible.slice(-1);
  const cadence = bucket ?? definition.bucket;
  if (!cadence && definition.reducer === 'series') return visible;
  if (!visible.length && definition.source === 'output' && available.length && definition.window && (!start || !end || start <= end)) {
    const fallback = end || report.series.invoiceStats?.at(-1)?.date;
    return fallback ? [{ date: fallback, values: { [definition.measure]: 0 } }] : [];
  }
  const buckets = new Map<string, Point>();
  for (const point of visible) {
    const label = cadence === 'week' ? week(point.date) : cadence === 'month' ? point.date.slice(0, 7) + '-01' :
      cadence === 'quarter' ? point.date.slice(0, 4) + '-' + String(1 + 3 * Math.floor((Number(point.date.slice(5, 7)) - 1) / 3)).padStart(2, '0') + '-01' :
      cadence === 'year' ? point.date.slice(0, 4) + '-01-01' : visible.at(-1)!.date;
    const group = buckets.get(label) ?? { date: label, values: {} };
    for (const [field] of definition.fields) {
      const current = point.values[field];
      group.values[field] = current == null ? group.values[field] ?? null : (group.values[field] ?? 0) + current;
    }
    buckets.set(label, group);
  }
  return [...buckets.values()];
}

export function kpiSession(filter: Filter = {}, model: ModelOptions = {}, phase?: (name:string,stage:'start'|'end',ms?:number)=>void) {
  const timed=<T>(name:string,fn:()=>T):T=>{phase?.(name,'start');const start=performance.now();try{return fn();}finally{phase?.(name,'end',performance.now()-start);}};
  const cube = cubeSession(model.mappings);
  const lw=lwSession(model.lwMappings,model.lwMappingRevision,model.lwOrdered,model.lwObservations);
  const backlog = snapshotSeries('KA_003', filter, model.mappings);
  const booking = snapshotSeries('KA_006', {}, model.mappings);
  const backlogWeekly = snapshotSeries('KA_003', filter, model.mappings, true);
  const bookingWeekly = snapshotSeries('KA_006', {}, model.mappings, true);
  const business = businessSession(model,phase);
  const joins: Point[] = [], orderLinks: Point[] = [];
  let orders: Snapshot | undefined;
  let bookings: Snapshot | undefined;
  return {
    add(partitions: Partition[], originalPlans: Partition[] = []) {
      if (model.asOf) partitions = partitions.filter(part => part.execution <= model.asOf!);
      if (!partitions.length) return;
      lw.add(partitions);
      partitions=partitions.filter(part=>part.kind.startsWith('KA_'));
      if(!partitions.length)return;
      business.add(partitions, originalPlans);
      cube.add(partitions);
      let changed = false;
      for (const part of partitions) {
        if (part.kind === 'KA_003') { backlog.add(part); backlogWeekly.add(part); orders = { ...part, kind: part.kind }; changed = true; }
        if (part.kind === 'KA_006') { booking.add(part); bookingWeekly.add(part); bookings = { ...part, kind: part.kind }; changed = true; }
      }
      if (!Object.keys(filter).length && changed && orders && bookings && orders.execution === bookings.execution) {
        joins.push({ date: orders.execution, values: distinctOrders(orders, bookings) });
        orderLinks.push({ date: orders.execution, values: orderRelation(orders, bookings) });
      }
    },
    finish() {
      const current = timed('KPI: Auftragsbestand',()=>backlog.finish());
      const monitored = timed('KPI: Buchungsmonitor',()=>booking.finish());
      const weekOrders = backlogWeekly.finish().series, weekBookings = bookingWeekly.finish().series;
      const { output, created, invoiceStats, forecast, scenario, quality, weeklyQuality, transitions, weeklyTransitions,
        outputWeek, outputMonth, outputYear, training, terms, forecastStats, outlook } = business.finish(weekOrders);
      const addEvidence = (series: typeof weekOrders, data: Point[]) => {
        if (Object.keys(filter).length) return;
        const evidence = new Map(data.map(point => [point.date, point.values]));
        for (const point of series) Object.assign(point.values, evidence.get(point.date));
      };
      addEvidence(current.series, quality);
      addEvidence(weekOrders, weeklyQuality);
      const full = { outlook, terms, forecastStats, outputWeek, outputMonth, outputYear, backlog: current.series,
        booking: monitored.series, backlogWeekly: weekOrders, bookingWeekly: weekBookings,
        joins, output, created, invoiceStats, forecast, scenario, orderLinks,
        bookingLinks: transitions, bookingLinksWeekly: weeklyTransitions.filter(point => weekBookings.some(snapshot => snapshot.date === point.date)) };
      const lwCube=timed('LW: Historie und Aggregate',()=>lw.finish());
      const report = checkedReport({ ...(Object.keys(lwCube.sources).length?{lw:lwCube}:{}), ...(model.finance && (model.finance.version === 1 || model.finance.status !== 'approved') ? { version: 1 } : { version: 2, profile, cube: timed('Öffentlichen Cube erstellen',()=>cube.finish()) }), series: Object.fromEntries(datasets.map(dataset =>
        [dataset, publicSeries(dataset, full[dataset])])) });
      return { report, training, groups: current.rawGroups, dimensions: current.dimensions };
    },
  };
}

export type Calculation = ReturnType<ReturnType<typeof kpiSession>['finish']>;

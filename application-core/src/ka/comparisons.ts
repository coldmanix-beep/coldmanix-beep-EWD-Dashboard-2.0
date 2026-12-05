import { queryCube, movementCube, dimensionValues, type Query, type SourceCube } from './cube';
import { week } from './analysis';
import { plusDays, shiftMonth } from './planning';
export type ComparisonMode = 'previous' | 'week' | 'month' | 'custom';
export const percentChange = (before: number, after: number) => before === 0 ? null : 100 * (after - before) / before;
export function comparisonDay(observed: string[], current: string, mode: ComparisonMode, custom = '') {
  if (mode === 'custom') return observed.includes(custom) && custom < current ? custom : null;
  if (mode === 'previous') return observed.filter(d => d < current).at(-1) ?? null;
  const period = mode === 'week' ? plusDays(week(current), -7) : shiftMonth(current.slice(0, 7), -1);
  return observed.filter(d => d < current && (mode === 'week' ? week(d) === period : d.startsWith(period))).at(-1) ?? null;
}
export function snapshotComparison(source: SourceCube, query: Query, current: string, mode: ComparisonMode, custom = '') {
  const before = comparisonDay(source.observed, current, mode, custom);
  const movement = before ? movementCube(source, query, before, current) : null;
  return { before, current, movement, percent: movement ? percentChange(movement.before, movement.after) : null };
}
export function outputComparison(source: SourceCube, query: Query, grain: 'week' | 'month', anchor: string, previousAnchor?: string) {
  const from = grain === 'week' ? week(anchor) : anchor.slice(0, 7) + '-01';
  const periodEnd = grain === 'week' ? plusDays(from, 6) : plusDays(shiftMonth(from.slice(0, 7), 1) + '-01', -1);
  const to = anchor < periodEnd ? anchor : periodEnd;
  const beforeFrom = previousAnchor ? grain === 'week' ? week(previousAnchor) : previousAnchor.slice(0,7)+'-01' : grain === 'week' ? plusDays(from, -7) : shiftMonth(from.slice(0, 7), -1) + '-01';
  const beforeEnd = grain === 'week' ? plusDays(beforeFrom, 6) : plusDays(shiftMonth(beforeFrom.slice(0,7),1)+'-01', -1);
  const length = Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
  const beforeTo = [plusDays(beforeFrom, length), beforeEnd].sort()[0];
  const currentKnowledge = source.observed.filter(d => d <= anchor).at(-1);
  const beforeKnowledge = source.observed.filter(d => d <= beforeTo && (!previousAnchor || d <= previousAnchor)).at(-1);
  const current = source.history && currentKnowledge ? queryCube(source.history, { ...query, origin: currentKnowledge, from, to }) : null;
  const previous = source.history && beforeKnowledge ? queryCube(source.history, { ...query, origin: beforeKnowledge, from: beforeFrom, to: beforeTo }) : null;
  const changes = source.changes ? queryCube(source.changes, { filters: query.filters, from, to }) : null;
  return { from, to, beforeFrom, beforeTo, currentKnowledge, beforeKnowledge, current, previous, changes,
    partial: to < periodEnd, percent: current && previous ? percentChange(previous.count, current.count) : null };
}
export function planComparison(source: SourceCube, query: Query, current: string, mode: ComparisonMode, custom = '') {
  const before = comparisonDay(source.observed, current, mode, custom);
  if (!before) return null;
  const left = source.horizons[before], right = source.horizons[current];
  if (!left || !right) return null;
  const from = [left[0], right[0], query.from || left[0]].sort().at(-1)!;
  const to = [left[1], right[1], query.to || left[1]].sort()[0];
  if (from > to) return null;
  const previous = queryCube(source, { ...query, origin: before, from, to }), now = queryCube(source, { ...query, origin: current, from, to });
  const cells = (origin: string, metric: string) => {
    const result = new Map<string, number>();
    for (const cell of source.cells) if (cell.origin === origin && cell.date >= from && cell.date <= to && Object.entries(query.filters ?? {}).every(([dim, values]) => !values.length || dimensionValues(cell, dim).some(value => values.includes(value)))) {
      const key = JSON.stringify([cell.date, Object.entries(cell.dims).sort(([a],[b]) => a.localeCompare(b))]);
      result.set(key, (result.get(key) ?? 0) + (cell.sums[metric] ?? 0));
    }
    return result;
  };
  const changes = ['count','annual','monthly','single',...(source.planning===1?['termination']:[])].map(metric => {
    const a = cells(before, metric), b = cells(current, metric), keys = new Set([...a.keys(), ...b.keys()]);
    let increase = 0, decrease = 0;
    for (const key of keys) { const delta = (b.get(key) ?? 0) - (a.get(key) ?? 0); increase += Math.max(0, delta); decrease += Math.max(0, -delta); }
    return { metric, increase, decrease, net: increase - decrease };
  });
  return { before, current, from, to, previous, now, changes, percent: percentChange(previous.count, now.count) };
}

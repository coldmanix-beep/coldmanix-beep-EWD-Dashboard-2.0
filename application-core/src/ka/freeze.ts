import { fail, hasKeys, isId, isRecord, json, newId, type FileWriter } from '../contracts';
import { week } from './analysis';
import { seal, unseal } from './ledger';
import { isoDate } from './schema';
import type { Report } from './kpi';

type StockForecast = { day: string; stock: number; arrivals: number; departures: number };
type OutputForecast = { day: string; expected: number; sample: number; plan: number | null };
export type FrozenForecast = { id: string; at: string; asOf: string; model: 1; baseStock: number | null;
  scenario: StockForecast[]; output: OutputForecast[]; empirical?: StockForecast };
const pattern = /^ka-freeze-[0-9]{13}-[a-f0-9]{32}\.json$/;

const cleanNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value) &&
  value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const cleanDate = (value: unknown): value is string => typeof value === 'string' && isoDate(value);

export function checkedFrozen(value: unknown): FrozenForecast[] {
  if (!Array.isArray(value) || value.length > 64) return fail('Die Liste eingefrorener Prognosen ist ungültig oder zu groß.');
  const ids = new Set<string>();
  for (const item of value) {
    if (!isRecord(item) || !hasKeys(item, ['id', 'at', 'asOf', 'model', 'baseStock', 'scenario', 'output', ...(Object.hasOwn(item, 'empirical') ? ['empirical'] : [])]) ||
        !isId(item.id) || ids.has(item.id) || !cleanDate(item.asOf) || item.model !== 1 ||
        typeof item.at !== 'string' || !/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(item.at) ||
        !(item.baseStock === null || cleanNumber(item.baseStock) && Number.isSafeInteger(item.baseStock)) ||
        !Array.isArray(item.scenario) || !Array.isArray(item.output) ||
        item.scenario.length > 64 || item.output.length > 48 || (!item.scenario.length && !item.output.length && !Object.hasOwn(item, 'empirical'))) {
      return fail('Eine eingefrorene Prognose hat ein ungültiges Aggregatformat.');
    }
    ids.add(item.id);
    if (item.scenario.length && item.baseStock === null) return fail('Das eingefrorene Szenario benötigt einen beobachteten Ausgangsbestand.');
    let earlier = week(item.asOf), previousStock = item.baseStock as number | null;
    for (const step of item.scenario) {
      if (!isRecord(step) || !hasKeys(step, ['day', 'stock', 'arrivals', 'departures']) ||
          !cleanDate(step.day) || week(step.day) !== step.day || step.day <= earlier ||
          ![step.stock, step.arrivals, step.departures].every(val => cleanNumber(val) && Number.isSafeInteger(val)) ||
          previousStock !== null && Number(step.stock) !== previousStock + Number(step.arrivals) - Number(step.departures)) {
        return fail('Ein eingefrorenes Bestandsszenario enthält eine widersprüchliche Bilanz.');
      }
      earlier = step.day;
      previousStock = Number(step.stock);
    }
    if (Object.hasOwn(item, 'empirical')) {
      const row = item.empirical;
      if (!isRecord(row) || !hasKeys(row, ['day', 'stock', 'arrivals', 'departures']) ||
          !cleanDate(row.day) || week(row.day) !== row.day || row.day <= week(item.asOf) ||
          ![row.stock, row.arrivals, row.departures].every(cleanNumber) || item.baseStock === null ||
          Number(row.departures) > Number(item.baseStock) ||
          Math.abs(Number(row.stock) - (Number(item.baseStock) + Number(row.arrivals) - Number(row.departures))) > 1e-8) {
        return fail('Der gespeicherte Ein-Wochen-Ausblick enthält eine widersprüchliche Bilanz.');
      }
    }
    earlier = '';
    for (const period of item.output) {
      if (!isRecord(period) || !hasKeys(period, ['day', 'expected', 'sample', 'plan']) ||
          !cleanDate(period.day) || !period.day.endsWith('-01') || period.day <= earlier ||
          period.day.slice(0, 7) < item.asOf.slice(0, 7) || !cleanNumber(period.expected) ||
          !cleanNumber(period.sample) || !Number.isSafeInteger(period.sample) || period.sample === 0 ||
          !(period.plan === null || cleanNumber(period.plan) && Number.isSafeInteger(period.plan))) {
        return fail('Eine eingefrorene Rechnungsausgangsprognose enthält ungültige Werte.');
      }
      earlier = period.day;
    }
  }
  return value as FrozenForecast[];
}

export function freezeProjection(report: Report, asOf: string, id = newId(), now = new Date().toISOString()) {
  const scenario = (report.series.scenario ?? []).flatMap(({ date, values }) =>
    values.stock == null || values.incoming == null || values.outgoing == null ? [] :
      [{ day: week(date), stock: values.stock, arrivals: values.incoming, departures: values.outgoing }]);
  const output = (report.series.forecast ?? []).flatMap(({ date, values }) =>
    values.expected == null || values.expectedSample == null || date.slice(0, 7) < asOf.slice(0, 7) ? [] :
      [{ day: date, expected: values.expected, sample: values.expectedSample, plan: values.plan ?? null }]);
  const estimate = report.series.outlook?.at(-1);
  const values = estimate?.values;
  const empirical = estimate && values?.stock != null && values.incoming != null && values.outgoing != null ?
    { day: estimate.date, stock: values.stock, arrivals: values.incoming, departures: values.outgoing } : undefined;
  if (!scenario.length && !output.length && !empirical) return fail('Berechnen Sie zuerst einen verfügbaren Forecast oder ein Wochen-Szenario.');
  const baseStock = report.series.backlog?.findLast(point => point.date <= asOf)?.values.stock ?? null;
  return checkedFrozen([{ id, at: now, asOf, model: 1, baseStock, scenario, output, ...(empirical ? { empirical } : {}) }])[0];
}

export async function savedFrozen(folder: FileWriter) {
  const names = (await folder.names()).filter(name => pattern.test(name)).sort();
  if (names.length > 64) fail('Mehr als 64 eingefrorene Prognosen benötigen eine eigene Auswertung.');
  const items = [];
  for (const name of names) {
    const item = await unseal(await folder.read(name));
    if (!isRecord(item) || !hasKeys(item, ['public', 'private'])) fail('Der gespeicherte Prognosebeleg ist ungültig.');
    if (!isRecord(item.public) || item.public.id !== name.slice(-37, -5)) fail('Der Prognosebeleg gehört zu einer anderen Kennung.');
    items.push(item.public);
  }
  return { names, items: checkedFrozen(items) };
}

export async function saveFrozen(folder: FileWriter, item: FrozenForecast, evidence: unknown) {
  const old = await savedFrozen(folder);
  checkedFrozen([...old.items, item]);
  const name = 'ka-freeze-' + Date.now() + '-' + item.id + '.json';
  const content = await seal({ public: item, private: evidence });
  await folder.create(name, content);
  if (await folder.read(name) !== content) fail('Die eingefrorene Prognose konnte nicht bestätigt werden.');
  return old.items.length + 1;
}

export function compareFrozenStock(frozen: FrozenForecast, report: Report, empirical = false) {
  const observed = new Map((report.series.backlog ?? []).filter(point => point.date > frozen.asOf)
    .map(point => [week(point.date), point]));
  const projection = empirical ? (frozen.empirical ? [frozen.empirical] : []) : frozen.scenario;
  return projection.map(step => {
    const point = observed.get(step.day);
    const actual = point?.values.stock ?? null;
    return { day: step.day, projected: step.stock, recorded: point?.date ?? null, actual,
      difference: actual === null ? null : actual - step.stock };
  });
}

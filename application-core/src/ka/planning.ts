import { fail, hasKeys, isRecord } from '../contracts';
import { deadline, type Fristart } from './forecast';
import { cell, isoDate, type Row } from './schema';
import { dateOnly, days } from './snapshots';

export const monthKey = (date: string) => date.slice(0, 7);
export function shiftMonth(month: string, delta: number) {
  const d = new Date(month + '-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}
export function plusDays(date: string, delta: number) {
  return new Date(Date.parse(date) + delta * 86400000).toISOString().slice(0, 10);
}
const monthEnd = (month: string) => plusDays(shiftMonth(month, 1) + '-01', -1);
export type Term = { date: string; weight: number; flavor: Fristart; monthly: boolean };
const safe = (value: number) => {
  if (!Number.isSafeInteger(value)) fail('Eine gewichtete Summe ist zu groß für die sichere Auswertung.');
  return value;
};

export function schedule(rows: Row[], from: string, to: string) {
  if (!isoDate(from) || !isoDate(to) || from > to || days(to, from) > 3700) fail('Wählen Sie einen gültigen Prognosezeitraum.');
  const result = new Map<string, Term>();
  let open = 0, infinite = 0;
  const terminations = new Map<string, number>();
  for (const row of rows) {
    const rule = deadline(cell('KA_005', row, 'FRIST'));
    const weight = Number(cell('KA_005', row, 'ANZAHL_VERTRAEGE'));
    const start = dateOnly(cell('KA_005', row, 'VERTRAGSBEGINN'));
    const end = dateOnly(cell('KA_005', row, 'VERTRAGSENDE'));
    const usable = start && end && end !== '4999-12-31' && start <= end;
    if (usable && end >= from && end <= to) {
      const month = monthKey(end);
      terminations.set(month, safe((terminations.get(month) ?? 0) + weight));
    }
    if (rule.mode === 'invalid') { infinite = safe(infinite + weight); continue; }
    if (!usable || rule.mode === 'open') { open = safe(open + weight); continue; }
    const add = (date: string) => {
      if (date < from || date > to || date < start || date > end) return;
      const key = date + '/' + rule.art + '/' + rule.mode;
      const prior = result.get(key);
      result.set(key, { date, flavor: rule.art, monthly: rule.mode === 'month-end', weight: safe(weight + (prior?.weight ?? 0)) });
    };
    if (rule.mode === 'date') add(rule.date!);
    else if (rule.mode === 'annual') {
      for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
        const date = String(year).padStart(4, '0') + '-' + rule.date;
        if (isoDate(date)) add(date);
      }
    } else {
      for (let month = monthKey(from); month <= monthKey(to); month = shiftMonth(month, 1)) add(monthEnd(month));
    }
  }
  return { terms: [...result.values()].sort((a, b) => a.date.localeCompare(b.date)), open, infinite, terminations };
}

export type PlanChoice = 'first' | 'before' | 'current' | 'fixed';
export function pickPlan<T extends { date: string }>(plans: T[], cutoff: string, period: string, mode: PlanChoice, fixed = '') {
  const available = plans.filter(plan => plan.date <= cutoff);
  if (mode === 'fixed') return available.find(plan => plan.date === fixed);
  if (mode === 'current') return available.at(-1);
  const known = available.filter(plan => plan.date < period + '-01');
  return mode === 'first' ? known[0] : known.at(-1);
}

export function planActual(plan: number | null, actual: number | null) {
  if (plan === null || actual === null) return { plan, actual, remaining: null, excess: null, ratio: null };
  return { plan, actual, remaining: Math.max(0, plan - actual),
    excess: Math.max(0, actual - plan), ratio: plan > 0 ? 100 * actual / plan : null };
}

export type LagSample = { days: number; weight: number };
export function distribution(samples: LagSample[]) {
  const valid = samples.filter(sample => sample.days >= 0 && sample.weight > 0 && Number.isFinite(sample.weight));
  const frequencies = new Map<number, number>();
  let total = 0, weighted = 0;
  for (const sample of valid) {
    frequencies.set(sample.days, (frequencies.get(sample.days) ?? 0) + sample.weight);
    total += sample.weight;
    weighted += sample.days * sample.weight;
  }
  const weights = [...frequencies].sort(([a], [b]) => a - b);
  const quantile = (fraction: number) => {
    let count = 0;
    for (const [lag, weight] of weights) {
      count += weight;
      if (count >= total * fraction) return lag;
    }
    return null;
  };
  return {
    count: valid.length, mean: total ? weighted / total : null, p50: quantile(.50), p75: quantile(.75), p90: quantile(.90),
    probabilities: weights.map(([lag, weight]) => [lag, weight / total] as const),
  };
}
export function expectedOutput(terms: Term[], model: ReturnType<typeof distribution>, asOf: string) {
  const expected = new Map<string, number>();
  let beforeCutoff = 0;
  for (const term of terms) for (const [lag, probability] of model.probabilities) {
    const predicted = plusDays(term.date, lag), weight = term.weight * probability;
    if (predicted <= asOf) { beforeCutoff += weight; continue; }
    const month = monthKey(predicted);
    expected.set(month, (expected.get(month) ?? 0) + weight);
  }
  return { expected, beforeCutoff };
}

export type StaffPlan = {
  month: string; cases: number; minutes: number; hoursPerFte: number; availableFte: number;
  arrivals: number; departures: number;
};
export function checkedStaff(value: unknown): StaffPlan {
  const keys = ['cases', 'minutes', 'hoursPerFte', 'availableFte', 'arrivals', 'departures'];
  if (!isRecord(value) || !hasKeys(value, ['month', ...keys]) || typeof value.month !== 'string' ||
      !isoDate(value.month + '-01') || keys.some(key => typeof value[key] !== 'number' ||
        !Number.isFinite(value[key]) || Number(value[key]) < 0 || Number(value[key]) > 1_000_000_000) ||
      !Number.isSafeInteger(value.cases) || !Number.isSafeInteger(value.arrivals) || !Number.isSafeInteger(value.departures) ||
      Number(value.hoursPerFte) > 744 || Number(value.availableFte) > 10000) {
    return fail('Geben Sie einen gültigen Monat und vollständige, nichtnegative Szenariowerte ein.');
  }
  return value as StaffPlan;
}
export function staff(model: StaffPlan) {
  const effort = model.cases * model.minutes / 60;
  const capacity = model.hoursPerFte * model.availableFte;
  return { cases: model.cases, minutes: model.minutes, effort, capacity,
    fte: model.hoursPerFte > 0 ? effort / model.hoursPerFte : null, capacityGap: effort - capacity };
}
export function simulateWeek(stock: number, inputs: StaffPlan) {
  // No unexplained vacancy or presumed automatic reduction enters the manual scenario.
  const allowed = inputs.minutes && inputs.hoursPerFte && inputs.availableFte ?
    Math.floor(inputs.hoursPerFte * inputs.availableFte * 12 / 52 * 60 / inputs.minutes) : 0;
  const outgoing = Math.min(stock + inputs.arrivals, inputs.departures, allowed);
  return { stock: stock + inputs.arrivals - outgoing, incoming: inputs.arrivals, outgoing };
}

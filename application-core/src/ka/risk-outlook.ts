import { week } from './analysis';
import { plusDays, type StaffPlan } from './planning';
import type { SnapshotPoint } from './snapshots';

export function riskOutlook(series: SnapshotPoint[], asOf: string, plan?: StaffPlan) {
  const latest = series.at(-1);
  if (!latest || !plan?.risk) return [];
  const target = plusDays(latest.week, 7);
  if (target <= week(asOf)) return [];
  const intervals = series.filter(point => point.values.interval === 7);
  const fields = Object.keys(latest.values).filter(field => /^riskNow\d+$/.test(field));
  let exits = 0, uncovered = 0, exposure = 0, usable = 0;
  let observedDepartures = 0;
  for (const field of fields) {
    const active = latest.values[field] ?? 0;
    if (!active) continue;
    const segment = field.slice('riskNow'.length);
    const samples = intervals.filter(point => (point.values['risk' + segment] ?? 0) > 0);
    const atRisk = samples.reduce((sum, point) => sum + point.values['risk' + segment]!, 0);
    const departures = samples.reduce((sum, point) => sum + (point.values['observedExit' + segment] ?? 0), 0);
    if (samples.length < plan.risk.weeks || atRisk < plan.risk.cases || departures > atRisk) {
      uncovered += active;
      continue;
    }
    usable++;
    exposure += atRisk;
    observedDepartures += departures;
    exits += active * (departures / atRisk);
  }
  const base = latest.values.stock ?? 0;
  // The estimate covers the next week only. The age and error segments change after that week.
  const comparable = fields.length > 0 && uncovered === 0;
  const incoming = plan.arrivals;
  const outgoing = comparable ? Math.min(base, exits) : null;
  return [{ date: target, values: {
    base, incoming, outgoing, stock: outgoing === null ? null : base + incoming - outgoing, uncovered,
    exposures: exposure, observedDepartures, usableSegments: usable, intervals: intervals.length,
    minimumWeeks: plan.risk.weeks, minimumCases: plan.risk.cases,
  } }];
}

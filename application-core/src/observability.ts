import { newId } from './contracts';

export type Severity = 'Info' | 'Warnung' | 'Fehler';
export type EventRecord = {
  operation: string;
  time: string;
  severity: Severity;
  phase: string;
  message: string;
  detail?: string;
};
export type Measurement = { operation: string; phase: string; ms: number; bytes: number; rows: number };
export type LogData = { events: EventRecord[]; metrics: Measurement[] };
export interface Observability {
  log(severity: Severity, phase: string, message: string, detail?: string): void;
  measure(phase: string, start: number, bytes?: number, rows?: number): void;
}
export class Operation implements Observability {
  readonly id = newId();
  readonly events: EventRecord[] = [];
  readonly metrics: Measurement[] = [];
  log(severity: Severity, phase: string, message: string, detail?: string) {
    this.events.push({ operation: this.id, time: new Date().toISOString(), severity, phase, message, detail });
  }
  measure(phase: string, start: number, bytes = 0, rows = 0) {
    this.metrics.push({ operation: this.id, phase, ms: performance.now() - start, bytes, rows });
  }
}

export function comparableMeasurements(metrics: Measurement[]) {
  const groups = new Map<string, { phase: string; bytes: number; rows: number; values: number[] }>();
  for (const metric of metrics) {
    const key = [metric.phase, metric.bytes, metric.rows].join('/');
    let group = groups.get(key);
    if (!group) groups.set(key, group = { phase: metric.phase, bytes: metric.bytes, rows: metric.rows, values: [] });
    group.values.push(metric.ms);
  }
  return [...groups.values()].map(({ values, ...group }) => {
    const sorted = [...values].sort((a, b) => a - b);
    const quantile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1];
    return { ...group, n: sorted.length, median: sorted.length >= 20 ? quantile(0.5) : null,
      p95: sorted.length >= 20 ? quantile(0.95) : null };
  });
}

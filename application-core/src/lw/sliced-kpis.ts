import { mean, quantile, ratio } from '../kpi-operators';
import { summaryMetric, type PublicSummary } from './public-contract';
import { fail } from '../contracts';
import type { LwKind } from './headers';
import type { Source } from './model';
import { age, movements, population, query, registerPeriods, type Query } from './query';
import type { KpiDefinition } from './registry';

type MetricRecord = Record<string, number | null>;
const countLimit = 200_000;

export function sliceKpis(kind: LwKind, q: Query) {
  let published:PublicSummary|undefined,sourceLatest:string|undefined;
  const values: MetricRecord = {}, trends: MetricRecord = {};
  const histogram = new Map<number, number>();
  let period: ReturnType<typeof registerPeriods> = null;
  let classified = false, structural = false, input = false, duty = false, partner = false;
  const eligible: Record<string, number> = { requestOutcome: 0, cancellationSupplier: 0, requestOperator: 0, operatorRole: 0 };
  return {
    add(source: Source) {
      if(source.publicSummary){if(published)fail('Öffentliche KPI-Projektion mehrfach vorhanden.');published=source.publicSummary;sourceLatest=source.observed.at(-1);return;}

      for (const [field, value] of Object.entries(query(source, kind, q, 'sums'))) {
        values[field] ??= null;
        if (value !== null) values[field] = (values[field] ?? 0) + value;
      }
      const movement = movements(source, kind, q);
      if (movement) for (const [field, value] of Object.entries(movement)) {
        if (field !== 'percent' && value !== null) trends[field] = (trends[field] ?? 0) + value;
      }
      if (kind === 'LW_003') {
        const week = registerPeriods(source, kind, q, 'week');
        if (week) {
          if (!period) period = { ...week };
          else {
            period.current += week.current;
            period.before += week.before;
            period.net += week.net;
          }
        }
      }
      const day = q.asOf ?? source.observed.at(-1)!;
      for (const { state, count } of population(source, kind, q)) {
        const elapsed = age(state, day);
        if (elapsed !== null && elapsed >= 0) histogram.set(elapsed, (histogram.get(elapsed) ?? 0) + count);
        if (histogram.size > countLimit) fail('Die exakte Altersverteilung überschreitet das begrenzte Abfragebudget.');
        classified ||= state.dims.outcome?.some(value => value !== 'ungeklärt') ?? false;
        const fact = state.facts;
        if (!fact) continue;
        structural = true;
        input ||= Boolean(fact.inputType && fact.inputType !== 'Kündigung');
        duty ||= fact.replyDuty !== null;
        partner ||= Boolean(fact.partnerRole);
        if (fact.inputType === 'Abmeldungsanfrage') {
          eligible.requestOutcome += count;
          if (fact.partnerRole === 'Netzbetreiber') eligible.requestOperator += count;
        }
        if (fact.partnerRole === 'Neuer Lieferant' && fact.cancellation) eligible.cancellationSupplier += count;
        if (fact.partnerRole === 'Netzbetreiber') eligible.operatorRole += count;
      }
    },
    finish() {
      if(published){const snapshot=published;return {values:{...(!Object.values(q.filters??{}).some(v=>v?.length)&&!q.from&&!q.to?snapshot.totals:{}),count:summaryMetric(snapshot,kind,'LW'+Number(kind.slice(3))+'-K01',sourceLatest!,q)} as MetricRecord,trends:{} as MetricRecord,period:null,value(d:KpiDefinition):number|null{return summaryMetric(snapshot,kind,d.id,sourceLatest!,q);}};}
      const ages = [...histogram];
      values.mean = mean(ages);
      values.median = quantile(ages,.5);
      values.p90 = quantile(ages,.9);
      values.max = ages.length ? ages.reduce((max,[age]) => Math.max(max,age), 0) : null;
      values.olderShare = ratio(values.older ?? 0, values.count ?? 0);
      values.confirmationAll = ratio(values.confirmed ?? 0, values.count ?? 0);
      values.confirmationDecided = ratio(values.confirmed ?? 0, values.decided ?? 0);
      trends.percent = ratio(trends.net ?? 0, trends.before ?? 0);
      return {
        values, trends,
        period: period && { ...period, percent: ratio(period.net, period.before) },
        value(definition: KpiDefinition): number | null {
          const method = definition.method;
          const ready = ['requests','information','otherInputs','group:requestOutcome'].includes(method) ? input :
            method === 'replyMissing' ? duty : method === 'endEligible' ? classified :
            ['group:operatorRole','group:cancellationSupplier','group:requestOperator'].includes(method) ? partner : false;
          if (definition.dependency && !ready && !(structural && kind === 'LW_005' && method === 'confirmed') &&
              !(classified && ['confirmed','rejected','open','technicalOutcome','confirmationRatio','group:outcome'].includes(method))) return null;
          if (['beginReached','beginFuture','group:reportedBeginMonth'].includes(method) &&
              (values.confirmed ?? 0) > 0 && values.beginMissing === values.confirmed) return null;
          if (method === 'endEligible' && (values.cancellations ?? 0) > 0 && !values.endEligible) return null;
          if (method === 'period') return period?.net ?? null;
          if (method === 'confirmationRatio') return values.confirmationAll;
          if (method === 'group:reportedBeginMonth') return values.confirmed;
          if (method.startsWith('group:')) return eligible[method.slice(6)] ?? values.count;
          return Object.hasOwn(values,method) ? values[method] : trends[method] ?? null;
        },
      };
    },
  };
}

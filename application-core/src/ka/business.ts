import { riskOutlook } from './risk-outlook';
import { kaFinanceV2, type Finance } from './finance';
import type { Mapping } from './mappings';
import { week } from './analysis';
import { removedBookings } from './relations';
import { bookedTransitions, departureEvidence, invoiceRegister, outputByDate, outputPeriods } from './output';
import { expectedOutput, monthKey, pickPlan, planActual, plusDays, schedule, shiftMonth, simulateWeek, staff,
  type PlanChoice, type StaffPlan } from './planning';
import { cell, type Partition } from './schema';
import type { Point } from './kpi';
import type { SnapshotPoint } from './snapshots';

export type ModelOptions = { openEnd?: boolean; planChoice?: PlanChoice; planDate?: string; asOf?: string; mappings?: Mapping[]; staffPlans?: StaffPlan[]; finance?: Finance; financeRevision?: number };
type Plan = { date: string; part: Partition };
const oneMonth = (period: string) => [period + '-01', plusDays(shiftMonth(period, 1) + '-01', -1)] as const;
const finite = (n: number) => Number.isSafeInteger(n) ? n : null;

export function businessSession(options: ModelOptions = {}, phase?: (name:string,stage:'start'|'end',ms?:number)=>void) {
  const finance = options.finance ?? kaFinanceV2;
  const invoices = invoiceRegister(options.mappings, finance);
  const plans: Plan[] = [];
  const originalPlans = new Map<string, Partition>();
  let previousOrderWeek: Partition | undefined;
  let currentOrders: Partition | undefined;
  let previousBookingWeek: Partition | undefined;
  let currentBookings: Partition | undefined;
  const transitions: Point[] = [], weeklyTransitions: Point[] = [];
  let asOf = '';
  let lastOriginMonth = '';
  const origins: { date: string; target: string; forecast: number }[] = [];
  const evidence = new Map<string, { bookedEvidence: number; bookedGroup0: number; bookedGroup1: number }>();
  const weeklyEvidence = new Map(evidence);
  const staffPlans = new Map((options.staffPlans ?? []).map(plan => [plan.month, plan]));
  function explainDeparture(part: Partition, previous?: Partition) {
    if (!previous || invoices.observed() <= previous.execution) return;
    const active = new Set(part.rows.map(row => cell('KA_003', row, 'AbrechnungID')));
    const prior = new Map(previous.rows.flatMap(row => {
      const id = cell('KA_003', row, 'AbrechnungID');
      return id && !active.has(id) ? [[id, { contract: cell('KA_003', row, 'VertragID'),
        withReason: Boolean(cell('KA_003', row, 'Fehlergrund')?.trim()) }]] as const : [];
    }));
    const matched = prior.size ? departureEvidence(invoices.rows(), prior, previous.execution, part.execution) : new Set<string>();
    let withReason = 0;
    for (const id of matched) if (prior.get(id)?.withReason) withReason++;
    return { bookedEvidence: matched.size, bookedGroup0: matched.size - withReason, bookedGroup1: withReason };
  }
  function explainBooking(part: Partition, previous?: Partition): Point | undefined {
    if (!previous || invoices.observed() <= previous.execution) return;
    return { date: part.execution, values: bookedTransitions(invoices.rows(), removedBookings(previous, part), previous.execution, part.execution) };
  }
  return {
    add(parts: Partition[], first: Partition[] = []) {
      for (const part of first) originalPlans.set(part.execution, part);
      for (const part of parts) {
        asOf = part.execution;
        if (part.kind === 'KA_001') invoices.add(part);
        if (part.kind === 'KA_005') plans.push({ date: part.execution, part });
        if (part.kind === 'KA_003') {
          if (currentOrders && week(currentOrders.execution) !== week(part.execution)) previousOrderWeek = currentOrders;
          const daily = explainDeparture(part, currentOrders);
          if (daily) evidence.set(asOf, daily);
          const weekly = currentOrders === previousOrderWeek ? daily : explainDeparture(part, previousOrderWeek);
          if (weekly) weeklyEvidence.set(asOf, weekly);
          currentOrders = part;
        }
        if (part.kind === 'KA_006') {
          if (currentBookings && week(currentBookings.execution) !== week(part.execution)) previousBookingWeek = currentBookings;
          const daily = explainBooking(part, currentBookings);
          if (daily) transitions.push(daily);
          const weekly = currentBookings === previousBookingWeek ? daily : explainBooking(part, previousBookingWeek);
          if (weekly) weeklyTransitions.push(weekly);
          currentBookings = part;
        }
      }
      const period = monthKey(asOf);
      const plan = plans.at(-1);
      if (parts.some(part => part.kind === 'KA_001' || part.kind === 'KA_005') && asOf && plan && invoices.observed() && period !== lastOriginMonth) {
        lastOriginMonth = period;
        const target = shiftMonth(period, 1);
        const training = outputByDate(invoices.rows(), asOf).latency;
        if (training.count) {
          const catalog = schedule(plan.part.rows, ...oneMonth(target), { details: false, openEnd: options.openEnd ?? true });
          origins.push({ date: asOf, target, forecast: expectedOutput(catalog.terms, training, asOf).expected.get(target) ?? 0 });
          if (origins.length > 12) origins.shift();
        }
      }
    },
    finish(backlog: SnapshotPoint[]) {
      if (!asOf) return { outlook: [], terms: [], forecastStats: [], outputWeek: [], outputMonth: [], outputYear: [], output: [], created: [], invoiceStats: [], forecast: [], scenario: [], quality: [], weeklyQuality: [], transitions: [], weeklyTransitions: [], training: null };
      const invoiceStarted=performance.now();phase?.('Rechnungsregister und Finanzkennzahlen','start');
      const hasInvoices = Boolean(invoices.observed());
      const invoiceDay = invoices.observed();
      const invoice = outputByDate(invoices.rows(), invoiceDay || asOf);
      const effectivePlanDay = plans.at(-1)?.date ?? asOf;
      const output: Point[] = [...invoice.dates].sort(([a], [b]) => a.localeCompare(b)).map(([date, values]) => ({
        date, values: { type0: 0, type1: 0, type2: 0, type3: 0, type4: 0, ...values },
      }));
      if (hasInvoices && !output.length) output.push({ date: invoiceDay, values: { issued: 0, type0: 0, type1: 0, type2: 0, type3: 0, type4: 0 } });
      const created = [...invoice.created].sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, values: { created: count } }));
      const confirmedOutput = output.reduce((sum, point) => sum + point.values.issued!, 0);
      const evaluated = origins.filter(origin => oneMonth(origin.target)[1] <= invoiceDay);
      const mae = evaluated.length ? evaluated.reduce((sum, origin) => {
        const actual = output.filter(point => monthKey(point.date) === origin.target).reduce((n, point) => n + point.values.issued!, 0);
        return sum + Math.abs(actual - origin.forecast);
      }, 0) / evaluated.length : null;
      const stats = hasInvoices ? [{ date: invoiceDay, values: {
        ...invoices.coverage(), financeRevision: finance.version === 2 ? 2 : options.financeRevision ?? null,
        future: invoice.future, invoiceStock: invoice.stock, confirmedOutput, missingDate: invoice.missingDate, missingBis: invoice.missingBis,
        negativeLag: invoice.negativeLag, lagMismatch: invoice.lagMismatch, p50: invoice.latency.p50, p75: invoice.latency.p75,
        p90: invoice.latency.p90, mean: invoice.latency.mean, samples: invoice.latency.count, backtests: evaluated.length, mae,
        ...Object.fromEntries(invoice.lagBins.map((count, i) => ['lag' + i, count])), ...Object.fromEntries(invoice.groupLatency),
      } }] : [];
      const periodOutput=outputPeriods(invoices.rows(),invoiceDay||asOf,finance.status==='approved');phase?.('Rechnungsregister und Finanzkennzahlen','end',performance.now()-invoiceStarted);const forecastStarted=performance.now();phase?.('Forecast und Kapazitätsplanung','start');
      const period = monthKey(effectivePlanDay);
      const availablePlans = options.planChoice === 'first' ? plans.map(item => ({ ...item, part: originalPlans.get(item.date) ?? item.part })) : plans;
      const horizon = shiftMonth(period, 11);
      const latest = plans.at(-1);
      const catalog = latest ? schedule(latest.part.rows, period + '-01', oneMonth(horizon)[1], { mappings: options.mappings, openEnd: options.openEnd ?? true }) : undefined;
      const terms: Point[] = [...(catalog?.byDay ?? [])].sort(([a], [b]) => a.localeCompare(b))
        .map(([date, values]) => ({ date, values }));
      const weeks = new Map<string, number>(), months = new Map<string, number>();
      let appointments = 0;
      for (const { date, values } of terms) {
        const weight = values.scheduled!;
        appointments += weight;
        weeks.set(week(date), (weeks.get(week(date)) ?? 0) + weight);
        months.set(monthKey(date), (months.get(monthKey(date)) ?? 0) + weight);
      }
      const peak = (groups: Map<string, number>) => [...groups].sort(([dayA, a], [dayB, b]) =>
        b - a || dayA.localeCompare(dayB))[0];
      const peakWeek = peak(weeks), peakMonth = peak(months);
      const forecastStats: Point[] = catalog && latest ? [{ date: latest.date, values: {
        appointmentWeight: finite(appointments), contractWeight: catalog.contractWeight,
        topWeek: peakWeek ? Number(peakWeek[0].replaceAll('-', '')) : null, topWeekWeight: peakWeek?.[1] ?? null,
        topMonth: peakMonth ? Number((peakMonth[0] + '01').replace('-', '')) : null, topMonthWeight: peakMonth?.[1] ?? null,
      } }] : [];
      const predicted = catalog && invoice.latency.count ? expectedOutput(catalog.terms, invoice.latency, invoiceDay > effectivePlanDay ? invoiceDay : effectivePlanDay) : undefined;
      const forecast: Point[] = [];
      const scenario: Point[] = [];
      const earliest = shiftMonth(period, -23);
      const monthTotals=new Map<object,Map<string,number|null>>();
      const lastPrediction = predicted && [...predicted.expected.keys()].sort().at(-1);
      for (let month = earliest; month <= (lastPrediction && lastPrediction > horizon ? lastPrediction : horizon);
        month = shiftMonth(month, 1)) {
        const choice = options.planChoice ?? 'before';
        const chosen = pickPlan(availablePlans, asOf, month, choice, options.planDate);
        let planned=chosen && monthTotals.get(chosen.part);
        if(chosen&&!planned){
          planned=new Map();monthTotals.set(chosen.part,planned);
          const limit=lastPrediction&&lastPrediction>horizon?lastPrediction:horizon;
          let last=month;
          while(last<limit && pickPlan(availablePlans,asOf,shiftMonth(last,1),choice,options.planDate)?.part===chosen.part) last=shiftMonth(last,1);
          for(let first=month;first<=last;first=shiftMonth(first,12)){
            const end=shiftMonth(first,11)<last?shiftMonth(first,11):last;
            for(const term of schedule(chosen.part.rows,first+'-01',oneMonth(end)[1],{details:false,openEnd:options.openEnd??true}).terms){
              const key=monthKey(term.date);
              if(planned.get(key)!==null)planned.set(key,finite((planned.get(key)??0)+term.weight));
            }
          }
        }
        const total=planned?(planned.has(month)?planned.get(month)??null:0):null;
        const valid = month >= period && month <= horizon;
        const current = valid ? catalog?.terms.filter(term => monthKey(term.date) === month) : undefined;
        const latestWeight = (predicate: (term: NonNullable<typeof current>[number]) => boolean) => current ?
          finite(current.filter(predicate).reduce((sum, term) => sum + term.weight, 0)) : null;
        const estimated = predicted?.expected.get(month) ?? null;
        const actual = hasInvoices && month <= monthKey(invoiceDay) ? invoice.cohort.get(month) ?? null : null;
        const staffPlan = staffPlans.get(month);
        const endOfPeriod = oneMonth(month)[1];
        const backtest = evaluated.find(origin => origin.target === month);
        if (planned || valid && catalog || estimated !== null || staffPlan || actual) {
          forecast.push({ date: month + '-01', values: {
            ...planActual(total, actual), planVersion: chosen ? Number(chosen.date.replaceAll('-', '')) : null,
            retrospective: chosen ? Number(chosen.date >= month + '-01') : null,
            standard: latestWeight(term => term.flavor === 'Standard'), fixed: latestWeight(term => term.flavor === 'FIX'),
            special: latestWeight(term => term.flavor === 'SA'), monthly: latestWeight(term => term.monthly),
            terminations: valid && catalog ? catalog.terminations.get(month) ?? 0 : null,
            open: valid ? catalog?.open ?? null : null, infinite: valid ? catalog?.infinite ?? null : null,
            expected: estimated, expectedBefore: month === period ? predicted?.beforeCutoff ?? null : null,
            expectedSample: estimated === null ? null : invoice.latency.count,
            backtest: backtest?.forecast ?? null,
            backtestActual: backtest ? output.filter(point => point.date >= month + '-01' && point.date <= endOfPeriod)
              .reduce((n, point) => n + point.values.issued!, 0) : null,
            cases: staffPlan?.cases ?? null, minutes: staffPlan?.minutes ?? null,
            effort: staffPlan ? staff(staffPlan).effort : null, fte: staffPlan ? staff(staffPlan).fte : null,
            capacityGap: staffPlan ? staff(staffPlan).capacityGap : null,
          } });
        }
      }
      const latestBacklog = backlog.at(-1);
      if (latestBacklog) {
        let stock = latestBacklog.values.stock!;
        for (let i = 1; i <= 52; i++) {
          const date = plusDays(asOf, i * 7);
          const input = staffPlans.get(monthKey(date));
          if (!input) break;
          const values = simulateWeek(stock, input);
          stock = values.stock;
          scenario.push({ date, values });
        }
      }
      const quality = [...evidence].map(([date, values]) => ({ date, values }));
      const weeklyQuality = [...weeklyEvidence].map(([date, values]) => ({ date, values }));
      const outlook=riskOutlook(backlog,asOf,staffPlans.get(monthKey(plusDays(asOf,7))));phase?.('Forecast und Kapazitätsplanung','end',performance.now()-forecastStarted);
      return { outlook, terms, forecastStats, training: invoice.latency, ...periodOutput, output, created, invoiceStats: stats, forecast, scenario, quality, weeklyQuality, transitions, weeklyTransitions };
    },
  };
}

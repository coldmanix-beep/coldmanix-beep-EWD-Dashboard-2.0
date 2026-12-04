'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = path => require('../dist/ka/test/' + path + '.cjs');
const { publish, releases, makeDraft, checkedDraft } = core('publication');
const { parseCSV } = core('schema');
const { kpiSession, pointsFor, kpis } = core('kpi');
const { distribution, expectedOutput, planActual, pickPlan, schedule, simulateWeek, staff } = core('planning');
const { checkedLayout, registry, standardLayouts, availability } = core('widget-config');
const { businessSession } = core('business');
const { calculate } = core('analysis');
const { p4, issued, forecastReference } = require('../scripts/fixtures-p4.cjs');
const { name, csv, values } = require('../scripts/fixtures-ka.cjs');
const parsed = async ([kind, date, rows]) => (await parseCSV(name(kind, date), new TextEncoder().encode(csv(kind, rows)).buffer)).partition;
function consume(session, partitions) {
  const groups = new Map();
  for (const part of partitions) {
    const group = groups.get(part.execution) ?? [];
    group.push(part);
    groups.set(part.execution, group);
  }
  for (const [, group] of [...groups].sort(([a], [b]) => a.localeCompare(b))) session.add(group);
  return session;
}
const plan = { month: '2028-02', cases: 240, minutes: 15, hoursPerFte: 120, availableFte: .25, arrivals: 2, departures: 3 };

test('BASE/DELTA, Ausgabezeitachse, Buchungsstatus und disjunkter ID-Abgleich', async () => {
  const parts = await Promise.all(p4.map(parsed));
  const { report } = consume(kpiSession({}, { staffPlans: [plan] }), parts).finish();
  const stats = report.series.invoiceStats.at(-1).values;
  assert.equal(stats.invoiceStock, 12);
  assert.equal(stats.confirmedOutput, 10);
  assert.equal(stats.future, 2);
  assert.equal(stats.samples, 10);
  assert.equal(pointsFor(report, kpis['KA-W001'])[0].values.issued, 10);
  assert.equal(pointsFor(report, kpis['KA-W002'])[0].values.issued, 0);
  assert.equal(pointsFor(report, kpis['KA-W003'])[0].values.issued, 10);
  assert.equal(pointsFor(report, kpis['KA-W001'], '2028-01-20', '2028-01-21')[0].values.issued, 2);
  const booking = report.series.booking.at(-1).values;
  assert.deepEqual([booking.stock, booking.statusError, booking.status3, booking.status5], [6, 3, 1, 1]);
  assert.deepEqual(report.series.joins.at(-1).values, { orders: 9, bookingOrders: 4, intersection: 2, union: 11, withoutOrder: 1 });
  assert.doesNotMatch(JSON.stringify(report), /SYN-|Originaltext/);
  const expected = report.series.forecast.find(point => point.date === '2028-02-01');
  assert.equal(expected.values.effort, 60);
  assert.equal(expected.values.fte, .5);
  assert.equal(expected.values.capacityGap, 30);
});

test('Terminkalender bildet den verbindlichen Referenzfall und markiert offene Regeln', async () => {
  const part = await parsed(p4.find(([kind]) => kind === 'KA_005'));
  const result = schedule(part.rows, forecastReference.horizon.from, forecastReference.horizon.to);
  const days = new Map();
  for (const term of result.terms) days.set(term.date, (days.get(term.date) ?? 0) + term.weight);
  assert.deepEqual(Object.fromEntries(days), forecastReference.expected.byDate);
  assert.equal(result.terms.filter(term => term.monthly).reduce((a, b) => a + b.weight, 0), 4);
  assert.equal(result.infinite, 7);
  const extra = await parsed(['KA_005', '2027-12-31', [
    values.forecast(5, 'FIX zum 28.02.', { VERTRAGSBEGINN: '28.02.2028', VERTRAGSENDE: '28.02.2028' }),
    values.forecast(2, 'zum 29.02.', { VERTRAGSENDE: '01.03.2030' }),
    values.forecast(3, 'zum Monatszweiten', { VERTRAGSENDE: '01.03.2030' }),
    values.forecast(10, 'zum Monatsende', { VERTRAGSENDE: '31.12.4999' }),
  ]]);
  const feb = schedule(extra.rows, '2028-02-01', '2028-02-29');
  assert.deepEqual(feb.terms, [{ date: '2028-02-28', weight: 5, monthly: false, flavor: 'FIX' }]);
  assert.equal(feb.open, 15);
});

test('Plan 100/Ist 60, BIS Dezember und Rechnungsdatum Januar, keine Zukunft im historischen Planlauf', async () => {
  const planRow = (count, date) => ['KA_005', date, [values.forecast(count, 'zum 31.12.',
    { VERTRAGSBEGINN: '01.01.2027', VERTRAGSENDE: '31.12.2029' })]];
  const base = ['KA_001', '2028-01-31', Array.from({ length: 60 }, (_, i) => issued(i, '20.01.2028'))];
  const parts = await Promise.all([planRow(100, '2027-11-25'), planRow(120, '2028-01-20'), base].map(parsed));
  const { report } = consume(kpiSession(), parts).finish();
  const dec = report.series.forecast.find(point => point.date === '2027-12-01').values;
  assert.deepEqual([dec.plan, dec.actual, dec.remaining, dec.excess, dec.ratio], [100, 60, 40, 0, 60]);
  assert.equal(pointsFor(report, kpis['KA-W005']).at(-1).date, '2028-01-01');
  assert.deepEqual(planActual(100, 125), { plan: 100, actual: 125, remaining: 0, excess: 25, ratio: 125 });
  assert.equal(planActual(0, 12).ratio, null);
  const plans = [{ date: '2027-10-01' }, { date: '2027-11-01' }, { date: '2028-01-20' }];
  assert.equal(pickPlan(plans, '2027-12-31', '2027-12', 'first').date, plans[0].date);
  assert.equal(pickPlan(plans, '2027-12-31', '2027-12', 'before').date, plans[1].date);
  assert.equal(pickPlan(plans, '2027-12-31', '2027-12', 'fixed', plans[2].date), undefined);
  const noFuture = consume(businessSession(), parts.slice(0, 1)).finish([]);
  assert.deepEqual(noFuture.invoiceStats, []);
});

test('Gewichtete Latenz, getrennte Modellhorizonte und null Kapazität', () => {
  const latency = distribution([{ days: 0, weight: 3 }, { days: 31, weight: 2 }, { days: -2, weight: 100 }]);
  const term = { date: '2028-01-31', weight: 100, flavor: 'Standard', monthly: true };
  const predicted = expectedOutput([term], latency, '2028-01-01');
  assert.deepEqual([...predicted.expected.values()], [60, 40]);
  assert.equal(predicted.beforeCutoff, 0);
  assert.equal(latency.p50, 0);
  assert.equal(latency.p90, 31);
  assert.equal(expectedOutput([term], latency, '2028-02-01').beforeCutoff, 60);
  assert.equal(staff(plan).effort, 60);
  assert.equal(simulateWeek(1, { ...plan, availableFte: 0 }).outgoing, 0);
  assert.ok(simulateWeek(1, { ...plan, departures: 999, availableFte: 1 }).outgoing <= 3);
});

test('65 Registry-IDs, stabile Einheiten und Layoutvalidierung einschließlich Rückfall', async () => {
  assert.equal(Object.keys(registry).length, 65);
  for (const [id, widget] of Object.entries(registry)) {
    assert.equal(widget.metricRef, id);
    assert.ok(kpis[id] || availability(id), id);
  }
  for (const layout of Object.values(standardLayouts)) checkedLayout(layout);
  assert.throws(() => checkedLayout([
    { widgetId: 'KA-W001', x: 0, y: 0, w: 4, h: 2 },
    { widgetId: 'KA-W002', x: 3, y: 0, w: 4, h: 2 },
  ]), /Überschneidung/);
  const files = new Map();
  const folder = { async read(name) { return files.get(name); }, async names() { return [...files.keys()]; },
    async create(name, text) { assert.ok(!files.has(name)); files.set(name, text); } };
  const parts = await Promise.all(p4.map(parsed));
  const { report } = consume(kpiSession(), parts).finish();
  const layout = { revision: 1, boards: { overview: [{ widgetId: 'KA-W020', x: 0, y: 0, w: 4, h: 2 }] } };
  const audit = calculate(parts, '2028-01');
  const first = await publish(folder, makeDraft(audit, 'wide', report, layout));
  const next = await publish(folder, makeDraft(audit, 'wide', report, { revision: 2, boards: {} }));
  assert.equal((await releases(folder)).versions[0].design.revision, next.design.revision);
  const rollback = await publish(folder, makeDraft(audit, 'wide', report, first.design), false, first.id);
  assert.equal(rollback.generation, 3);
  assert.deepEqual(rollback.design, layout);
  assert.throws(() => checkedDraft({ ...makeDraft(audit, 'wide', report, layout), privateData: 'SYN' }), /keinen gültigen/);
});

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = path => require('../dist/ka/test/' + path + '.cjs');
const { publish, releases, makeDraft, checkedDraft } = core('publication');
const { parseCSV } = core('schema');
const { checkedReport, kpiSession, pointsFor, kpis } = core('kpi');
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
  assert.equal(Object.keys(registry).filter(id => id.startsWith('KA-W')).length, 65);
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

test('Kalenderfilter schneiden Datumsgrenzen inklusive ISO-Woche 53 und Schaltjahr', () => {
  const { calendarRange } = core('calendar-filter');
  assert.deepEqual(calendarRange('', '', '2021', '', '2020-W53'), { start: '2021-01-01', end: '2021-01-03' });
  assert.equal(calendarRange('', '', '', '', '2021-W53'), null);
  assert.deepEqual(calendarRange('', '', '2028', '2028-02', ''), { start: '2028-02-01', end: '2028-02-29' });
  assert.deepEqual(calendarRange('2028-03-01', '', '2028', '2028-02', ''), { start: '2028-03-01', end: '2028-02-29' });
});

test('Wochen- und Jahresoutput entdoppeln Verträge und berechnen Latenz aus derselben Population', () => {
  const { outputPeriods } = core('output');
  const template = { knownAt: '2021-01-06', booked: true, invoiceType: 1, facets: [['company', 'a']], originalLag: null };
  const make = (date, bis, contract, props = {}) => ({ ...template, date, bis, contract, ...props });
  const result = outputPeriods([
    make('2020-12-29', '2020-12-28', 'SYN-A'),
    make('2021-01-01', '2020-11-30', 'SYN-A'),
    make('2021-01-02', '2020-10-01', 'SYN-B'),
    make('2021-01-02', null, null, { facets: [] }),
    make('2021-01-03', '2021-01-04', 'SYN-C', { originalLag: 3 }),
    make('2021-01-04', '2021-01-02', 'SYN-A'),
    make('2021-01-10', '2021-01-01', 'SYN-FUTURE'),
    make('2021-01-03', '2021-01-01', 'SYN-UNBOOKED', { booked: false }),
  ], '2021-01-08');
  const first = result.outputWeek[0];
  assert.equal(first.date, '2020-12-28');
  assert.deepEqual([first.values.issued, first.values.contracts, first.values.withoutContract,
    first.values.validLag, first.values.invalidLag, first.values.negativeLag, first.values.lagMismatch], [5, 3, 1, 3, 2, 1, 1]);
  assert.deepEqual([first.values.median, first.values.mean, first.values.over30, first.values.over60, first.values.over90],
    [32, 42, 2, 1, 1]);
  assert.equal(first.values.m_company_a_issued, 4);
  const year = result.outputYear.find(point => point.date === '2021-01-01');
  assert.equal(year.values.contracts, 3);
  assert.equal(year.values.median, 32);
  assert.equal(year.values.windowEnd, 20210108);
  const report = { version: 1, series: result };
  assert.equal(pointsFor(report, kpis['KA-Q-OUTPUT-LAG-WEEKS'], '2021-01-01', '2021-01-08').length, 1);
  assert.equal(pointsFor(report, kpis['KA-Q-OUTPUT-LAG-WEEKS'], '2020-12-28', '2021-01-03')[0].values.contracts, 3);
  assert.doesNotMatch(JSON.stringify(result), /SYN-/);
});

test('Betragsdefinition veröffentlicht exakte Cent nur nach Fachfreigabe und lässt abweichende Vorzeichen offen', async () => {
  const { minorUnits, amountFor, financeSettings, saveFinance } = core('finance');
  const { outputPeriods } = core('output');
  const { euroCents } = core('locale');
  const files = new Map();
  const folder = { async read(name) { return files.get(name); }, async names() { return [...files.keys()]; },
    async create(name, text) { assert.ok(!files.has(name)); files.set(name, text); } };
  const draft = { version: 1, status: 'draft', currency: 'EUR', basis: 'GESAMTRECHNUNG', receivable: 'FORDERUNG_SYN',
    credit: 'CREDIT_SYN', receivableSign: 'positive', creditSign: 'negative', includeZero: false };
  const initial = await saveFinance(folder, draft, []);
  assert.equal((await financeSettings(folder)).approved, undefined);
  assert.equal(amountFor(draft, 'CREDIT_SYN', '-0.10').state, 'pending');
  assert.equal(minorUnits('1.234'), null);
  assert.equal(minorUnits('1.230000000000'), 123n);
  assert.equal(minorUnits('-1234567890123456.10'), -123456789012345610n);
  const updated = await saveFinance(folder, { ...draft, status: 'approved' }, initial.names);
  const invoice = { date: '2021-01-03', knownAt: '2021-01-06', booked: true, invoiceType: 1, facets: [],
    originalLag: null, bis: null, contract: null };
  const rows = [['FORDERUNG_SYN', '0.20'], ['CREDIT_SYN', '-0.10'], ['CREDIT_SYN', '0.10'], ['CREDIT_SYN', null],
    ['STORNO_SYN', '-0.12'], ['FORDERUNG_SYN', '0.00'], ['FORDERUNG_SYN', '0.021']].map(([label, amount]) =>
    ({ ...invoice, financial: amountFor(updated.approved, label, amount) }));
  assert.equal(outputPeriods(rows, '2021-01-08').outputYear[0].values.volumeCents, undefined);
  const result = outputPeriods(rows, '2021-01-08', true).outputYear[0].values;
  assert.deepEqual([result.receivableCents, result.creditCents, result.volumeCents, result.financeCount, result.averageCents,
    result.excluded, result.unclassified], [20, 10, 30, 2, 15, 4, 1]);
  assert.match(euroCents(result.volumeCents), /^0,30\s€$/);
  assert.match(euroCents(Number.MAX_SAFE_INTEGER), /^90\.071\.992\.547\.409,91\s€$/);
  assert.doesNotMatch(JSON.stringify(result), /SYN/);
  const withdrawn = await saveFinance(folder, { ...draft, status: 'withdrawn' }, updated.names);
  assert.equal(withdrawn.approved, undefined);
  await assert.rejects(saveFinance(folder, draft, initial.names), /geändert/);
});

test('KA_003 trennt eindeutige Verträge, Sperren, Fristnenner und nicht vergleichbare Zeiträume', async () => {
  const part = p4.find(item => item[0] === 'KA_003');
  const template = part[2][0];
  const rows = [
    { ...template, AbrechnungID: 'SYN-001', VertragID: 'SYN-A', 'Überfällig Am': '05.01.2028', Abrechnungssperre: 'Ja' },
    { ...template, AbrechnungID: 'SYN-002', VertragID: 'SYN-A', 'Überfällig Am': '08.01.2028', Abrechnungssperre: 'Nein' },
    { ...template, AbrechnungID: 'SYN-003', VertragID: 'SYN-B', 'Überfällig Am': '11.01.2028' },
    { ...template, AbrechnungID: 'SYN-004', VertragID: '', 'Überfällig Am': '' },
  ];
  const mappings = [{ kind: 'KA_003', dimension: 'company', raw: template.Gesellschaft, code: 'a' }];
  const latest = await parsed(['KA_003', '2028-01-10', rows]);
  const { report } = consume(kpiSession({}, { mappings }), [latest]).finish();
  const values = report.series.backlog[0].values;
  assert.deepEqual([values.stock, values.contracts, values.missingContract, values.lock1, values.overdueCases,
    values.overdueMean, values.overdue0, values.overdue5], [4, 2, 1, 1, 2, 3.5, 1, 1]);
  assert.equal(values.m_company_a_overdueMean, 3.5);
  assert.equal(values.plan_202610, 4);
  assert.equal(values.planUnknown, 0);
  assert.throws(() => checkedReport({ version: 1, series: { backlog: [{ date: '2028-01-10', values: { plan_202610: -1 } }] } }), /ungültiges Aggregatformat/);
  assert.throws(() => checkedReport({ version: 1, series: { backlog: [{ date: '2028-01-10', values: { plan_202613: 1 } }] } }), /ungültiges Aggregatformat/);
  assert.equal(pointsFor(report, kpis['KA-Q-BACKLOG-OVERDUE'], '2028-02-01', '2028-02-28', undefined, undefined, true).length, 0);
});

test('KA_006 Statuswechsel verändert bei derselben Rechnungs-ID die Statusgruppe ohne neuen Bestand', async () => {
  const base = p4.find(item => item[0] === 'KA_006')[2];
  const pending = 'für Buchung';
  const failed = 'Buchungsdaten fehlerhaft';
  const first = await parsed(['KA_006', '2028-02-01', [{ ...base[0], RECHNUNGSSTATUS: pending }]]);
  const second = await parsed(['KA_006', '2028-02-15', [{ ...base[0], RECHNUNGSSTATUS: failed }]]);
  const { report } = consume(kpiSession(), [first, second]).finish();
  const record = report.series.booking.at(-1).values;
  assert.deepEqual([record.stock, record.contracts, record.incoming, record.outgoing, record.interval], [1, 1, 0, 0, 14]);
  assert.deepEqual([record.statusGroup5before, record.statusGroup5shiftOut, record.statusGroup5after], [1, 1, 0]);
  assert.deepEqual([record.statusGroup1before, record.statusGroup1shiftIn, record.statusGroup1incoming, record.statusGroup1after], [0, 1, 0, 1]);
});

test('Fehlerklassen bilanzieren Wechsel über bestätigte Zuordnung und veröffentlichen keine Quelltexte', async () => {
  const part = p4.find(item => item[0] === 'KA_003');
  const template = part[2][0];
  const make = (id, reason, contract = 'SYN-SECRET-ID') =>
    ({ ...template, AbrechnungID: id, Fehlergrund: reason, VertragID: contract, Abrechnungsdatum: '31.01.2028' });
  const first = await parsed(['KA_003', '2028-02-01', [make('SYN-A', 'PRIVAT-1'), make('SYN-B', '')]]);
  const next = await parsed(['KA_003', '2028-02-08', [make('SYN-A', 'PRIVAT-2'), make('SYN-C', 'PRIVAT-2')]]);
  const mappings = [{ kind: 'KA_003', dimension: 'error', raw: 'PRIVAT-1', code: 'a' },
    { kind: 'KA_003', dimension: 'error', raw: 'PRIVAT-2', code: 'b' }];
  const { report } = consume(kpiSession({}, { mappings }), [first, next]).finish();
  const values = report.series.backlog.at(-1).values;
  assert.deepEqual([values.errorClass_a_before, values.errorClass_a_shiftOut, values.errorClass_a_after], [1, 1, 0]);
  assert.deepEqual([values.errorClass_b_before, values.errorClass_b_shiftIn, values.errorClass_b_incoming,
    values.errorClass_b_after, values.errorClass_b_contracts, values.errorClass_b_share, values.errorClass_b_ageMean],
  [0, 1, 1, 2, 1, 100, 8]);
  assert.doesNotMatch(JSON.stringify(report), /PRIVAT-|SYN-SECRET-ID/);
});

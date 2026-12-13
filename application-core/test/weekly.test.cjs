'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const out = dir => require('../dist/ka/test/' + dir + '.cjs');
const { KaLedger, encodePartition } = out('ledger');
const { parseCSV, identity } = out('schema');
const { runWeek, checkedBalances, defaultWeekPolicy, latestRun } = out('weekly');
const { kpiSession } = out('kpi');
const { calculate } = out('analysis');
const { releases } = out('publication');
const { fullBackup, fullRestore } = out('full-backup');
const { initPilot } = out('profiles');
const { groups } = require('../scripts/fixtures-weekly.cjs');

test('Paketgrößenprüfung zählt Quotes, Steuerzeichen und Unicode-Grenzen ohne zweite Vollserialisierung', () => {
  const { fitsViewPackage } = out('publication');
  const marker = { id:'a'.repeat(32), generation:1, sha256:'b'.repeat(64) };
  const payloads = ['', 'ä"\\\r\n', 'x'.repeat(65_535) + '😀\u0000' + '\ud800'];
  for (const payload of payloads) {
    const size = Buffer.byteLength(JSON.stringify({format:'ewd-ka-view-package-1', marker, payload}));
    assert.equal(fitsViewPackage(payload,marker,size),true);
    assert.equal(fitsViewPackage(payload,marker,size-1),false);
  }
});

const memory = (options = {}) => {
  const files = new Map();
  return { files, async names() { return [...files.keys()]; },
    async read(name) { if (!files.has(name)) throw new Error('Datei fehlt'); return files.get(name); },
    async create(name, text) {
      if (files.has(name)) throw new Error('Datei vorhanden');
      if (options.beforeWrite) await options.beforeWrite(name, text, files);
      files.set(name, text);
    } };
};

test('Nur ein leerer privater Abschnitt lässt sich aus identischen geprüften Bytes fortsetzen', async () => {
  const { createHash } = require('node:crypto');
  const workspace = memory();
  const text = '{"synthetic":true}';
  const payloadHash = createHash('sha256').update(text).digest('hex');
  const key = 'ka-part-' + payloadHash + '.json';
  workspace.completeEmpty = async (name, value) => {
    assert.equal(workspace.files.get(name),'');
    workspace.files.set(name,value);
  };
  const segment = {payloadHash,storedBytes:Buffer.byteLength(text),rows:1};
  workspace.files.set(key,'');
  const ledger = await new KaLedger(workspace).open();
  await ledger.stage(text,segment);
  assert.equal(workspace.files.get(key),text);
  workspace.files.set(key,'verändert');
  await assert.rejects(ledger.stage(text,segment),/vorhandene Partition/);
  assert.equal(workspace.files.get(key),'verändert');
});

test('Leerer Registerbeleg benötigt die geprüfte Vorbereitung für denselben Commit', async () => {
  const { txPattern, txPreparedPattern } = out('ledger');
  const workspace = memory({beforeWrite(name, _text, files) {
    if (txPattern.test(name)) {
      files.set(name,'');
      throw new Error('simulierter Prozessabbruch');
    }
  }});
  const [filename,text] = groups[0][0];
  const parsed = await parseCSV(filename,Buffer.from(text));
  await assert.rejects((await new KaLedger(workspace).open()).import(parsed,false),/Prozessabbruch/);
  const reopened = await new KaLedger(workspace).open();
  reopened.assertReadableHistory();
  assert.equal(reopened.entries.length,1);
  const [marker] = [...workspace.files.keys()].filter(name=>txPattern.test(name));
  const [prepared] = [...workspace.files.keys()].filter(name=>txPreparedPattern.test(name));
  const backup = memory(), restored = memory();
  await fullBackup(workspace,undefined,backup,'0.5.2');
  await fullRestore(backup,restored);
  assert.deepEqual((await new KaLedger(restored).open()).entries,reopened.entries);
  const preparedText = workspace.files.get(prepared);
  workspace.files.set(prepared,'');
  const damaged = await new KaLedger(workspace).open();
  assert.throws(() => damaged.assertReadableHistory(),/unvollständig/);
  assert.equal(damaged.entries.length,0);
  assert.equal(workspace.files.get(marker),'');
  assert.equal(restored.files.get(prepared),preparedText);
});

test('Leere Lauf- und Phasenbelege erhalten die zuletzt bestätigte Phase und lassen sich sichern', async () => {
  const { interruptedWeek } = out('weekly');
  const { seal } = out('ledger');
  const state = await setup();
  const first = await state.run(groups[0]);
  const stamp = Date.now()+1000, id = 'a'.repeat(32);
  const prefix = 'ka-week-checkpoint-' + stamp + '-' + id;
  const blankRun = 'ka-week-run-' + stamp + '-' + id + '.json';
  await state.workspace.create(prefix+'-2.json',await seal({format:1,id,started:new Date(stamp).toISOString(),stage:2,entries:4,previous:first.released}));
  await state.workspace.create(prefix+'-3.json','');
  await state.workspace.create(blankRun,'');
  assert.equal((await latestRun(state.workspace)).id,first.id);
  assert.equal((await interruptedWeek(state.workspace,first)).phase,'Archivprüfung');
  const backup = memory(), restored = memory();
  await fullBackup(state.workspace,undefined,backup,'0.5.2');
  await fullRestore(backup,restored);
  assert.equal(restored.files.get(prefix+'-3.json'),'');
  assert.equal(restored.files.get(blankRun),'');
  assert.equal((await interruptedWeek(restored,first)).stage,2);
});

const source = entries => entries.map(([name, text]) => ({
  file: new File([text], name, { lastModified: 1 }),
  async reread() { return new File([text], name, { lastModified: 1 }); },
}));
async function setup(options = {}) {
  const workspace = memory(), results = memory(options), ledger = await new KaLedger(workspace).open();
  const controller = new AbortController();
  const api = { workspace, results, ledger, scope: null, policy: defaultWeekPolicy, layout: 'wide', design: { revision: 0, boards: {} }, staffPlans: [],
    signal: controller.signal, progress() {}, async assertConfiguration() {},
    async parse(file, progress) {
      const parsed = await parseCSV(file.name, await file.arrayBuffer(), progress);
      return { parsed, payload: await encodePartition(parsed.partition) };
    },
    async analyze(cutoff) {
      const parts = [];
      for (const entry of this.ledger.active()) parts.push(await this.ledger.load(entry));
      const session = kpiSession({}, { asOf: cutoff });
      const byDay = new Map();
      for (const part of parts) {
        const row = byDay.get(part.execution) ?? [];
        row.push(part);
        byDay.set(part.execution, row);
      }
      for (const group of byDay.values()) session.add(group);
      return { audit: calculate(parts, cutoff.slice(0, 7)), kpi: session.finish() };
    },
  };
  return { ...api, controller, run: (entries, props = {}) => runWeek({ ...api, files: source(entries), ...props }) };
}

test('Erstimport, automatische Folgewoche und unveränderte Wiederholung behalten alle Stände', async t => {
  const state = await setup();
  const history = groups.slice(0, -1).flat();
  const start = await state.run(history);
  assert.equal(start.status, 'WARN', start.notes.join(' '));
  assert.equal(start.released, 1);
  assert.equal(state.ledger.entries.length, 48);
  assert.ok(!(await state.workspace.names()).some(name => name.startsWith("ka-draft-")));
  const next = await state.run([...history, ...groups.at(-1)]);
  assert.equal(next.released, 2, next.notes.join(' '));
  assert.equal(next.outside, 0);
  assert.equal(next.checkedKpis >= 40, true);
  assert.equal(next.batch.results.length, 52);
  const repeated = await state.run(groups.at(-1));
  assert.equal(repeated.released, 2, repeated.notes.join(' '));
  assert.equal((await releases(state.results)).versions.length, 2);
  assert.equal((await latestRun(state.workspace)).released, 2);
  assert.equal(state.ledger.entries.length, 52);
  const archive = memory(), restored = memory(), results = memory();
  await fullBackup(state.workspace, state.results, archive, '0.4.1');
  await fullRestore(archive, restored, results);
  assert.equal((await latestRun(restored)).released, 2);
  assert.equal((await releases(results)).versions.length, 2);
  t.diagnostic(JSON.stringify({ initialMs: start.ms, followingMs: next.ms, repeatMs: repeated.ms, files: state.ledger.entries.length,
    originalBytes: state.ledger.entries.reduce((sum, entry) => sum + entry.bytes, 0), steps: next.steps }));
});

test('Unabhängige Quellen werden trotz fehlerhafter oder ungeklärter Dateien freigegeben', async () => {
  const state = await setup();
  assert.equal((await state.run(groups[0])).released, 1);
  const partial = await state.run(groups[1].slice(0, 3));
  assert.equal(partial.status, 'WARN');
  assert.match(partial.notes.join(' '), /KA_006/);
  assert.equal(partial.released, 2);
  assert.equal(state.ledger.entries.length, 7);
  const invalidWeek = await state.run(groups[1].map(([file, text], i) => {
    if (i !== 0) return [file, text];
    const lines = text.split('\n');
    return [file, [lines[0], lines[1].replace(/^([^;]*;[^;]*;)\d+;/, (_match, prefix) => prefix + '99;'), ...lines.slice(2)].join('\n')];
  }));
  assert.match(invalidWeek.notes.join(' '), /ISO-Jahr oder Kalenderwoche/);
  assert.equal(invalidWeek.released, 3);
  const corrupt = await state.run(groups[2].map(([file, text], i) => [file, i === 1 ? 'DEFECT' : text]));
  assert.equal(corrupt.status, 'WARN');
  assert.equal(corrupt.released, 4);
  const [previous] = (await releases(state.results)).versions;
  assert.equal(previous.weekly.sources.KA_003, groups[1][1][0].slice(-14, -4));
  const retry = await state.run(groups[2]);
  assert.equal(retry.released, 5, retry.notes.join(' '));
  const substitution = groups[2].map(([file, text], index) => [file, index === 1 ? text.replace('SYN-FS', 'SYN-ÄNDERUNG') : text]);
  const conflict = await state.run(substitution);
  assert.equal(conflict.status, 'WARN');
  assert.match(conflict.notes.join(' '), /anderer Stand/);
  assert.equal((await releases(state.results)).versions.length, 5);
});

test('Ändernde Quelle bleibt zurück; Abbruch, Profilwechsel und manipulierter Marker blockieren die Freigabe', async () => {
  const state = await setup();
  const files = source(groups[0]);
  files[0].reread = () => Promise.resolve(new File(['SYN'], files[0].file.name, { lastModified: 1 }));
  const changed = await state.run([], { files });
  assert.equal(changed.status, 'WARN');
  assert.equal(changed.released, 1);
  assert.equal(changed.sources.KA_001, undefined);
  assert.equal(state.ledger.entries.length, 3);
  assert.match(changed.notes.join(' '), /verändert/);
  for (const stopAt of [1, 2, 3, 4, 5]) {
    const target = await setup();
    const aborted = await target.run(groups[0], { progress(_phase, stage) { if (stage === stopAt) target.controller.abort(); } });
    assert.equal(aborted.status, 'BLOCK');
    assert.equal((await releases(target.results)).versions.length, 0);
  }
  const rejected = await setup();
  const scope = await initPilot(rejected.workspace);
  assert.equal((await rejected.run(groups[0], { scope })).status, 'BLOCK');
  await initPilot(rejected.results, scope.id);
  const pilot = await rejected.run(groups[0], { scope });
  assert.equal(pilot.released, 1, pilot.notes.join(' '));
  assert.equal((await releases(rejected.results)).versions[0].pilot, true);
  const marker = [...rejected.results.files.keys()].find(name => name.endsWith('.ok.json'));
  rejected.results.files.set(marker, 'unvollständig');
  assert.equal((await rejected.run(groups[1], { scope })).status, 'BLOCK');
});

test('Speicherfehler zwischen Ergebnisdatei und Marker erlaubt sicheren Wiederanlauf', async () => {
  let stop = false;
  const state = await setup({ beforeWrite(name) { if (stop && name.endsWith('.ok.json')) throw new Error('Simulierte Unterbrechung'); } });
  assert.equal((await state.run(groups[0])).released, 1);
  stop = true;
  const failed = await state.run(groups[1]);
  assert.equal(failed.status, 'BLOCK');
  assert.equal((await releases(state.results)).versions[0].generation, 1);
  stop = false;
  assert.ok(failed.records.some(file => file.publication === 'Gespeichert · Freigabe offen'));
  const reopened = await new KaLedger(state.workspace).open();
  const resumed = await state.run([], { ledger: reopened });
  assert.equal(resumed.released, 2, resumed.notes.join(' '));
  assert.equal((await state.run([], { ledger: reopened })).released, 2);
  assert.deepEqual((await releases(state.results)).versions.map(version => version.generation), [2, 1]);
});

test('Widersprüchliche Bilanz und zwischenzeitlich geänderte Konfiguration sperren Routinefreigabe', async () => {
  const state = await setup();
  const failure = await state.run(groups.slice(0, 2).flat(), { async analyze(cutoff) {
    const result = await state.analyze(cutoff);
    result.kpi.report.series.backlog.at(-1).values.incoming = 100000;
    return result;
  } });
  assert.match(failure.notes.join(' '), /bilanz/i);
  assert.equal((await releases(state.results)).versions.length, 0);
  const failedConfig = await state.run(groups[1], { async assertConfiguration() { throw new Error('Konfiguration geändert'); } });
  assert.match(failedConfig.notes.join(' '), /Konfiguration/);
  assert.equal((await releases(state.results)).versions.length, 0);
});

test('Freigegebene Einzelaggregate, Grenzen und importübergreifende Schlüssel', async () => {
  const { values, csv, name } = require('../scripts/fixtures-ka.cjs');
  const { orderRelation, removedBookings } = out('relations');
  const { invoiceRegister, bookedTransitions } = out('output');
  const { pointsFor, kpis } = out('kpi');
  const make = async (kind, day, rows) => (await parseCSV(name(kind, day), new TextEncoder().encode(csv(kind, rows)).buffer)).partition;
  const [a, b, d] = ['2028-01-03', '2028-01-10', '2028-01-17'];
  const booking = (id, order, contract, extra = {}) => values.invoice(id, order, contract, '10.01.2028', {
    RECHNUNGSSTATUS: 'Buchungsdaten fehlerhaft', FEHLERGRUND: 'SYN-PRIVAT', EXPORT_TYP: 'DELTA', ...extra });
  const ka003 = await make('KA_003', a, [values.order('SYN-A1', 'SYN-V1'), values.order('SYN-A2', 'SYN-V2')]);
  const ka006 = await make('KA_006', a, [
    booking('SYN-R1', 'SYN-A1', 'SYN-V1'), booking('SYN-R2', 'SYN-A1', 'SYN-FALSCH'),
    booking('SYN-R3', 'SYN-A9', ''), booking('SYN-R4', '', 'SYN-V4'),
  ]);
  assert.deepEqual(orderRelation(ka003, ka006), { orders: 2, bookingOrders: 2, intersection: 1, union: 3,
    withoutOrder: 1, onlyOrders: 1, onlyBookings: 1, qualified: 1, conflicts: 1, missingContract: 0, multiple: 1 });
  const out1 = await make('KA_001', b, [
    booking('SYN-R1', 'SYN-A1', 'SYN-V1', { RECHNUNGSSTATUS: 'Gebucht', VERTRAGSART: 'SYN-VERTRAULICH' }),
    booking('SYN-R2', 'SYN-A1', 'SYN-V1', { RECHNUNGSSTATUS: 'Gebucht' }),
    booking('SYN-R3', 'SYN-A9', 'SYN-V9', { RECHNUNGSSTATUS: 'Gebucht' }),
  ]);
  const out2 = await make('KA_001', d, [booking('SYN-R4', 'SYN-A2', 'SYN-V4', { RECHNUNGSSTATUS: 'Gebucht' })]);
  const now = await make('KA_006', b, [booking('SYN-N', 'SYN-A1', 'SYN-V1')]);
  const register = invoiceRegister();
  register.add(out1);
  register.add(out2);
  assert.deepEqual(bookedTransitions(register.rows(), removedBookings(ka006, now), a, b), {
    removed: 4, confirmed: 1, other: 3, contradictions: 1, missingContext: 1, outsideWindow: 1,
  });
  const session = kpiSession({}, { mappings: [{ kind: 'KA_001', dimension: 'sector', raw: 'SYN-VERTRAULICH', code: 'strom' }] });
  session.add([ka003, ka006]);
  session.add([out1, now]);
  const { report } = session.finish();
  assert.equal(pointsFor(report, kpis['KA-W001'])[0].values.issued, 3);
  assert.equal(pointsFor(report, kpis['KA-W001'], '', '', undefined, { dimension: 'sector', code: 'strom' })[0].values.issued, 1);
  assert.deepEqual(pointsFor(report, kpis['KA-W065'], '', '', undefined, { dimension: 'sector', code: 'strom' }), []);
  assert.doesNotMatch(JSON.stringify(report), /SYN-VERTRAULICH|SYN-PRIVAT/);
  const local = await setup();
  const limit = { ...defaultWeekPolicy, limits: Object.fromEntries(
    Object.keys(defaultWeekPolicy.deliveries).map(kind => [kind, { minimum: kind === 'KA_001' ? 100 : null, maximum: null }])) };
  const failed = await local.run(groups[0], { policy: limit });
  assert.equal(failed.status, 'WARN');
  assert.equal(failed.released, 1);
  assert.equal(failed.sources.KA_001, undefined);
  assert.match(failed.notes.join(' '), /Zeilengrenzen/);
});

test('Archivierte Eingänge sind bytegleich und Auswertung und Wiederherstellung benötigen keine CSV', async () => {
  const { archiveIntake, archiveSlot } = out('intake-archive');
  const state = await setup();
  const physical = new Map(groups[0]);
  const archived = new Map();
  const files = [...physical].map(([name, text]) => ({
    ...source([[name, text]])[0],
    async remove() { assert.ok(physical.delete(name)); },
  }));
  const target = async segments => ({
    async inspect(name) { return archived.get([...segments, name].join('/')) ?? null; },
    async write(name, file) { archived.set([...segments, name].join('/'), file); },
  });
  const archive = (item, entry) => archiveIntake(item, entry, state.workspace, target, state.controller.signal, true);
  const started = await state.run([], { files, archive });
  assert.equal(started.released, 1, started.notes.join(' '));
  assert.deepEqual(started.archive.map(item => item.state), Array(4).fill('archived'));
  assert.equal(physical.size, 0);
  assert.equal(archived.size, 4);
  for (const [name, text] of groups[0]) {
    const file = archived.get([...archiveSlot(identity(name).execution), name].join('/'));
    assert.ok(file, name);
    assert.equal(await file.text(), text);
  }
  assert.equal((await state.workspace.names()).filter(name => /^ka-archive-/.test(name)).length, 8);
  const again = await state.run([], { archive });
  assert.equal(again.released, 1, again.notes.join(' '));
  assert.equal(again.checkedKpis, started.checkedKpis);
  const backup = memory(), restored = memory(), resultCopy = memory();
  await fullBackup(state.workspace, state.results, backup, '0.4.2');
  await fullRestore(backup, restored, resultCopy);
  assert.equal((await restored.names()).filter(name => /^ka-archive-/.test(name)).length, 8);
  assert.equal((await releases(resultCopy)).versions.length, 1);
});

test('Defekte Kopie, fehlende Freigabe und geänderte Quelle lassen den Eingang stehen', async () => {
  const { archiveIntake } = out('intake-archive');
  const state = await setup();
  const [[name, text]] = groups[0];
  const entry = await parseCSV(name, new TextEncoder().encode(text).buffer, () => {});
  const original = new File([text], name, { lastModified: 1 });
  const data = { kind: entry.partition.kind, execution: entry.partition.execution, bytes: original.size, hash: entry.hash };
  let reads = 0, removes = 0;
  const item = { file: original, async reread() { return ++reads >= 2 ? new File(['neu'], name, { lastModified: 2 }) : original; },
    async remove() { removes++; } };
  const existing = new File(['bestehender Export'], name);
  const map = new Map([[name, existing]]);
  let corrupt = true;
  const target = async () => ({
    async inspect(key) { return map.get(key) ?? null; },
    async write(key, file) { map.set(key, corrupt ? new File(['defekt'], key) : file); },
  });
  const run = allowed => archiveIntake(item, data, state.workspace, target, state.controller.signal, allowed);
  assert.match((await run(true)).detail, /Archivkopie/);
  corrupt = false;
  reads = 0;
  assert.equal((await run(false)).state, 'copy-only');
  reads = 0;
  assert.match((await run(true)).detail, /geändert/);
  assert.equal(removes, 0);
  assert.equal(map.get(name), existing);
});

test('Jeder Exporttyp kann aus leerem Bestand veröffentlicht werden; Archivierung und Wiederholung sind unabhängig', async () => {
  const { singles } = require('../scripts/fixtures-source-autonomy.cjs');
  const datasets = { KA_001: 'output', KA_003: 'backlog', KA_005: 'forecastStats', KA_006: 'booking' };
  for (const [name, bytes] of singles) {
    const state = await setup();
    const run = await state.run([[name, bytes]]);
    assert.equal(run.released, 1, run.notes.join(' '));
    const [release] = (await releases(state.results)).versions;
    const kind = name.slice(0, 6), day = name.slice(-14, -4);
    assert.deepEqual(release.weekly.sources, { [kind]: day });
    assert.deepEqual(release.weekly.coverage, { [kind]: { first: day, count: 1 } });
    assert.ok(release.kpi.series[datasets[kind]].length);
    assert.equal(release.kpi.series.orderLinks.length, 0);
    assert.equal(release.kpi.series.bookingLinks.length, 0);
    assert.equal((await state.run([[name, bytes]])).released, 1);
    assert.equal((await state.run([])).released, 1);
  }
});

test('Gemischte Stichtage, ältere Originale und unveränderte Bestandsbytes behalten ihre eigenen Tage', async () => {
  const { singles, mixed, malformed } = require('../scripts/fixtures-source-autonomy.cjs');
  const state = await setup();
  const first = await state.run(singles);
  assert.equal(first.released, 1, first.notes.join(' '));
  const next = await state.run([...mixed, malformed]);
  assert.equal(next.released, 2, next.notes.join(' '));
  const [released] = (await releases(state.results)).versions;
  assert.deepEqual(released.weekly.sources, { KA_001: '2028-01-10', KA_003: '2028-01-12', KA_005: '2028-01-17', KA_006: '2028-01-26' });
  assert.equal(released.weekly.coverage.KA_005.first, '2028-01-09');
  assert.equal(released.kpi.series.backlog.length, 2);
  assert.equal(released.kpi.series.backlog.at(-1).values.incoming, 0);
  assert.equal(released.kpi.series.backlog[0].values.plan_202801, 1);
  assert.equal(released.kpi.series.backlog[0].values.ageQuality, 1);
  assert.equal(released.kpi.series.booking[0].values.status8, 1);
  assert.equal(released.kpi.series.booking.at(-1).values.statusMove80, 1);
  assert.equal(released.kpi.series.booking.at(-1).values.statusGroup8shiftIn, 0);
  assert.equal(released.kpi.series.invoiceStats[0].date, '2028-01-10');
  assert.equal(released.kpi.series.invoiceStats[0].values.future, 1);
  assert.equal(released.kpi.series.invoiceStats[0].values.confirmedOutput, 3);
  assert.equal(next.batch.results.find(file => file.kind === 'KA_005').encoding, 'Windows-1252');
  assert.equal(next.batch.results.find(file => file.state === 'Fehler').execution, '2028-02-01');
});

test('Kodierung, unveränderte Hashes, Monatsklassen und Minutenpräzision sind nachvollziehbar', async () => {
  const { singles } = require('../scripts/fixtures-source-autonomy.cjs');
  const { cell, planMonth } = out('schema');
  const { schedule } = out('planning');
  const load = ([file, bytes]) => parseCSV(file, new Uint8Array(bytes).buffer);
  const [invoice, orders, plan, bookings] = await Promise.all(singles.map(load));
  assert.deepEqual([invoice.encoding, orders.encoding, plan.encoding, bookings.encoding],
    ['UTF-8', 'UTF-8 mit BOM', 'Windows-1252', 'UTF-8']);
  assert.equal(cell('KA_003', orders.partition.rows[0], 'Abrechnungsmonat'), '2028.01');
  assert.equal(planMonth('2028.01'), '2028-01');
  assert.equal(planMonth('2028.13'), null);
  assert.equal(cell('KA_003', orders.partition.rows[1], 'Überfällig in Monaten'), '3 - 6 Monate');
  assert.equal(cell('KA_006', bookings.partition.rows[0], 'ANGELEGTAM'), '2028-01-10T09:00');
  const original = singles[2];
  const utf8 = Buffer.from(original[1].toString('latin1'));
  assert.notEqual((await load([original[0], utf8])).hash, plan.hash);
  assert.deepEqual((await load([original[0], utf8])).partition, plan.partition);
  await assert.rejects(load([original[0], Buffer.concat([Buffer.from('\ufeff'), original[1]])]), /Codierung|codierung/);
  await assert.rejects(load([original[0], Buffer.concat([original[1], Buffer.from('Ü')])]), /gemischt/);
  await assert.rejects(load([original[0], Buffer.concat([original[1], Buffer.from([0x81])])]), /Steuer/);
  const calc = openEnd => schedule(plan.partition.rows, '2028-02-01', '2028-02-29', { openEnd });
  assert.equal(calc(false).terms.reduce((n, term) => n + term.weight, 0), 3);
  assert.equal(calc(true).terms.reduce((n, term) => n + term.weight, 0), 10);
  assert.equal(calc(true).infinite, 8);
  assert.equal(calc(true).terminations.size, 0);
});

test('Freigaben mit vollständigem altem Quellvertrag bleiben lesbar und die unveränderte Wiederholung hält die Version', async () => {
  const { checkedDraft, publish } = out('publication');
  const state = await setup();
  const outcome = await state.run(groups[0]);
  assert.equal(outcome.released, 1, outcome.notes.join(' '));
  const [fromNew] = (await releases(state.results)).versions;
  const { coverage, receipt, ...oldFields } = fromNew.weekly;
  const { month, rows, layout, design, kpi } = fromNew;
  const previous = memory();
  const legacy = checkedDraft({ month, rows, layout, design, kpi, weekly: { ...oldFields, rule: 1, program: '0.4.5' } });
  await publish(previous, legacy);
  assert.equal((await releases(previous)).versions[0].weekly.rule, 1);
  assert.equal((await state.run(groups[0], { results: previous })).released, 1);
  const tampered = { ...fromNew.weekly, coverage: { ...coverage, KA_003: { ...coverage.KA_003, count: 99 } } };
  assert.throws(() => checkedDraft({ month, rows, layout, design, kpi, weekly: tampered }), /Quellenabdeckung/);
});

test('Bestätigte positive Forderung und Guthaben bleiben disjunkt; späterer DELTA ersetzt den Rechnungsdatensatz', async () => {
  const { singles, mixed } = require('../scripts/fixtures-source-autonomy.cjs');
  const state = await setup();
  const base = singles.find(([name]) => name.startsWith('KA_001'));
  const delta = mixed.find(([name]) => name.startsWith('KA_001'));
  const { kpiSession } = out('kpi');
  const finance = { status: 'approved', basis: 'GESAMTRECHNUNG', currency: 'EUR', receivable: 'Forderung', credit: 'Guthaben',
    receivableSign: 'positive', creditSign: 'positive', includeZero: false, version: 1 };
  const analyze = async cutoff => {
    const session = kpiSession({}, { finance, asOf: cutoff });
    for (const entry of state.ledger.active()) session.add([await state.ledger.load(entry)]);
    const { audit } = await state.analyze(cutoff);
    return { audit, kpi: session.finish() };
  };
  assert.equal((await state.run([base, delta], { analyze })).released, 1);
  const [release] = (await releases(state.results)).versions;
  const { values } = release.kpi.series.outputYear[0];
  assert.deepEqual([values.issued, values.receivableCents, values.creditCents, values.unclassified], [3, 1600, 250, 1]);
  assert.equal(release.kpi.series.output.find(row => row.date === '2028-01-03').values.issued, 2);
  assert.equal(release.kpi.series.output.find(row => row.date === '2028-01-05').values.issued, 1);
});

test('REF65 kann aus leerem Bestand ohne Berechnung eines Fachreleases übernommen werden', async () => {
  const state = await setup();
  const { finalHeaders } = out('lw-structures');
  const headers = finalHeaders.REF_001;
  const text = headers.join(';') + '\n' + headers.map(header => header === 'ProzessStatus_ID' ? 'SYN-R1' : '').join(';') + '\n';
  const file = [['Prozess-Status_20261207_120000 (1).csv', text]];
  const options = { async analyze() { throw new Error('Fachberechnung ohne Fachbestand'); } };
  const first = await state.run(file, options);
  assert.equal(first.status, 'PASS', first.notes.join(' '));
  assert.equal(first.referenceOnly, true);
  assert.equal(first.released, null);
  const reopened = await new KaLedger(state.workspace).open();
  assert.equal(reopened.active().length, 1);
  assert.equal(reopened.active()[0].kind, 'REF_001');
  const repeat = await state.run(file, { ...options, ledger: reopened });
  assert.equal(repeat.records[0].state, 'Dublette');
  assert.equal((await releases(state.results)).versions.length, 0);
});

test('Drei BASE-Teile bleiben bis zur vollständigen Gruppe privat und aktivieren exakt eine deduplizierte Revision', async () => {
  const fs = require('node:fs/promises');
  const { join } = require('node:path');
  const { tmpdir } = require('node:os');
  const { scratch } = require('./fs-scratch.cjs');
  const { parseFile } = out('csv-stream');
  const { csv, row } = require('../scripts/fixtures-lw051.cjs');
  const target = await fs.mkdtemp(join(tmpdir(), 'ewd-base-parts-'));
  const state = await setup();
  const day = '2026-12-07';
  const file = (part, indexes, update) => [
    'LW_003_VERSORGERWECHSEL_BASE_' + day + '_PART0' + part + '_OF03.csv',
    csv('LW_003', indexes.map(index => ({ ...row('LW_003', index), ...update }))),
  ];
  try {
    let ledger = state.ledger;
    const run = (inputs, correction) => state.run(inputs, {
      ledger, scratch: scratch(target), correction,
      parse: (file, progress) => parseFile(file, (text, segment) => ledger.stage(text, segment), progress, undefined, scratch(target)),
    });
    const first = await run([file(3,[4,3]), file(1,[2,0])]);
    assert.equal(first.status, 'WARN', first.notes.join(' '));
    assert.deepEqual(ledger.active(), []);
    assert.deepEqual((await releases(state.results)).versions, []);
    const backup = memory();
    await fullBackup(state.workspace, undefined, backup, '0.5.1');
    const restored = memory();
    await fullRestore(backup, restored);
    assert.ok([...restored.files.keys()].some(name => name.startsWith('ka-basepart-')));
    ledger = await new KaLedger(state.workspace).open();
    const completed = await run([file(2,[1,2,4])]);
    assert.equal(completed.released, 1, completed.notes.join(' '));
    assert.equal(ledger.active()[0].rows, 5);
    assert.equal(ledger.active()[0].duplicates, 2);
    assert.equal(ledger.active()[0].baseGroup.parts.length, 3);

    const collision = file(2,[1,2,4], { SPARTE: 'Wärme' });
    assert.equal((await run([collision])).released, 1);
    assert.equal(ledger.active()[0].rows, 5);
    const previous = ledger.active()[0].id;
    const corrected = file(2,[1,2,4,5]);
    const [name, text] = corrected;
    const hash = require('node:crypto').createHash('sha256').update(text).digest('hex');
    const changed = await run([corrected], { name, hash, previous, kind:'LW_003', execution:day });
    assert.equal(changed.released, 2, changed.notes.join(' '));
    assert.equal(ledger.active()[0].rows, 6);
    assert.equal(ledger.entries.length, 2);
    assert.equal((await run([])).released, 2);
  } finally { await fs.rm(target, { recursive: true, force: true }); }
});

test('REF65 mit Uhrzeit wird eigenständig auf vorhandenen Fachständen importiert', async () => {
  const state = await setup();
  const first = await state.run(groups[0]);
  assert.equal(first.released, 1, first.notes.join(' '));
  const { finalHeaders } = out('lw-structures');
  const headers = finalHeaders.REF_001;
  const revision = (stamp, flag) => ['Prozess-Status_20261207_' + stamp + '.csv',
    headers.join(';') + '\n' + headers.map(header => header === 'ProzessStatus_ID' ? 'SYN-R1' : header === 'beendet' ? flag : '').join(';') + '\n'];
  const newest = revision('120000','True');
  const historical = revision('110000','False');
  const checked = await state.run([newest]);
  assert.equal(checked.referenceOnly, true);
  assert.equal(checked.released, null);
  const old = await state.run([historical]);
  assert.equal(old.referenceOnly, true);
  assert.equal(state.ledger.entries.filter(item => item.kind === 'REF_001').length, 2);
  const { activeReference } = out('lw-status-library');
  assert.equal(activeReference(state.ledger.entries).source.originalName, newest[0]);
  const conflict = await state.run([revision('120000','False')]);
  assert.equal(conflict.batch.results[0].state, 'Konflikt');
  assert.equal(activeReference(state.ledger.entries).source.originalName, newest[0]);
  assert.equal((await releases(state.results)).versions.length, 1);
});

test('Leerer Marker aus abgebrochenem Create/Write bleibt erhalten und sperrt den Wiederanlauf nicht', async () => {
  let interrupt = false;
  const state = await setup({ beforeWrite(name, _text, files) {
    if (interrupt && name.endsWith('.ok.json')) {
      files.set(name, '');
      throw new DOMException('Simulierter Abbruch nach Create','NotAllowedError');
    }
  } });
  assert.equal((await state.run(groups[0])).released, 1);
  interrupt = true;
  const failed = await state.run(groups[1]);
  assert.equal(failed.status, 'BLOCK');
  assert.equal((await releases(state.results)).incomplete, 1);
  const oldMarker = [...state.results.files].find(([name, text]) => name.endsWith('.ok.json') && text === '')[0];
  const ledger = await new KaLedger(state.workspace).open();
  interrupt = false;
  const resumed = await state.run([], { ledger });
  assert.equal(resumed.released, 3, resumed.notes.join(' '));
  assert.equal(state.results.files.get(oldMarker), '');
  assert.equal((await state.run([], { ledger })).released, 3);
  assert.deepEqual((await releases(state.results)).versions.map(version => version.generation), [3, 1]);
});

test('Ein Quellausfall in der Berechnung hält die frühere Quelle und bestätigt neue andere Eingänge', async () => {
  const state = await setup();
  const { csv, name, row } = require('../scripts/fixtures-lw051.cjs');
  const get = (kind, day, id) => [name(kind, day), csv(kind, [{ ...row(kind, 0), GPKUWECHSELID: id }])];
  const base = await state.run([get('LW_003','2026-11-16','SYN-OLD')]);
  assert.equal(base.released, 1, base.notes.join(' '));
  const result = await state.run([
    get('LW_003','2026-11-23','SYN-NEW'),
    get('LW_002','2026-11-23','SYN-VALID'),
  ], {
    async analyze(cutoff) {
      const current = await state.analyze(cutoff);
      delete current.kpi.report.lw.sources.LW_003;
      return { ...current, failedLw: ['LW_003'] };
    },
  });
  assert.equal(result.released, 2, result.notes.join(' '));
  assert.equal(result.records.find(file => file.name.startsWith('LW_003')).publication, 'Gespeichert · Freigabe offen');
  assert.equal(result.records.find(file => file.name.startsWith('LW_002')).publication, 'Version 2 bestätigt');
  const scan = await releases(state.results);
  assert.equal(scan.versions[0].lwStatus.LW_003,'stale');
  assert.deepEqual(scan.versions[0].kpi.lw.sources.LW_003, scan.versions[1].kpi.lw.sources.LW_003);
  assert.ok(scan.versions[0].kpi.lw.sources.LW_002);
});

test('Eine ausdrücklich geprüfte Quarantäne hält alle Dateien und bindet sich an den exakten Marker', async () => {
  const state = await setup();
  const { quarantineRelease, releaseIndex } = out('publication');
  assert.equal((await state.run(groups[0])).released, 1);
  const invalid = 'ka-view-0000002-' + 'a'.repeat(32) + '.ok.json';
  await state.results.create(invalid, 'synthetisch beschädigt');
  const inspection = await releaseIndex(state.results);
  assert.equal(inspection.rejected, 1);
  assert.equal((await state.run(groups[1])).status, 'BLOCK');
  await quarantineRelease(state.results, inspection.invalidMarkers[0]);
  assert.equal(state.results.files.get(invalid), 'synthetisch beschädigt');
  assert.equal((await releaseIndex(state.results)).quarantined, 1);
  assert.equal((await state.run(groups[1])).released, 3);
  state.results.files.set(invalid, 'geändert');
  const changed = await releaseIndex(state.results);
  assert.equal(changed.quarantined, 0);
  assert.equal(changed.rejected, 1);
  await assert.rejects(quarantineRelease(state.results, inspection.invalidMarkers[0]), /hat sich geändert/);
});

test('Beschädigter LW-Block bleibt im Ordner und ein neuer Marker nutzt die geprüfte Ersatzadresse', async () => {
  const { createHash } = require('node:crypto');
  const { makeDraft, publish, quarantineRelease, releaseIndex } = out('publication');
  const { copySlices, readSlices, sliceName } = out('lw-sliced-history');
  const { golden } = require('./lw052-kpi-fixture.cjs');
  const { cube, parts } = await golden();
  const source = cube.sources.LW_003, kind = 'LW_003';
  const { states, cohorts, ...metadata } = source;
  const body = JSON.stringify(source);
  const hash = createHash('sha256').update(body).digest('hex');
  const name = sliceName(hash), privateFolder = memory(), publicFolder = memory();
  const original = { source: kind, metadata, slices: [{ hash, bytes: Buffer.byteLength(body) }] };
  await privateFolder.create(name, body);
  const draft = makeDraft(calculate(parts, '2026-11'), 'wide');
  const protectedIndex=await copySlices(privateFolder, publicFolder, original),publicName=sliceName(protectedIndex.slices[0].hash),publicBody=publicFolder.files.get(publicName);
  await publish(publicFolder, { ...draft, slicedLw: [protectedIndex] });
  publicFolder.files.set(publicName, 'synthetisch beschädigt');
  const audit = await releaseIndex(publicFolder, undefined, true);
  assert.equal(audit.rejected, 1);
  await quarantineRelease(publicFolder, audit.invalidMarkers[0]);
  const replacement = await copySlices(privateFolder, publicFolder, original);
  assert.notEqual(replacement.slices[0].hash, protectedIndex.slices[0].hash);
  assert.equal(publicFolder.files.get(publicName), 'synthetisch beschädigt');
  const release = await publish(publicFolder, { ...draft, slicedLw: [replacement] });
  assert.equal(release.generation, 2);
  const projected=await Array.fromAsync(readSlices(publicFolder,replacement));assert.equal(projected[0].publicSummary.metrics['LW3-K01'],6);assert.deepEqual(projected[0].cohorts,[]);assert.deepEqual(projected[0].states,[]);
  assert.deepEqual(await copySlices(privateFolder, publicFolder, original), replacement);
  assert.equal((await releaseIndex(publicFolder)).quarantined, 1);
  publicFolder.files.set(publicName, publicBody);
  assert.deepEqual((await releaseIndex(publicFolder)).versions.map(item => item.generation), [2, 1]);
});

test('Falscher Stichtag, Schema und widersprüchliche Kernattribute halten die BASE-Gruppe bis zur Korrektur zurück', async () => {
  const fs = require('node:fs/promises');
  const { join } = require('node:path');
  const { tmpdir } = require('node:os');
  const { scratch } = require('./fs-scratch.cjs');
  const { parseFile } = out('csv-stream');
  const { csv, name, row } = require('../scripts/fixtures-lw051.cjs');
  const dir = await fs.mkdtemp(join(tmpdir(),'ewd-base-date-'));
  const state = await setup();
  const partName = (day,index) => 'LW_003_VERSORGERWECHSEL_BASE_' + day + '_PART0' + index + '_OF03.csv';
  const content = value => csv('LW_003',[row('LW_003',value)]);
  const run = (files, correction) => state.run(files, { scratch:scratch(dir), correction,
    parse:(file,progress) => parseFile(file,(text,segment)=>state.ledger.stage(text,segment),progress,undefined,scratch(dir)) });
  try {
    const invalid = await run([
      [partName('2026-12-07',1),content(0)],
      [partName('2026-12-07',2),'Kein gültiger Header\n'],
      [partName('2026-12-08',3),content(2)],
    ]);
    assert.ok(invalid.notes.some(note=>note.includes('Kopfzeile')));
    assert.equal(state.ledger.active().length,0);
    await run([[partName('2026-12-07',3),content(2)]]);
    assert.equal(state.ledger.active().length,0);
    const replacementName = partName('2026-12-07',2);
    const conflicting = csv('LW_003',[{ ...row('LW_003',0), SPARTE:'Gas' }]);
    const contradictory = await run([[replacementName,conflicting]]);
    assert.ok(contradictory.notes.some(note=>note.includes('Widersprüchliche Kernattribute')));
    assert.equal(state.ledger.active().length,0);
    assert.equal((await releases(state.results)).versions.length,0);

    const corrected = content(1);
    const hash = require('node:crypto').createHash('sha256').update(corrected).digest('hex');
    const complete = await run([[replacementName,corrected]], {
      name:replacementName, hash, previous:null, kind:'LW_003', execution:'2026-12-07',
    });
    assert.equal(complete.released,1,complete.notes.join(' '));
    assert.deepEqual(state.ledger.active().map(entry=>[entry.execution,entry.rows]),[['2026-12-07',3]]);
    assert.ok(complete.notes.some(note=>note.includes('2026-12-08') && note.includes('Fehlende')));

    const subsequent = await run([[name('LW_003','2026-12-09'),content(0)]]);
    assert.equal(subsequent.released,2,subsequent.notes.join(' '));
    const published = await releases(state.results);
    const latest = published.versions.find(version=>version.generation===subsequent.released).kpi.lw.sources.LW_003;
    assert.equal(latest.publicSummary.metrics['LW3-K01'],3);
    assert.deepEqual(latest.provenance.nominalDates,['2026-12-07','2026-12-09']);
    assert.equal((await run([])).released,2);

    const laterDay = '2026-12-10';
    const repeatedPart = await run([[partName(laterDay,2),corrected]]);
    assert.equal(repeatedPart.released,2);
    const later = await run([[partName(laterDay,3),content(2)],[partName(laterDay,1),content(0)]]);
    assert.equal(later.released,3,later.notes.join(' '));
    const latestAgain = (await releases(state.results)).versions.find(version=>version.generation===later.released).kpi.lw.sources.LW_003;
    assert.deepEqual(latestAgain.provenance.nominalDates,['2026-12-07','2026-12-09',laterDay]);
    assert.equal(latestAgain.publicSummary.metrics['LW3-K01'],3);
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
});

test('Explizite geprüfte Zuordnung anders datierter LW003-Originale behält Namen und Rohstichtage; gemeinsame BASE erst vollständig aktiv',async()=>{
 const fs=require('node:fs/promises'),{join}=require('node:path'),{tmpdir}=require('node:os'),{scratch}=require('./fs-scratch.cjs'),{parseFile}=out('csv-stream'),{saveAssignments,readAssignments}=out('base-assignment'),{csv,name,row}=require('../scripts/fixtures-lw051.cjs'),dir=await fs.mkdtemp(join(tmpdir(),'ewd-assigned-')),state=await setup();
 const files=['2026-12-01','2026-12-02','2026-12-03'].map((day,i)=>[name('LW_003',day,true),csv('LW_003',[row('LW_003',i),...(i===2?[row('LW_003',0)]:[])])]);
 const assignments=files.map(([name,body],i)=>({format:1,name,hash:require('node:crypto').createHash('sha256').update(body).digest('hex'),execution:'2026-12-07',part:i+1,total:3,reason:'Synthetisch lokal belegte gemeinsame BASE-Liefergrenze',at:'2026-12-07T10:00:00.000Z'}));
 const run=files=>state.run(files,{scratch:scratch(dir),parse:(file,progress)=>parseFile(file,(text,s)=>state.ledger.stage(text,s),progress,undefined,scratch(dir))});
 try{await saveAssignments(state.workspace,assignments);const partial=await run([files[2],files[0]]);assert.equal(partial.released,null);assert.equal(state.ledger.active().length,0);const complete=await run([files[1]]);assert.equal(complete.released,1,complete.notes.join(' '));const entry=state.ledger.active()[0];assert.equal(entry.execution,'2026-12-07');assert.equal(entry.rows,3);assert.equal(entry.source.originalName,null);assert.equal(entry.source.role,'BASE');assert.equal(entry.source.groupAssignment.reason,assignments[0].reason);assert.deepEqual((await readAssignments(state.workspace)).map(a=>a.name),files.map(f=>f[0]));assert.equal((await run(files)).released,1);const backup=memory();await out('full-backup').fullBackup(state.workspace,state.results,backup,'0.5.2');const restored=memory(),results=memory();await out('full-backup').fullRestore(backup,restored,results);assert.equal((await readAssignments(restored)).length,3);assert.equal((await new KaLedger(restored).open()).active()[0].rows,3);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('Übergroßer 0.5.2-Entwurf bleibt privat und ist bytegenau in geprüften Teilen wiederherstellbar', async()=>{
  const {createHash}=require('node:crypto');
  function blobs(folder) {
    folder.blob=async name=>{const value=folder.files.get(name);assert.ok(value instanceof Blob);return value;};
    folder.createBlob=folder.create;
    return folder;
  }
  const state=await setup();
  assert.equal((await state.run(groups[0])).released,1);
  const old='ka-draft-1796650000000-'+'a'.repeat(32)+'.json';
  const unit=Buffer.alloc(1024*1024,65),sha=createHash('sha256');
  const chunks=Array.from({length:239},()=>{sha.update(unit);return new Blob([unit]);});
  const original=new Blob(chunks),expected=sha.digest('hex');
  blobs(state.workspace).files.set(old,original);
  const backup=blobs(memory()), restored=blobs(memory());
  await fullBackup(state.workspace,undefined,backup,'0.5.3');
  const saved=[...backup.files.keys()].filter(name=>name.startsWith('workspace--'+old+'.block-'));
  assert.equal(saved.length,60);
  assert.ok(saved.every(key=>backup.files.get(key).size<=4*1024*1024));
  await fullRestore(backup,restored);
  const hash=createHash('sha256');
  for await(const part of restored.files.get(old).stream())hash.update(part);
  assert.equal(hash.digest('hex'),expected);
  backup.files.set(saved[0],new Blob([Buffer.alloc(4*1024*1024,66)]));
  const empty=blobs(memory());
  await assert.rejects(fullRestore(backup,empty),/Prüfsumme/);
  assert.equal(empty.files.size,0);
});

test('KA-Berechnungsfehler lässt geprüfte LW-Ergebnisse zur Freigabe zu', async () => {
  const state = await setup();
  const {csv, name, row} = require('../scripts/fixtures-lw051.cjs');
  const lw = [name('LW_003','2026-11-23'),csv('LW_003',[row('LW_003',0)])];
  const result = await state.run([...groups[0],lw],{
    async analyze(cutoff) {
      const session = kpiSession({}, {asOf:cutoff});
      const parts = [];
      for (const entry of state.ledger.active().filter(entry => entry.kind === 'LW_003')) {
        parts.push(await state.ledger.load(entry));
      }
      session.add(parts);
      if (!parts.some(part => part.execution === cutoff)) parts.push({kind:'LW_003',execution:cutoff,rows:[]});

      return {audit:calculate(parts,cutoff.slice(0,7)),kpi:session.finish(),kaFailure:'Synthetischer Analysefehler'};
    }
  });
  assert.equal(result.released,1,result.notes.join(' '));
  assert.deepEqual(Object.keys(result.sources),['LW_003']);
  assert.ok(result.records.filter(file => file.name.startsWith('KA_')).every(file => file.publication === 'Gespeichert · Freigabe offen'));
  const published = (await releases(state.results)).versions[0];
  assert.ok(published.kpi.lw.sources.LW_003);
  assert.ok(published.rows.every(row => row.totals.KA_001 === null));
});

test('Unabhängige KA001-Berechnung bleibt bei Fehler weiterer KA-Quellen veröffentlicht', async () => {
  const state = await setup();
  const {csv, name, row} = require('../scripts/fixtures-lw051.cjs');
  const lw = [name('LW_003','2026-11-23'),csv('LW_003',[row('LW_003',0)])];
  const result = await state.run([...groups[0],lw],{
    async analyze(cutoff) {
      const session=kpiSession({}, {asOf:cutoff});
      const parts=[];
      for(const entry of state.ledger.active().filter(entry=>entry.kind==='KA_001'||entry.kind==='LW_003'))
        parts.push(await state.ledger.load(entry));
      session.add(parts);
      return {audit:calculate(parts,cutoff.slice(0,7)),kpi:session.finish(),
        failedKa:{KA_003:'Synthetischer Quellenfehler',KA_005:'Synthetischer Quellenfehler',KA_006:'Synthetischer Quellenfehler'}};
    }
  });
  assert.equal(result.released,1,result.notes.join(' '));
  assert.ok(result.sources.KA_001);
  assert.equal(result.sources.KA_003,undefined);
  const published=(await releases(state.results)).versions[0];
  assert.deepEqual(published.kaStatus,{KA_003:'missing',KA_005:'missing',KA_006:'missing'});
  assert.ok(published.kpi.cube.sources.KA_001);
  assert.ok(published.kpi.lw.sources.LW_003);
  assert.ok(published.rows.every(row=>row.totals.KA_003===null));
});

test('Fehler der KA001-Quellberechnung hält unabhängige KA003- und LW-Ergebnisse nicht zurück', async () => {
  const state = await setup();
  const {csv,name,row}=require('../scripts/fixtures-lw051.cjs');
  const lw=[name('LW_003','2026-11-23'),csv('LW_003',[row('LW_003',0)])];
  const result=await state.run([...groups[0].filter(([filename])=>/^KA_00[13]_/.test(filename)),lw],{
    async analyze(cutoff){
      const session=kpiSession({}, {asOf:cutoff}),parts=[];
      for(const entry of state.ledger.active().filter(entry=>entry.kind==='KA_003'||entry.kind==='LW_003'))
        parts.push(await state.ledger.load(entry));
      session.add(parts);
      return {audit:calculate(parts,cutoff.slice(0,7)),kpi:session.finish(),invoiceStream:true,
        failedKa:{KA_001:'Synthetischer Quellenfehler'}};
    }
  });
  assert.equal(result.released,1,result.notes.join(' '));
  assert.ok(result.sources.KA_003);
  assert.equal(result.sources.KA_001,undefined);
  const published=(await releases(state.results)).versions[0];
  assert.equal(published.kaStatus.KA_001,'missing');
  assert.ok(published.kpi.cube.sources.KA_003);
  assert.ok(published.kpi.lw.sources.LW_003);
  assert.ok(published.rows.every(row=>row.totals.KA_001===null));
});

test('Fehlender KA-Ergebnisblock lässt LW frei und hält KA-Kennzahlen zurück', async () => {
  const state = await setup();
  const {csv, name, row} = require('../scripts/fixtures-lw051.cjs');
  const lw = [name('LW_003','2026-11-23'),csv('LW_003',[row('LW_003',0)])];
  const result = await state.run([...groups[0],lw], {
    async analyze(cutoff) {
      const current = await state.analyze(cutoff);
      const {stageCubeSource} = out('cube-blocks');
      const index = await stageCubeSource('KA_001',current.kpi.report.cube.sources.KA_001,state.workspace);
      current.kpi.report.cubeBlocks = {KA_001:index};
      const block = index.root.arrays.cells[0];
      assert.ok(block);
      const filename = [...state.workspace.files.keys()].find(name => name.includes(block.hash));
      assert.ok(filename);
      state.workspace.files.delete(filename);
      return current;
    }
  });
  assert.equal(result.released,1,result.notes.join(' '));
  assert.match(result.notes.join(' '),/KA-Ergebnisblöcke/);
  const published = (await releases(state.results)).versions[0];
  assert.ok(published.kpi.lw.sources.LW_003);
  assert.deepEqual(published.kpi.series,{});
  assert.ok(published.rows.every(row => row.totals.KA_001 === null));
});

test('Beschädigter segmentierter KA003-Block hält KA001 und LW quellenweise verfügbar', async () => {
  const state = await setup();
  const {csv, name, row} = require('../scripts/fixtures-lw051.cjs');
  const lw = [name('LW_003','2026-11-23'),csv('LW_003',[row('LW_003',0)])];
  const proof=[{date:'2028-01-03',values:{removed:1,confirmed:1,other:0,contradictions:0,missingContext:0,outsideWindow:0}}];
  const result = await state.run([...groups[0],lw], {
    async analyze(cutoff) {
      const current = await state.analyze(cutoff);
      const {stageCubeSource} = out('cube-blocks');
      const sources = current.kpi.report.cube.sources;
      const invoice = await stageCubeSource('KA_001',sources.KA_001,state.workspace);
      const order = await stageCubeSource('KA_003',sources.KA_003,state.workspace);
      delete sources.KA_001;
      delete sources.KA_003;
      current.kpi.report.cubeBlocks = {KA_001:invoice,KA_003:order};
      current.kpi.report.series.bookingLinks=proof;
      const block = order.root.arrays.cells[0];
      assert.ok(block);
      const filename = [...state.workspace.files.keys()].find(name => name.includes(block.hash));
      assert.ok(filename);
      state.workspace.files.delete(filename);
      return current;
    }
  });
  assert.equal(result.released,1,result.notes.join(' '));
  assert.equal(result.sources.KA_003,undefined);
  assert.ok(result.sources.KA_001);
  assert.ok(result.checkedKpis > 0);
  const published = (await releases(state.results)).versions[0];
  assert.equal(published.kaStatus.KA_003,'missing');
  assert.ok(published.kpi.cubeBlocks.KA_001);
  assert.equal(published.kpi.cubeBlocks.KA_003,undefined);
  assert.ok(published.kpi.lw.sources.LW_003);
  assert.ok(published.kpi.series.output.length);
  assert.ok(published.kpi.series.booking.length);
  assert.deepEqual(published.kpi.series.bookingLinks,proof);
  assert.ok(published.kpi.series.terms.length);
  assert.equal(published.kpi.series.joins,undefined);
  assert.ok(published.kpi.series.invoiceStats.every(point=>!Object.hasOwn(point.values,'mae')));
  assert.ok(published.rows.every(row => row.totals.KA_003 === null));
  assert.ok(published.rows.some(row => row.totals.KA_001 !== null));
});

test('Beschädigter KA003-Block erhält unabhängige ältere Inline-Cubes', async () => {
  const state = await setup();
  const result = await state.run(groups[0], {
    async analyze(cutoff) {
      const current = await state.analyze(cutoff);
      const sources = current.kpi.report.cube.sources;
      const index = await out('cube-blocks').stageCubeSource('KA_003',sources.KA_003,state.workspace);
      delete sources.KA_003;
      current.kpi.report.cubeBlocks = {KA_003:index};
      const filename = [...state.workspace.files.keys()].find(name=>name.includes(index.root.arrays.cells[0].hash));
      assert.ok(filename);
      state.workspace.files.delete(filename);
      return current;
    }
  });
  assert.equal(result.released,1,result.notes.join(' '));
  const published = (await releases(state.results)).versions[0];
  assert.equal(published.kaStatus.KA_003,'missing');
  assert.ok(published.kpi.cube.sources.KA_001);
  assert.ok(published.kpi.series.output.length);
  assert.equal(published.kpi.series.joins,undefined);
  assert.equal(published.weekly.sources.KA_003,undefined);
});

test('Beschädigter KA003-Block erhält geprüften früheren Stand und dessen Eingangsbeleg', async () => {
  const state = await setup();
  const {stageCubeSource} = out('cube-blocks');
  async function segmented(cutoff,damage) {
    const current = await state.analyze(cutoff);
    const sources = current.kpi.report.cube.sources;
    const invoice = await stageCubeSource('KA_001',sources.KA_001,state.workspace);
    const order = await stageCubeSource('KA_003',sources.KA_003,state.workspace);
    delete sources.KA_001;
    delete sources.KA_003;
    current.kpi.report.cubeBlocks = {KA_001:invoice,KA_003:order};
    if (damage) {
      const block = order.root.arrays.cells[0];
      const filename = [...state.workspace.files.keys()].find(name=>name.includes(block.hash));
      assert.ok(filename);
      state.workspace.files.delete(filename);
    }
    return current;
  }
  const first = await state.run(groups[0],{analyze:cutoff=>segmented(cutoff,false)});
  assert.equal(first.released,1,first.notes.join(' '));
  const second = await state.run(groups[1],{analyze:cutoff=>segmented(cutoff,true)});
  assert.equal(second.released,2,second.notes.join(' '));
  const published = (await releases(state.results)).versions[0];
  assert.equal(published.kaStatus.KA_003,'stale');
  assert.equal(published.weekly.sources.KA_003,'2028-01-03');
  assert.equal(published.weekly.sources.KA_001,'2028-01-10');
  assert.ok(published.kpi.cubeBlocks.KA_003);
  assert.equal(published.kpi.series.joins,undefined);
  const receipt = await out('ledger').unseal(state.workspace.files.get('ka-week-input-'+published.weekly.receipt+'.json'));
  assert.ok(receipt.inputs.some(input=>input.kind==='KA_003' && input.day==='2028-01-03'));
  assert.ok(!receipt.inputs.some(input=>input.kind==='KA_003' && input.day==='2028-01-10'));
  assert.ok(receipt.inputs.some(input=>input.kind==='KA_001' && input.day==='2028-01-10'));
});

test('KA-Quellstatus ist versioniert lesbar und weist fremde oder unbekannte Zustände zurück', () => {
  const { checkedDraft, makeDraft } = out('publication');
  const { calculate } = out('analysis');
  const row = {kind:'KA_001',execution:'2026-12-07',rows:[]};
  const base = makeDraft(calculate([row], '2026-12'), 'wide');
  assert.deepEqual(checkedDraft({...base,kaStatus:{KA_001:'stale',KA_003:'missing'}}).kaStatus,
    {KA_001:'stale',KA_003:'missing'});
  assert.throws(()=>checkedDraft({...base,kaStatus:{LW_003:'stale'}}),/Status einer KA-Quelle/);
  assert.throws(()=>checkedDraft({...base,kaStatus:{KA_001:'aktuell'}}),/Status einer KA-Quelle/);
  assert.equal(checkedDraft(base).kaStatus,undefined);
});

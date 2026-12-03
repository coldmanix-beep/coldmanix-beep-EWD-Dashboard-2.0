import { fail, isLayout, isRecord, json, newId, type FileWriter } from '../contracts';
import { directoryPicker, readText } from '../files';
import { chooseWritable, type FolderWriter } from '../write-files';
import { byId, download, element, number, options, status, table, userError } from '../ui';
import { boards, widgets } from './boards';
import { KaLedger, seal, unseal, type Log, type Policy } from './ledger';
import { checkedDraft, makeDraft, prepare, publish, releases, type Draft } from './publication';
import { identity, rowKey, types, type Kind, type Parsed, type Partition } from './schema';
import { week, weekGaps, type Audit } from './analysis';
import type { Fristart } from './forecast';

declare const __KA_WORKER__: string;
const select = (id: string) => byId<HTMLSelectElement>(id);
const input = (id: string) => byId<HTMLInputElement>(id);
const button = (id: string) => byId<HTMLButtonElement>(id);
const values = (items: readonly string[]): [string, string][] => items.map(value => [value, value]);

type QueueEntry = { file: File; guess: ReturnType<typeof identity>; rows: number | null; state: string };
type Saved = { draft: Draft; fingerprint: string };
type Phase = { phase: string; done: number; total: number };

let ledger: KaLedger | undefined;
let privateFolder: FileWriter | undefined;
let privateHandle: FolderWriter['directory'] | undefined;
let releaseFolder: FolderWriter | undefined;
let foundVersions: Awaited<ReturnType<typeof releases>> | undefined;
let draft: Saved | undefined;
let audit: Audit | undefined;
let auditFingerprint = '';
let layout: Draft['layout'] = 'compact';
let policies: Policy[] = [];
let journal: Log[] = [];
let unreadableLogs = 0;
let memory = false;
let busy = false;
let cancel: (() => void) | undefined;
let files: QueueEntry[] = [];

function navigate() {
  const panel = document.querySelector<HTMLElement>('section[data-panel]' + (/^#[a-z]+$/.test(location.hash) ? location.hash : '#cockpit'));
  if (!panel) return;
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach(node => { node.hidden = node !== panel; });
  document.querySelectorAll<HTMLAnchorElement>('nav a').forEach(anchor => {
    if (anchor.hash === '#' + panel.id) anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange', navigate);
options(select('policy-kind'), values(types));
byId('registry').append(...boards.map(board => element('li', board.label + ' · ' +
  (board.widgets.length ? board.widgets.map(widget => widgets[widget]).join(', ') : 'vorbereitet'))));

function requireLedger() { return ledger ?? fail('Wählen Sie unter Cockpit zuerst den Datenordner.'); }
function fingerprint() { return json(requireLedger().active().map(entry => entry.id)); }

function worker<T>(task: unknown, progress: (phase: Phase) => void, cancellable = false): Promise<T> {
  const url = URL.createObjectURL(new Blob([__KA_WORKER__], { type: 'text/javascript' }));
  return new Promise((resolve, reject) => {
    let instance: Worker;
    const stop = () => {
      instance?.terminate();
      URL.revokeObjectURL(url);
      cancel = undefined;
      button('cancel').disabled = true;
    };
    try { instance = new Worker(url); }
    catch (error) { stop(); reject(error); return; }
    if (cancellable) {
      cancel = () => { stop(); reject(new DOMException('Abbruch', 'AbortError')); };
      button('cancel').disabled = false;
    }
    instance.onmessage = ({ data }) => {
      if (data.progress) { progress(data.progress); return; }
      stop();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    instance.onerror = () => { stop(); reject(new Error('Die Hintergrundverarbeitung konnte nicht abgeschlossen werden.')); };
    try { instance.postMessage(task); }
    catch (error) { stop(); reject(error); }
  });
}
button('cancel').addEventListener('click', () => cancel?.());

function renderLogs() {
  const severity = select('severity').value;
  const phase = select('phase').value;
  options(select('phase'), [['', 'Alle'], ...values([...new Set(journal.map(item => item.phase))].sort())]);
  table(byId('logs-table'), ['Vorgang', 'Zeit', 'Stufe', 'Phase', 'Meldung'],
    journal.filter(item => (!severity || item.outcome === severity) && (!phase || item.phase === phase)).slice(-100).reverse()
      .map(item => [item.id.slice(0, 8), item.time.slice(0, 19).replace('T', ' '), item.outcome, item.phase, item.message]), 'Keine Meldungen.');
  table(byId('metrics'), ['Phase', 'Zeit (ms)', 'Gelesen (Byte)', 'Geschrieben (Byte)', 'Zeilen', 'Zeilen/s'],
    journal.slice(-100).reverse().map(item => [item.phase, number(item.ms), item.read, item.written, item.rows,
      item.rows && item.ms > 0 ? number(item.rows * 1000 / item.ms) : '–']), 'Noch keine Messungen.');
  const groups = new Map<string, { event: Log; times: number[] }>();
  for (const event of journal) {
    if (event.outcome !== 'Info' || !event.read && !event.written && !event.rows) continue;
    const key = json([event.phase, event.read, event.written, event.rows]);
    let group = groups.get(key);
    if (!group) groups.set(key, group = { event, times: [] });
    group.times.push(event.ms);
  }
  table(byId('metric-comparison'), ['Phase', 'Gelesen', 'Geschrieben', 'Zeilen', 'Messungen', 'Median (ms)', 'p95 (ms)'],
    [...groups.values()].map(({ event, times }) => {
      times.sort((a, b) => a - b);
      const percentile = (fraction: number) => times.length >= 20 ? number(times[Math.ceil(times.length * fraction) - 1]) : 'Noch zu wenige';
      return [event.phase, event.read, event.written, event.rows, times.length, percentile(.5), percentile(.95)];
    }), 'Noch keine vergleichbaren Messungen.');
}
select('severity').addEventListener('change', renderLogs);
select('phase').addEventListener('change', renderLogs);

function render() {
  const active = ledger?.active() ?? [];
  const all = ledger?.entries ?? [];
  byId('folders').textContent = (ledger ? memory ? 'Arbeitsstand in diesem Fenster. Sichern Sie Ihre Ergebnisse.' : 'Privater Datenordner verbunden.' :
    'Privater Datenordner fehlt.') + (releaseFolder ? ' Ergebnisordner verbunden.' : ' Noch kein Ergebnisordner verbunden.');
  const summary: [string, string | number][] = [
    ['Aktive Exportstände', active.length], ['Historische Versionen', all.length],
    ['Letzter Import', all.at(-1)?.importedAt.slice(0, 19).replace('T', ' ') ?? 'Noch keiner'],
    ['Freigabe', foundVersions?.versions[0] ? 'Version ' + foundVersions.versions[0].generation : 'Noch keine geprüft'],
  ];
  byId('overview').replaceChildren(...summary.flatMap(([label, value]) => [element('dt', label), element('dd', String(value))]));
  table(byId('queue'), ['Datei', 'Typ', 'Ausgeführt am', 'Gelesene Zeilen', 'Status'],
    files.map(item => [item.file.name, item.guess?.kind ?? 'Nicht erkannt', item.guess?.execution ?? '–', item.rows ?? '–', item.state]), 'Wählen Sie Dateien.');
  table(byId('inventory'), ['Typ', 'Erfasste Wochen', 'Fehlende Wochen', 'Letzter Import', 'Partitionsgröße (Byte)', 'Zeilendubletten'],
    types.map(kind => {
      const current = active.filter(entry => entry.kind === kind);
      const historical = all.filter(entry => entry.kind === kind);
      const storage = [...new Map(historical.map(entry => [entry.payloadHash, entry.storedBytes])).values()].reduce((a, b) => a + b, 0);
      return [kind, new Set(current.map(entry => week(entry.execution))).size, weekGaps(current.map(entry => entry.execution)).length,
        historical.at(-1)?.importedAt.slice(0, 19).replace('T', ' ') ?? '–', storage, current.reduce((sum, entry) => sum + entry.duplicates, 0)];
    }), '');
  const activeIds = new Set(active.map(entry => entry.id));
  table(byId('history'), ['Typ', 'Ausgeführt am', 'Importzeit (UTC)', 'Zeilen', 'Version', 'Prüfsumme (Anfang)'],
    all.slice(-300).reverse().map(entry => [entry.kind, entry.execution, entry.importedAt.slice(0, 19).replace('T', ' '),
      entry.rows, activeIds.has(entry.id) ? entry.previous ? 'Aktive Korrektur' : 'Aktiv' : 'Historisch', entry.hash.slice(0, 10)]), 'Noch keine Importe.');
  options(select('entry'), [...all].reverse().map(entry => [entry.id,
    entry.kind + ' · ' + entry.execution + ' · ' + (activeIds.has(entry.id) ? entry.previous ? 'Korrektur · ' : 'Aktiv · ' : 'Historisch · ') +
    entry.id.slice(0, 6)]));
  options(select('versions'), (foundVersions?.versions ?? []).map(item => [item.id, 'Version ' + item.generation]));
  table(byId('release-history'), ['Version', 'Erstellt', 'Stände', 'Herkunft'],
    (foundVersions?.versions ?? []).map(item => [item.generation, item.at.slice(0, 19).replace('T', ' '),
      item.rows.length, item.rollbackOf ? 'Rückfall' : 'Freigabe']), 'Keine geprüfte Version gefunden.');
  byId('release-status').textContent = (draft ? draft.fingerprint === fingerprint() && draft.draft.layout === layout ?
    'Geprüfter Entwurf gespeichert.' : 'Daten oder Layout wurden geändert. Werten Sie erneut aus und speichern Sie den Entwurf.' :
    'Noch kein gespeicherter Entwurf.') + (foundVersions?.rejected ? ' Beschädigte Versionen wurden übersprungen.' : '') +
    (foundVersions?.conflict ? ' Versionskonflikt im Ergebnisordner.' : '');
  renderLogs();
}

type EventLog = Omit<Log, 'id' | 'time'>;
function action(id: string, label: string, fn: (track: (event: EventLog) => void) => Promise<string> | string, event = 'click', log = true) {
  byId(id).addEventListener(event, async () => {
    if (busy) return;
    busy = true;
    const controls = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input,select,button')]
      .filter(control => !control.disabled);
    for (const control of controls) control.disabled = true;
    const start = performance.now(), operation = newId();
    const initialLedger = ledger;
    const startIO = { read: ledger?.io.read ?? 0, written: ledger?.io.written ?? 0 };
    const pending: Log[] = [];
    const track = (entry: EventLog) => pending.push({ ...entry, id: operation, time: new Date().toISOString() });
    let outcome: Log['outcome'] = 'Info';
    let message: string;
    status(label + ' läuft …');
    try { message = await fn(track); }
    catch (error) {
      message = userError(error);
      outcome = error instanceof DOMException && error.name === 'AbortError' ? 'Warnung' : 'Fehler';
    }
    if (log || outcome !== 'Info') {
      track({ phase: label, ms: performance.now() - start, read: (ledger?.io.read ?? 0) - (initialLedger === ledger ? startIO.read : 0),
        written: (ledger?.io.written ?? 0) - (initialLedger === ledger ? startIO.written : 0),
        rows: pending.reduce((max, entry) => Math.max(max, entry.rows), 0), outcome, message });
      journal.push(...pending);
      if (ledger) {
        try { for (const entry of pending) await ledger.log(entry); }
        catch { message += ' Das Protokoll wurde nur in diesem Fenster erfasst.'; }
      }
    }
    status(message, outcome !== 'Info');
    if (id === 'run') byId('progress-label').textContent = outcome === 'Info' ? 'Prüfung abgeschlossen.' : 'Prüfung ohne bestätigte Übernahme beendet.';
    for (const control of controls) control.disabled = false;
    busy = false;
    render();
  });
}

function updateQueue(items: File[]) {
  files = items.filter(file => /\.csv$/i.test(file.name)).sort((a, b) => a.name.localeCompare(b.name)).map(file => {
    const guess = identity(file.name);
    return { file, guess, rows: null, state: guess ? 'Bereit' : 'Dateiname prüfen' };
  });
  options(select('selected'), files.map((item, index) => [String(index), item.file.name]), '0');
  render();
}
input('files').addEventListener('change', () => {
  updateQueue(Array.from(input('files').files ?? []));
  input('files').value = '';
});
action('source-folder', 'Importordner öffnen', async () => {
  const chosen = await directoryPicker('read');
  const incoming = [];
  for await (const [name, handle] of chosen.entries()) {
    if (/\.csv$/i.test(name) && handle.kind === 'file') incoming.push(await (handle as FileSystemFileHandle).getFile());
  }
  updateQueue(incoming);
  return incoming.length + ' CSV-Datei(en) ausgewählt.';
}, 'click', false);

const draftPattern = /^ka-draft-[0-9]{13}-[a-f0-9]{32}\.json$/;
async function loadDraft(folder: FileWriter) {
  const names = (await folder.names()).filter(name => draftPattern.test(name)).sort().reverse();
  for (const name of names) {
    try {
      const value = await unseal(await folder.read(name));
      if (isRecord(value) && typeof value.fingerprint === 'string') return { draft: checkedDraft(value.draft), fingerprint: value.fingerprint };
    } catch { /* Older valid drafts remain available. */ }
  }
  return undefined;
}

async function connect(folder: FileWriter) {
  if (memory && ledger?.entries.length && !confirm('Der Prüfstand im Fenster wird ersetzt. Haben Sie ihn gesichert?')) {
    return fail('Der bisherige Arbeitsstand bleibt geöffnet.');
  }
  const next = await new KaLedger(folder).open();
  const log = await next.logs();
  const settings = await next.settings();
  const existingDraft = await loadDraft(folder);
  ledger = next;
  privateFolder = folder;
  layout = settings.layout;
  select('layout-choice').value = layout;
  policies = settings.policies;
  journal = log.events;
  unreadableLogs = log.unreadable;
  draft = existingDraft;
  audit = undefined;
  auditFingerprint = '';
  for (const id of ['audit', 'gaps', 'quality', 'forecast', 'dimensions', 'comparison', 'policy-result']) byId(id).textContent = '';
  input('month').value = next.active().at(-1)?.execution.slice(0, 7) ?? new Date().toISOString().slice(0, 7);
  readPolicy();
  return next;
}
action('data-folder', 'Datenordner öffnen', async () => {
  const chosen = await chooseWritable('workspace', releaseFolder?.directory);
  const next = await connect(chosen);
  privateHandle = chosen.directory;
  memory = false;
  return 'Datenordner geöffnet. ' + next.entries.length + ' gespeicherte Stände.' +
    (next.rejected ? ' Registerfehler: ' + next.rejected + '. Weitere Änderungen sind gesperrt.' : '') +
    (unreadableLogs ? ' Einige Protokolle waren beschädigt.' : '');
});
action('memory', 'Test im Fenster starten', async () => {
  const storage = new Map<string, string>();
  await connect({
    async names() { return [...storage.keys()]; },
    async read(name) { return storage.get(name) ?? fail('Datei fehlt.'); },
    async create(name, text) {
      if (storage.has(name)) fail('Datei ist bereits vorhanden.');
      storage.set(name, text);
    },
  });
  privateHandle = undefined;
  memory = true;
  return 'Test im Fenster geöffnet. Sichern Sie die Historie vor dem Schließen.';
});
action('release-folder', 'Ergebnisordner öffnen', async () => {
  const selected = await chooseWritable('results', privateHandle);
  // Larger P3 aggregates still share the same role marker as the P2 folder.
  releaseFolder = {
    ...selected,
    async read(name) { return readText(await (await selected.directory.getFileHandle(name)).getFile(), 8 * 1024 * 1024); },
  };
  foundVersions = await releases(releaseFolder);
  return 'Ergebnisordner geöffnet.';
}, 'click', false);

action('run', 'Import', async track => {
  const index = select('selected').value;
  const chosen = index === '' ? undefined : files[Number(index)];
  if (!chosen?.guess) return fail('Wählen Sie eine CSV mit erkennbarem KA-Dateinamen.');
  const active = requireLedger();
  let phase = '', started = performance.now(), parsedRows = 0;
  const progress = byId<HTMLProgressElement>('progress');
  const boundary = (next: string, read = 0, written = 0) => {
    if (phase) track({ phase, ms: performance.now() - started, read, written, rows: parsedRows, outcome: 'Info', message: phase + ' beendet.' });
    phase = next;
    started = performance.now();
  };
  chosen.state = 'Wird geprüft';
  render();
  try {
    const selection = await worker<{ parsed: Parsed; payload: string }>({ file: chosen.file }, ({ phase: next, done, total }) => {
      if (next !== phase) boundary(next, phase === 'Datei lesen' ? chosen.file.size : 0);
      byId('progress-label').textContent = next + (total ? ' · ' + number(done) + ' von ' + number(total) : ' …');
      if (total) { progress.max = total; progress.value = done; }
      else progress.removeAttribute('value');
    }, true);
    parsedRows = selection.parsed.readRows;
    chosen.rows = parsedRows;
    boundary('Stand speichern');
    const before = { ...active.io };
    byId('progress-label').textContent = 'Geprüften Stand speichern …';
    progress.removeAttribute('value');
    const result = await active.import(selection.parsed, input('correction').checked, selection.payload);
    boundary('', active.io.read - before.read, active.io.written - before.written);
    input('correction').checked = false;
    progress.max = 1;
    progress.value = 1;
    if (result.state === 'duplicate') { chosen.state = 'Dublette'; return 'Identischer Inhalt bereits gespeichert. Der Stand bleibt unverändert.'; }
    chosen.state = result.state === 'late' ? 'Verspätet übernommen' : result.state === 'correction' ? 'Korrektur übernommen' : 'Übernommen';
    if (!input('month').value) input('month').value = result.entry.execution.slice(0, 7);
    return result.entry.kind + ' · ' + result.entry.rows + ' Zeilen. ' + chosen.state +
      (result.entry.duplicates ? ' · ' + result.entry.duplicates + ' identische Zeilen zusammengefasst.' : '.');
  } catch (error) {
    chosen.state = error instanceof DOMException && error.name === 'AbortError' ? 'Abgebrochen' : 'Nicht übernommen';
    progress.max = 1; progress.value = 0;
    throw error;
  }
});

action('compare', 'Historischen Stand vergleichen', async () => {
  const store = requireLedger();
  const current = store.entries.find(entry => entry.id === select('entry').value);
  if (!current) return fail('Wählen Sie einen gespeicherten Stand.');
  const previous = store.entries.find(entry => entry.id === current.previous) ??
    store.active().filter(entry => entry.kind === current.kind && entry.execution < current.execution).at(-1);
  if (!previous) return fail('Für diesen Stand ist noch kein Vergleichsstand vorhanden.');
  const old = await store.load(previous), now = await store.load(current);
  const prior = new Map(old.rows.map(row => [rowKey(old.kind, row), json(row)]));
  const latest = new Map(now.rows.map(row => [rowKey(now.kind, row), json(row)]));
  const added = [...latest.keys()].filter(key => !prior.has(key)).length;
  const removed = [...prior.keys()].filter(key => !latest.has(key)).length;
  const changed = [...latest].filter(([key, row]) => prior.has(key) && prior.get(key) !== row).length;
  const message = 'Vergleich ' + previous.execution + ' → ' + current.execution + ' · ' +
    added + ' neu, ' + removed + ' nicht mehr enthalten, ' + changed + ' geändert.';
  byId('comparison').textContent = message;
  return message;
});
action('backup', 'Sicherung erstellen', async () => {
  const store = requireLedger();
  if (!store.entries.length) return fail('Übernehmen Sie zuerst eine Testdatei.');
  download('EWD-KA-Historie-0.3.0.json', await store.backup());
  return 'Geprüfte Sicherung steht zum Herunterladen bereit.';
});
action('restore', 'Sicherung wiederherstellen', async () => {
  const file = input('restore').files?.[0];
  input('restore').value = '';
  if (!file) return fail('Wählen Sie eine Sicherung.');
  const store = requireLedger();
  await store.restore(await readText(file, 192 * 1024 * 1024));
  return 'Sicherung geprüft. ' + store.entries.length + ' Stände wiederhergestellt.';
}, 'change');

function showPolicy(policy: Policy) {
  const active = requireLedger().active().filter(entry => entry.kind === policy.kind);
  const latest = active.at(-1)?.execution;
  const start = latest ? new Date(latest + 'T00:00:00Z') : null;
  if (start) start.setUTCDate(start.getUTCDate() - Math.max(0, policy.weeks - 1) * 7);
  const cutoff = start && policy.weeks ? week(start.toISOString().slice(0, 10)) : '';
  const lastPerWeek = new Map(active.map(entry => [week(entry.execution), entry.id]));
  const planned = active.filter(entry => cutoff && week(entry.execution) < cutoff ||
    policy.granularity === 'weekly' && lastPerWeek.get(week(entry.execution)) !== entry.id);
  byId('policy-result').textContent = planned.length + ' aktive Stände wären für eine Archivprüfung vorzumerken.';
}
action('policy-save', 'Aufbewahrung planen', async () => {
  const weeks = Number(input('policy-weeks').value);
  if (!input('policy-weeks').value || !Number.isInteger(weeks) || weeks < 0 || weeks > 5200) fail('Wählen Sie eine Anzahl zwischen 0 und 5200 Wochen.');
  const next: Policy = { kind: select('policy-kind').value as Kind, weeks,
    granularity: select('policy-grain').value === 'weekly' ? 'weekly' : 'source' };
  const updated = [...policies.filter(policy => policy.kind !== next.kind), next];
  await requireLedger().saveSettings(layout, updated);
  policies = updated;
  showPolicy(next);
  return 'Planung gespeichert. Alle Stände bleiben erhalten.';
});
function readPolicy() {
  const active = policies.find(policy => policy.kind === select('policy-kind').value);
  input('policy-weeks').value = String(active?.weeks ?? 0);
  select('policy-grain').value = active?.granularity ?? 'source';
  if (active) showPolicy(active);
  else byId('policy-result').textContent = '';
}
select('policy-kind').addEventListener('change', readPolicy);
action('layout-save', 'Layout speichern', async () => {
  const selected = select('layout-choice').value;
  if (!isLayout(selected)) return fail('Wählen Sie ein verfügbares Layout.');
  await requireLedger().saveSettings(selected, policies);
  layout = selected;
  return 'Layout für die aktiven Boards gespeichert.';
});

function viewAudit(current: Audit) {
  const missing = types.filter(kind => current.gaps[kind].length);
  byId('gaps').textContent = missing.length ? 'Fehlende Wochen ab Montag: ' +
    missing.map(kind => kind + ' ' + current.gaps[kind].join(', ')).join(' · ') : 'Keine Lücke zwischen erfassten Wochen erkannt.';
  const txt = (value: string | null) => value ?? 'Keine Daten';
  table(byId('audit'), ['Erfasst am', ...types, 'Rechnungen im Stand', 'Neu', 'Geändert', 'Gesamtrechnung (bekannte Beträge)'],
    current.series.map(row => [row.execution, ...types.map(kind => number(row.totals[kind])), number(row.deltaStock),
      number(row.newInvoices), number(row.changedInvoices), txt(row.amounts)]), 'Keine erfassten Stände.');
  table(byId('quality'), ['Erfasst am', 'Voriger KA_003-Stand', '003 Zu / Ab', '003 Fehler / Sperrwechsel', 'Voriger KA_006-Stand', '006 Zu / Ab',
    '006 Statuswechsel', '003→001', '003→006', 'Mehrfachtreffer', 'Vertrag abweichend / fehlt', 'Datum prüfen',
    '001 ↔ 006 Rechnungs-ID', 'Widerspruch / ohne Treffer', 'Aufträge ohne Treffer', 'Altersabweichungen'],
    current.series.map(row => [row.execution, txt(row.orderChanges?.previous ?? null),
      [row.orderChanges?.in, row.orderChanges?.out].map(x => number(x ?? null)).join(' / '),
      [row.orderChanges?.statusChanges, row.orderChanges?.blocks].map(x => number(x ?? null)).join(' / '),
      txt(row.unpostedChanges?.previous ?? null), [row.unpostedChanges?.in, row.unpostedChanges?.out].map(x => number(x ?? null)).join(' / '),
      number(row.unpostedChanges?.statusChanges ?? null), number(row.links.order001), number(row.links.order006), number(row.links.multi),
      number(row.links.mismatch) + ' / ' + number(row.links.unknownContract), number(row.links.chronology), number(row.links.invoiceMatches),
      number(row.links.invoiceConflicts) + ' / ' + number(row.links.invoiceUnassigned), number(row.links.noMatch), number(row.ageChecks)]), 'Keine geprüften Stände.');
  table(byId('dimensions'), ['Erfasst am', 'Gelieferte Gesellschaft', 'Gelieferte Sparte', 'Testaufträge'],
    current.series.flatMap(row => row.dimensions.map(group => [row.execution, group.company ?? 'Unbekannt',
      group.sector ?? 'Unbekannt', group.count])), 'In KA_003 sind keine Testgruppen vorhanden.');
  table(byId('forecast'), ['Erfasst am', 'Gewicht', 'Monatsvorschau', 'Davon Monatsende', 'Unendlich (Zeilen / Gewicht)', 'Offen (Zeilen / Gewicht)'],
    current.series.filter(row => row.forecast).map(row => {
      const result = row.forecast!;
      return [row.execution, result.weight, result.regular, result.monthEnd, result.infiniteRows + ' / ' + result.infinite,
        result.openRows + ' / ' + result.open];
    }), 'Noch kein Forecast-Export vorhanden.');
}
action('calculate', 'Analyse', async track => {
  const store = requireLedger();
  const active = store.active();
  if (!active.length) return fail('Übernehmen Sie zuerst KA-Dateien.');
  const started = performance.now(), read = store.io.read;
  let readMs = 0, index = 0;
  const url = URL.createObjectURL(new Blob([__KA_WORKER__], { type: 'text/javascript' }));
  let instance: Worker | undefined;
  let result: Audit;
  try {
    instance = new Worker(url);
    const send = <T>(task: unknown) => new Promise<T>((resolve, reject) => {
      instance!.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result);
      instance!.onerror = () => reject(new Error('Die Analyse im Hintergrund wurde unterbrochen.'));
      instance!.postMessage(task);
    });
    await send({ month: input('month').value, filter: select('frist').value as Fristart | '' });
    while (index < active.length) {
      const execution = active[index].execution;
      const partitions: Partition[] = [];
      const readStarted = performance.now();
      while (active[index]?.execution === execution) {
        status('Gespeicherte Teststände werden gelesen · ' + (index + 1) + ' / ' + active.length);
        partitions.push(await store.load(active[index++]));
      }
      readMs += performance.now() - readStarted;
      await send({ partitions });
    }
    result = await send<Audit>({ finish: true });
  } finally {
    instance?.terminate();
    URL.revokeObjectURL(url);
  }
  const rows = active.reduce((sum, entry) => sum + entry.rows, 0);
  track({ phase: 'Partitionen lesen', ms: readMs, read: store.io.read - read, written: 0,
    rows, outcome: 'Info', message: 'Aktive Stände gelesen und geprüft.' });
  track({ phase: 'Analyse und Übergabe', ms: performance.now() - started - readMs, read: 0, written: 0,
    rows, outcome: 'Info', message: 'Testmengen und Zuordnungen berechnet.' });
  audit = result;
  auditFingerprint = fingerprint();
  viewAudit(result);
  return result.series.length + ' Stichtage ausgewertet.';
});

function requireDraft() {
  if (!draft || draft.fingerprint !== fingerprint() || draft.draft.layout !== layout) {
    return fail('Speichern Sie einen Entwurf für den aktuellen Stand und das gewählte Layout.');
  }
  return draft.draft;
}
action('draft', 'Entwurf speichern', async () => {
  if (!audit || auditFingerprint !== fingerprint() || audit.filter !== '' ||
      audit.month !== input('month').value || select('frist').value !== '') {
    return fail('Werten Sie den aktuellen Stand mit allen Fristarten aus.');
  }
  const saved = { fingerprint: auditFingerprint, draft: checkedDraft(makeDraft(audit, layout)) };
  const name = 'ka-draft-' + Date.now() + '-' + newId() + '.json';
  const text = await seal(saved);
  await privateFolder!.create(name, text);
  if (await privateFolder!.read(name) !== text) fail('Der Entwurf konnte nach dem Schreiben nicht bestätigt werden.');
  draft = saved;
  return 'Entwurf separat gespeichert.';
});
const resultFolder = () => releaseFolder ?? fail('Wählen Sie zuerst den Ergebnisordner oder laden Sie ein Ergebnispaket.');
async function publishDraft(simulate: boolean) {
  const folder = resultFolder();
  const released = await publish(folder, requireDraft(), simulate);
  foundVersions = await releases(folder);
  return released ? 'Version ' + released.generation + ' veröffentlicht.' : 'Unterbrechung simuliert. Die vorige Freigabe bleibt gültig.';
}
action('publish', 'Veröffentlichung', () => publishDraft(false));
action('simulate', 'Testunterbrechung', () => publishDraft(true));
action('refresh', 'Freigaben prüfen', async () => {
  foundVersions = await releases(resultFolder());
  return 'Versionsliste geprüft.';
}, 'click', false);
action('manual', 'Ergebnispaket erstellen', async () => {
  const previous = journal.reduce((max, entry) =>
    Math.max(max, Number(/^Ergebnispaket Version (\d+) /.exec(entry.message)?.[1] ?? 0)), foundVersions?.highest ?? 0);
  const { marker, payload } = await prepare(requireDraft(), previous + 1);
  download('EWD-KA-Ergebnisse-V' + marker.generation + '-' + marker.id.slice(0, 8) + '.json',
    json({ format: 'ewd-ka-view-package-1', marker, payload }));
  return 'Ergebnispaket Version ' + marker.generation + ' steht zum Herunterladen bereit.';
});
action('rollback', 'Rückfall', async () => {
  const folder = resultFolder();
  const state = await releases(folder);
  const earlier = state.versions.find(item => item.id === select('versions').value);
  if (!earlier || state.versions[0] === earlier) return fail('Wählen Sie eine frühere, intakte Version.');
  const released = await publish(folder, { rows: earlier.rows, month: earlier.month, layout: earlier.layout }, false, earlier.id);
  foundVersions = await releases(folder);
  return 'Rückfall als Version ' + released!.generation + ' veröffentlicht.';
});
action('report', 'Bericht bereitstellen', () => {
  const summary = journal.slice(-60).map(entry => entry.time.slice(0, 19) + ' · ' + entry.outcome + ' · ' + entry.message);
  download('EWD-KA-Pruefbericht-0.3.0.txt', '\ufeff' + [
    'EWD Dashboard 0.3.0 · Lesbarer Prüfbericht · Testdaten',
    'Geöffnete Historienstände: ' + (ledger?.entries.length ?? 0),
    'Letzte geprüfte Freigabe: ' + (foundVersions?.versions[0]?.generation ?? 'Keine'),
    'Fehler im Protokoll: ' + journal.filter(item => item.outcome === 'Fehler').length,
    '', ...summary, '', 'Bitte beide Prüfberichte vor der Weitergabe prüfen.',
  ].join('\r\n'), 'text/plain;charset=utf-8');
  return 'Lesbarer Bericht steht zum Herunterladen bereit.';
}, 'click', false);
action('technical', 'Protokoll bereitstellen', () => {
  download('EWD-KA-Technisches-Protokoll-0.3.0.json', json({ version: '0.3.0', protocol: location.protocol,
    browser: navigator.userAgent, medium: memory ? 'Fenster' : 'Ausgewählter Ordner', unreadableLogs, events: journal }));
  return 'Technisches Protokoll steht zum Herunterladen bereit.';
}, 'click', false);
navigate();
render();

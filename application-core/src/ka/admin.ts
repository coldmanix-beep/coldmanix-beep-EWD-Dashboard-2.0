import { defaultDesign, readBoardSettings, storeDesign, storeStaff, type Design } from './board-settings';
import { layoutDesigner } from './layout-designer';
import { checkedStaff, type PlanChoice, type StaffPlan } from './planning';
import { backupIncludesResults, fullBackup, fullRestore } from './full-backup';
import { renderCatalog, renderGrid } from './kpi-view';
import { alphaOverview } from './widget-config';
import type { Calculation } from './kpi';
import type { Filter } from './snapshots';
import { fail, isLayout, isRecord, json, newId, type FileWriter } from '../contracts';
import { asReader, directoryPicker, readText } from '../files';
import { chooseWritable, openWriter, type FolderWriter } from '../write-files';
import { byId, download, element, options, status, table, userError } from '../ui';
import { boards, widgets } from './boards';
import { KaLedger, seal, unseal, type Log, type Policy } from './ledger';
import { checkedDraft, makeDraft, prepare, publish, releases, type Draft } from './publication';
import { rowKey, types, type Kind, type Parsed, type Partition } from './schema';
import { week, weekGaps, type Audit } from './analysis';
import type { Fristart } from './forecast';
import { bytes, date, exactCount, isoWeek, message as localeMessage, money, number, time } from '../locale';
import { BatchJournal, copyInfo, execute, pending, queue, states, totals, type BatchInfo, type BatchSnapshot, type Item } from './batch';
import { batchChoices, displayRows, fileTable, importSummary } from './import-view';
import { dateField } from './date-field';
import { initShell } from './shell';

declare const __KA_WORKER__: string;
declare const __KA_VERSION__: string;
const select = (id: string) => byId<HTMLSelectElement>(id);
const input = (id: string) => byId<HTMLInputElement>(id);
const button = (id: string) => byId<HTMLButtonElement>(id);
const values = (items: readonly string[]): [string, string][] => items.map(value => [value, value]);

type Saved = { draft: Draft; fingerprint: string; model?: string };
type Phase = { phase: string; done: number; total: number };

let ledger: KaLedger | undefined;
let privateFolder: FileWriter | undefined;
let privateHandle: FolderWriter['directory'] | undefined;
let releaseFolder: FolderWriter | undefined;
let foundVersions: Awaited<ReturnType<typeof releases>> | undefined;
let draft: Saved | undefined;
let audit: Audit | undefined;
let reference: Calculation | undefined;
let design: Design = defaultDesign;
let designFiles: string[] = [], modelFiles: string[] = [];
let staffPlans: StaffPlan[] = [];
let auditInputs = '';
let auditFingerprint = '';
let layout: Draft['layout'] = 'compact';
let policies: Policy[] = [];
let journal: Log[] = [];
let unreadableLogs = 0;
let memory = false;
let busy = false;
let cancel: (() => void) | undefined;
let files: Item[] = [];
let measured: Item[] = [];
let activeBatch: BatchSnapshot | undefined;
let batchList: BatchInfo[] = [];
let previousBatch: BatchSnapshot | undefined;
let batchJournal: BatchJournal | undefined;
let folderSource: Awaited<ReturnType<typeof directoryPicker>> | undefined;
let stopped = false;
let abortRequested = false;
let batchRunning = false;
let elapsed: number | null = null;
let filePage = 0;
const monthField = dateField('month', 'month');
const staffMonth = dateField('staff-month', 'month');
const planDate = dateField('plan-date', 'date');
const reportDate = dateField('report-date', 'date');
const designer = layoutDesigner((_section, items) => byId('designer-preview-area').replaceChildren(
  renderGrid(items, reference?.report ?? { version: 1, series: {} })));
initShell();
renderCatalog(byId('kpi-catalog'));

function navigate() {
  const panel = document.querySelector<HTMLElement>('section[data-panel]' + (/^#[a-z]+$/.test(location.hash) ? location.hash : '#cockpit'));
  if (!panel) return;
  byId('breadcrumb').textContent = panel.querySelector('h1')?.textContent ?? '';
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach(node => { node.hidden = node !== panel; });
  document.querySelectorAll<HTMLAnchorElement>('.nav-links a').forEach(anchor => {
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
    };
    try { instance = new Worker(url); }
    catch (error) { stop(); reject(error); return; }
    if (cancellable) {
      cancel = () => { stop(); reject(new DOMException('Abbruch', 'AbortError')); };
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
button('cancel').addEventListener('click', () => {
  abortRequested = true;
  button('cancel').disabled = true;
  byId('progress-label').textContent = 'Abbruch angefordert. Eine begonnene Speicherung wird geprüft.';
  cancel?.();
});

function renderLogs() {
  const severity = select('severity').value;
  const phase = select('phase').value;
  options(select('phase'), [['', 'Alle'], ...values([...new Set(journal.map(item => item.phase))].sort())]);
  table(byId('logs-table'), ['Vorgang', 'Zeit', 'Stufe', 'Phase', 'Meldung'],
    journal.filter(item => (!severity || item.outcome === severity) && (!phase || item.phase === phase)).slice(-100).reverse()
      .map(item => [item.id.slice(0, 8), time(item.time), item.outcome, item.phase, localeMessage(item.message)]), 'Keine Meldungen.');
  table(byId('metrics'), ['Phase', 'Zeit (ms)', 'Gelesen (Byte)', 'Geschrieben (Byte)', 'Zeilen', 'Zeilen/s'],
    journal.slice(-100).reverse().map(item => [item.phase, number(item.ms), number(item.read), number(item.written), number(item.rows),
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
      return [event.phase, number(event.read), number(event.written), number(event.rows), number(times.length), percentile(.5), percentile(.95)];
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
    ['Letzter Import', all.length ? time(all.at(-1)?.importedAt) : 'Noch keiner'],
    ['Freigabe', foundVersions?.versions[0] ? 'Version ' + foundVersions.versions[0].generation : 'Noch keine geprüft'],
  ];
  byId('workspace-badge').textContent = ledger ? memory ? 'Probelauf im Fenster' : 'Datenordner verbunden' : 'Datenordner fehlt';
  byId('overview').replaceChildren(...summary.map(([label, value]) => {
    const card = element('div', '', 'metric');
    card.append(element('span', label, 'metric-label'), element('strong', typeof value === 'number' ? number(value) : value));
    return card;
  }));
  renderImport();
  table(byId('inventory'), ['Typ', 'Erfasste Wochen', 'Fehlende Wochen', 'Letzter Import', 'Partitionsgröße (Byte)', 'Zeilendubletten'],
    types.map(kind => {
      const current = active.filter(entry => entry.kind === kind);
      const historical = all.filter(entry => entry.kind === kind);
      const storage = [...new Map(historical.map(entry => [entry.payloadHash, entry.storedBytes])).values()].reduce((a, b) => a + b, 0);
      return [kind, number(new Set(current.map(entry => week(entry.execution))).size), number(weekGaps(current.map(entry => entry.execution)).length),
        historical.length ? time(historical.at(-1)?.importedAt) : '—', number(storage), number(current.reduce((sum, entry) => sum + entry.duplicates, 0))];
    }), '');
  const activeIds = new Set(active.map(entry => entry.id));
  table(byId('history'), ['Typ', 'Ausgeführt am', 'Importzeit (MEZ/MESZ)', 'Zeilen', 'Version', 'Prüfsumme (Anfang)'],
    all.slice(-300).reverse().map(entry => [entry.kind, date(entry.execution), time(entry.importedAt),
      number(entry.rows), activeIds.has(entry.id) ? entry.previous ? 'Aktive Korrektur' : 'Aktiv' : 'Historisch', entry.hash.slice(0, 10)]), 'Noch keine Importe.');
  options(select('entry'), [...all].reverse().map(entry => [entry.id,
    entry.kind + ' · ' + date(entry.execution) + ' · ' + (activeIds.has(entry.id) ? entry.previous ? 'Korrektur · ' : 'Aktiv · ' : 'Historisch · ') +
    entry.id.slice(0, 6)]));
  options(select('versions'), (foundVersions?.versions ?? []).map(item => [item.id, 'Version ' + item.generation]));
  table(byId('release-history'), ['Version', 'Erstellt', 'Stände', 'Herkunft'],
    (foundVersions?.versions ?? []).map(item => [item.generation, time(item.at),
      number(item.rows.length), item.rollbackOf ? 'Rückfall' : 'Freigabe']), 'Keine geprüfte Version gefunden.');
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
    for (const control of controls) control.disabled = false;
    busy = false;
    render();
  });
}

function renderImport() {
  const snapshot = previousBatch ?? activeBatch;
  const live = previousBatch ? null : measured.length ? measured : files;
  const resultRows = previousBatch?.results ?? (live ?? []).map(item => item.result);
  const metrics = resultRows;
  if (previousBatch && !batchRunning) {
    const bar = byId<HTMLProgressElement>('progress');
    bar.max = resultRows.length || 1;
    bar.value = totals(resultRows).processed;
    byId('progress-label').textContent = 'Gespeicherte Messwerte';
    byId('phase-label').textContent = '';
  }
  fileTable(displayRows(live, resultRows), select('file-sort').value, input('file-search').value, select('file-status').value, filePage);
  importSummary(metrics, snapshot?.end ?? null, elapsed, batchRunning, Boolean(snapshot));
  byId('conflict-panel').hidden = !files.some(item => item.conflictHash) || Boolean(previousBatch);
  options(select('conflict-file'), files.flatMap((item, index): [string, string][] => item.conflictHash ?
    [[String(index), item.file.name + ' · ' + date(item.meta.execution)]] : []));
  byId('measure-card').toggleAttribute('data-running', batchRunning);
}
for (const id of ['file-sort', 'file-status', 'file-search']) byId(id).addEventListener(id === 'file-search' ? 'input' : 'change', () => {
  filePage = 0;
  renderImport();
});
button('file-prev').addEventListener('click', () => { filePage--; renderImport(); });
button('file-next').addEventListener('click', () => { filePage++; renderImport(); });
options(select('file-status'), [['', 'Alle Ergebnisse'], ...values(states)]);
function updateQueue(items: File[]) {
  files = queue(items);
  measured = [];
  activeBatch = undefined;
  previousBatch = undefined;
  elapsed = null;
  select('batch-history').value = '';
  resetProgress();
  renderImport();
}
function resetProgress() {
  filePage = 0;
  const bar = byId<HTMLProgressElement>('progress');
  bar.max = 1;
  bar.value = 0;
  byId('progress-label').textContent = 'Warten auf Start';
  byId('phase-label').textContent = '';
}
input('files').addEventListener('change', () => {
  folderSource = undefined;
  try { updateQueue(Array.from(input('files').files ?? [])); }
  catch (error) { status(userError(error), true); }
  input('files').value = '';
});
async function scanFolder(folder: Awaited<ReturnType<typeof directoryPicker>>) {
  const incoming = [];
  for await (const [name, handle] of folder.entries()) {
    if (/\.csv$/i.test(name) && handle.kind === 'file') {
      if (incoming.length >= 2000) fail('Wählen Sie einen Ordner mit höchstens 2.000 CSV-Dateien.');
      incoming.push(await (handle as FileSystemFileHandle).getFile());
    }
  }
  updateQueue(incoming);
}
action('preview-folder', 'Importordner ansehen', async () => {
  const chosen = await directoryPicker('read');
  folderSource = chosen;
  await scanFolder(chosen);
  return number(files.length) + ' CSV-Dateien in der Vorschau. „Auswahl importieren“ startet den Lauf.';
}, 'click', false);

const draftPattern = /^ka-draft-[0-9]{13}-[a-f0-9]{32}\.json$/;
async function loadDraft(folder: FileWriter) {
  const names = (await folder.names()).filter(name => draftPattern.test(name)).sort().reverse();
  for (const name of names) {
    try {
      const value = await unseal(await folder.read(name));
      if (isRecord(value) && typeof value.fingerprint === 'string') return { draft: checkedDraft(value.draft), fingerprint: value.fingerprint,
        model: typeof value.model === 'string' ? value.model : undefined };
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
  const boardSettings = await readBoardSettings(folder);
  const existingDraft = await loadDraft(folder);
  const measurements = new BatchJournal(folder);
  const recent = await measurements.list();
  const lastBatch = recent[0] && await measurements.open(recent[0]);
  ledger = next;
  privateFolder = folder;
  batchJournal = measurements;
  batchList = recent;
  stopped = false;
  files = [];
  measured = [];
  folderSource = undefined;
  activeBatch = undefined;
  previousBatch = lastBatch;
  elapsed = null;
  refreshHistory(lastBatch?.info.id);
  resetProgress();
  layout = settings.layout;
  design = boardSettings.design;
  designFiles = boardSettings.designs;
  modelFiles = boardSettings.models;
  staffPlans = boardSettings.staffPlans;
  designer.load(design.boards);
  displayStaff();
  select('layout-choice').value = layout;
  policies = settings.policies;
  journal = log.events;
  unreadableLogs = log.unreadable;
  draft = existingDraft;
  audit = undefined;
  reference = undefined;
  byId('designer-preview-area').replaceChildren();
  byId('reference-preview').replaceChildren();
  byId('reference-groups').replaceChildren();
  auditFingerprint = '';
  for (const id of ['audit', 'gaps', 'quality', 'forecast', 'dimensions', 'comparison', 'policy-result']) byId(id).textContent = '';
  reportDate.set('');
  monthField.set(next.active().at(-1)?.execution.slice(0, 7) ?? new Date().toISOString().slice(0, 7));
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

const archiveLimit = 200 * 1024 * 1024;
async function chooseSeparate(folders: (FolderWriter['directory'] | undefined)[], mode: 'read' | 'readwrite') {
  const chosen = await directoryPicker(mode);
  for (const folder of folders) {
    if (folder && (await chosen.resolve(folder) !== null || await folder.resolve(chosen) !== null)) {
      return fail('Wählen Sie getrennte Ordner. Sicherung, Arbeitsordner und Ergebnisordner dürfen sich nicht überschneiden.');
    }
  }
  if (mode === 'readwrite') {
    for await (const _entry of chosen.entries()) return fail('Wählen Sie einen vollständig leeren Zielordner.');
  }
  return chosen;
}
const archiveProgress = (done: number, total: number) => status(number(done) + ' von ' + number(total) + ' Sicherungsteilen verarbeitet.');
action('system-backup', 'Vollständige Sicherung', async () => {
  requireLedger().assertReadableHistory();
  if (!releaseFolder) return fail('Öffnen Sie zuerst unter Cockpit den Ergebnisordner, damit seine Freigaben mitgesichert werden.');
  const folder = await chooseSeparate([privateHandle, releaseFolder.directory], 'readwrite');
  const files = await fullBackup(privateFolder!, releaseFolder, openWriter(folder, archiveLimit), __KA_VERSION__, archiveProgress);
  return number(files) + ' Sicherungsteile geprüft. Bewahren Sie den gesamten Ordner geschützt auf.';
}, 'click', false);
let restoreSource: FolderWriter['directory'] | undefined;
let restoreTarget: FolderWriter['directory'] | undefined;
let restoreResults: FolderWriter['directory'] | undefined;
let restoreNeedsResults = false;
action('restore-source', 'Sicherungsordner öffnen', async () => {
  const source = await chooseSeparate([privateHandle, releaseFolder?.directory], 'read');
  const needsResults = await backupIncludesResults(asReader(source, archiveLimit));
  restoreSource = source;
  restoreTarget = undefined;
  restoreResults = undefined;
  restoreNeedsResults = needsResults;
  return 'Sicherung gewählt. Wählen Sie jetzt den leeren Datenordner' + (needsResults ? ' und den leeren Ergebnisordner.' : '.');
}, 'click', false);
action('restore-data', 'Leeren Datenordner wählen', async () => {
  if (!restoreSource) return fail('Wählen Sie zuerst den Sicherungsordner.');
  restoreTarget = await chooseSeparate([privateHandle, releaseFolder?.directory, restoreSource, restoreResults], 'readwrite');
  return 'Leerer Datenordner gewählt.';
}, 'click', false);
action('restore-results', 'Leeren Ergebnisordner wählen', async () => {
  if (!restoreSource || !restoreNeedsResults) return fail('Ein Ergebnisordner ist erforderlich, sobald die gewählte Sicherung Freigaben enthält.');
  restoreResults = await chooseSeparate([privateHandle, releaseFolder?.directory, restoreSource, restoreTarget], 'readwrite');
  return 'Leerer Ergebnisordner gewählt.';
}, 'click', false);
action('system-restore', 'Vollständige Wiederherstellung', async () => {
  if (!restoreSource || !restoreTarget || restoreNeedsResults && !restoreResults) {
    return fail('Wählen Sie den Sicherungsordner und die benötigten leeren Zielordner.');
  }
  if (!confirm('Wiederherstellung in die ausgewählten leeren Ordner starten?')) return 'Die Wiederherstellung wurde abgebrochen.';
  const result = await fullRestore(asReader(restoreSource, archiveLimit), openWriter(restoreTarget, archiveLimit),
    restoreResults && openWriter(restoreResults, archiveLimit), archiveProgress);
  restoreSource = restoreTarget = restoreResults = undefined;
  return number(result.files) + ' Teile wiederhergestellt. Öffnen Sie jetzt die neuen Ordner unter Cockpit.';
}, 'click', false);

function refreshHistory(id?: string) {
  batchChoices(batchList.map(info => [info.id, time(info.at) + ' · ' + info.source + ' · ' + number(info.files.length) + ' Dateien']), id);
}
action('batch-history', 'Importlauf öffnen', async () => {
  const info = batchList.find(run => run.id === select('batch-history').value);
  previousBatch = info && await batchJournal!.open(info);
  elapsed = null;
  resetProgress();
  return info ? 'Gespeicherte Messwerte geladen.' : 'Aktuelle Auswahl geöffnet.';
}, 'change', false);

function requireImport() {
  if (stopped) fail('Öffnen Sie den Datenordner erneut. Der letzte Import wurde an einer Speicherprüfung angehalten.');
  return requireLedger();
}
async function runBatch(items: Item[], source: BatchInfo['source'], track: (event: EventLog) => void,
    override?: { hash: string; correction: boolean }) {
  const store = requireImport();
  if (!items.length) return fail('Es wurden keine CSV-Dateien ausgewählt.');
  previousBatch = undefined;
  measured = items;
  for (const item of items) item.result = pending(item.meta);
  activeBatch = undefined;
  const bar = byId<HTMLProgressElement>('progress');
  const started = performance.now();
  bar.max = items.length;
  bar.value = 0;
  abortRequested = false;
  batchRunning = true;
  elapsed = 0;
  button('cancel').disabled = false;
  let activePhase = '';
  let details: { index: number; phase: string; started: number } | undefined;
  const endPhase = (read = 0, written = 0, rows = 0) => {
    if (details) track({ phase: details.phase, ms: performance.now() - details.started, read, written, rows, outcome: 'Info',
      message: details.phase + ' beendet.' });
  };
  const timer = window.setInterval(() => {
    elapsed = performance.now() - started;
    byId('batch-elapsed').textContent = number(elapsed / 1000) + ' s';
  }, 250);
  renderImport();
  try {
    const result = await execute(items, source, {
      ledger: store, journal: batchJournal!,
      parse: (file, onPhase) => worker({ file }, onPhase, true),
      progress: (index, step) => {
        if (step.phase === 'CSV-Zeilen gezählt') return;
        byId('progress-label').textContent = 'Datei ' + number(index + 1) + ' von ' + number(items.length);
        const phase = step.phase + (step.total ? ' · ' + number(step.done) + ' / ' + number(step.total) : '');
        byId('phase-label').textContent = phase;
        if (activePhase !== step.phase || details?.index !== index) {
          endPhase();
          details = { phase: step.phase, index, started: performance.now() };
          activePhase = step.phase;
          byId('measure-card').dataset.phase = step.phase;
        }
        if (items[index].result.state !== 'Läuft') {
          items[index].result.state = 'Läuft';
          renderImport();
        }
      },
      result: (index, item) => {
        endPhase(item.storedRead, item.written, item.readRows ?? 0);
        details = undefined;
        activePhase = '';
        bar.value = index + 1;
        track({ phase: 'Datei gesamt', ms: item.ms ?? 0, read: item.sourceRead + item.storedRead, written: item.written,
          rows: item.readRows ?? 0, outcome: item.state === 'Fehler' || item.state === 'Speicherung prüfen' ? 'Fehler' :
            item.state === 'Konflikt' || item.state === 'Abgebrochen' ? 'Warnung' : 'Info',
          message: [item.kind ?? 'CSV', item.execution ? date(item.execution) : '', item.state + '. ' + item.detail].filter(Boolean).join(' · ') });
        renderImport();
      },
      begun: info => {
        activeBatch = { info, results: [], end: null };
        batchList.unshift(info);
        refreshHistory();
      },
      aborted: () => abortRequested,
    }, override);
    activeBatch = result;
    stopped = result.end.state === 'Angehalten';
    if (stopped) fail('Import angehalten. Öffnen Sie den Datenordner erneut und prüfen Sie die gespeicherten Stände.');
    const sum = totals(result.results);
    const counters = number(sum.successful) + ' übernommen · ' + number(sum.duplicate) + ' Dubletten · ' +
      number(sum.errors) + ' Fehler · ' + number(sum.conflicts) + ' Konflikte · ' + number(sum.open) + ' offen.';
    if (result.end.state === 'Abgebrochen') return 'Sammelimport abgebrochen. ' + counters;
    if (sum.successful && (sum.errors || sum.conflicts || sum.unsupported)) return 'Teilweise erfolgreich. ' + counters;
    return 'Sammellauf beendet. ' + counters;
  } catch (error) {
    stopped = true;
    throw error;
  } finally {
    window.clearInterval(timer);
    batchRunning = false;
    elapsed = null;
    button('cancel').disabled = true;
    byId('progress-label').textContent = stopped ? 'Speicherung prüfen' : abortRequested ? 'Abbruch bestätigt' : 'Dateien geprüft';
    byId('phase-label').textContent = '';
    delete byId('measure-card').dataset.phase;
    renderImport();
  }
}
action('source-folder', 'Sammelimport', async track => {
  requireImport();
  const selected = await directoryPicker('read');
  folderSource = selected;
  await scanFolder(selected);
  return runBatch(files, 'Ordner', track);
});
action('run', 'Sammelimport', track => runBatch(files, folderSource ? 'Ordner' : 'Dateiauswahl', track));
action('refresh-source', 'Importordner aktualisieren', async track => {
  requireImport();
  if (!folderSource) return fail('Wählen Sie zuerst einen Importordner.');
  await scanFolder(folderSource);
  return runBatch(files, 'Ordner', track);
});
action('confirm-conflict', 'Abweichenden Stand prüfen', async track => {
  const selected = files[Number(select('conflict-file').value)];
  if (previousBatch || !selected?.conflictHash || !input('confirm-correction').checked) {
    return fail('Wählen Sie eine Konfliktdatei und bestätigen Sie die Übernahme.');
  }
  const store = requireImport();
  const correction = store.active().some(entry => entry.kind === selected.meta.kind && entry.execution === selected.meta.execution);
  const hash = selected.conflictHash;
  input('confirm-correction').checked = false;
  return runBatch([selected], 'Bestätigung', track, { hash, correction });
});
action('batch-export', 'Importbericht bereitstellen', () => {
  const current = previousBatch ?? activeBatch;
  if (!current) return fail('Wählen Sie zuerst einen gespeicherten Importlauf.');
  download('EWD-KA-Sammelimport.json', copyInfo(current.info, current.results, current.end));
  return 'Technischer Importbericht steht zum Herunterladen bereit.';
}, 'click', false);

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
  const message = 'Vergleich ' + date(previous.execution) + ' → ' + date(current.execution) + ' · ' +
    number(added) + ' neu, ' + number(removed) + ' nicht mehr enthalten, ' + number(changed) + ' geändert.';
  byId('comparison').textContent = message;
  return message;
});
action('backup', 'Sicherung erstellen', async () => {
  const store = requireLedger();
  if (!store.entries.length) return fail('Übernehmen Sie zuerst eine Testdatei.');
  download('EWD-KA-Historie-0.3.2.json', await store.backup());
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
  byId('policy-result').textContent = number(planned.length) + ' aktive Stände wären für eine Archivprüfung vorzumerken.';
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

function displayStaff() {
  table(byId('staff-versions'), ['Monat', 'Fälle', 'Minuten je Fall', 'Produktive Stunden je Stelle',
    'Verfügbare Stellen', 'Zugang je Woche', 'Gewünschter Abgang je Woche'], staffPlans.map(item =>
    [date(item.month + '-01'), number(item.cases), number(item.minutes), number(item.hoursPerFte),
      number(item.availableFte), number(item.arrivals), number(item.departures)]), 'Noch keine Szenario-Eingaben vorhanden.');
}

action('designer-save', 'Board-Entwurf speichern', async () => {
  const next = { revision: design.revision + 1, boards: designer.boards() };
  requireLedger().assertReadableHistory();
  designFiles = await storeDesign(privateFolder!, next, designFiles);
  design = next;
  return 'Layout ' + design.revision + ' gespeichert. Erstellen Sie einen neuen Freigabeentwurf, um es zu veröffentlichen.';
});
action('staff-save', 'Szenario speichern', async () => {
  requireLedger().assertReadableHistory();
  const fields = ['cases', 'minutes', 'hoursPerFte', 'availableFte', 'arrivals', 'departures'];
  const plan = checkedStaff({ month: staffMonth.value(), ...Object.fromEntries(fields.map(field => {
    const control = input('staff-' + field);
    return [field, control.value === '' ? null : control.valueAsNumber];
  })) });
  modelFiles = await storeStaff(privateFolder!, plan, modelFiles);
  staffPlans = [...staffPlans.filter(item => item.month !== plan.month), plan].sort((a, b) => a.month.localeCompare(b.month));
  displayStaff();
  return 'Szenario gespeichert. Werten Sie die Historie mit den neuen Eingaben erneut aus.';
});
const optionsFingerprint = () => json([select('plan-choice').value, planDate.value(), reportDate.value(), modelFiles]);

function viewAudit(current: Audit) {
  const missing = types.filter(kind => current.gaps[kind].length);
  byId('gaps').textContent = missing.length ? 'Fehlende Wochen ab Montag: ' +
    missing.map(kind => kind + ' ' + current.gaps[kind].map(isoWeek).join(', ')).join(' · ') : 'Keine Lücke zwischen erfassten Wochen erkannt.';
  table(byId('audit'), ['Erfasst am', ...types, 'Rechnungen im Stand', 'Neu', 'Geändert', 'Gesamtrechnung (bekannte Beträge)'],
    current.series.map(row => [date(row.execution), ...types.map(kind => number(row.totals[kind])), number(row.deltaStock),
      number(row.newInvoices), number(row.changedInvoices), money(row.amounts)]), 'Keine erfassten Stände.');
  table(byId('quality'), ['Erfasst am', 'Voriger KA_003-Stand', '003 Zu / Ab', '003 Fehler / Sperrwechsel', 'Voriger KA_006-Stand', '006 Zu / Ab',
    '006 Statuswechsel', '003→001', '003→006', 'Mehrfachtreffer', 'Vertrag abweichend / fehlt', 'Datum prüfen',
    '001 ↔ 006 Rechnungs-ID', 'Widerspruch / ohne Treffer', 'Aufträge ohne Treffer', 'Altersabweichungen'],
    current.series.map(row => [date(row.execution), date(row.orderChanges?.previous),
      [row.orderChanges?.in, row.orderChanges?.out].map(x => number(x ?? null)).join(' / '),
      [row.orderChanges?.statusChanges, row.orderChanges?.blocks].map(x => number(x ?? null)).join(' / '),
      date(row.unpostedChanges?.previous), [row.unpostedChanges?.in, row.unpostedChanges?.out].map(x => number(x ?? null)).join(' / '),
      number(row.unpostedChanges?.statusChanges ?? null), number(row.links.order001), number(row.links.order006), number(row.links.multi),
      number(row.links.mismatch) + ' / ' + number(row.links.unknownContract), number(row.links.chronology), number(row.links.invoiceMatches),
      number(row.links.invoiceConflicts) + ' / ' + number(row.links.invoiceUnassigned), number(row.links.noMatch), number(row.ageChecks)]), 'Keine geprüften Stände.');
  table(byId('dimensions'), ['Erfasst am', 'Gelieferte Gesellschaft', 'Gelieferte Sparte', 'Testaufträge'],
    current.series.flatMap(row => row.dimensions.map(group => [date(row.execution), group.company ?? 'Unbekannt',
      group.sector ?? 'Unbekannt', number(group.count)])), 'In KA_003 sind keine Testgruppen vorhanden.');
  table(byId('forecast'), ['Erfasst am', 'Gewicht', 'Monatsvorschau', 'Davon Monatsende', 'Unendlich (Zeilen / Gewicht)', 'Offen (Zeilen / Gewicht)'],
    current.series.filter(row => row.forecast).map(row => {
      const result = row.forecast!;
      return [date(row.execution), exactCount(result.weight), exactCount(result.regular), exactCount(result.monthEnd),
        number(result.infiniteRows) + ' / ' + exactCount(result.infinite), number(result.openRows) + ' / ' + exactCount(result.open)];
    }), 'Noch kein Forecast-Export vorhanden.');
}
async function runAnalysis(track: (event: EventLog) => void, referenceFilter?: Filter) {
  const store = requireLedger();
  await store.assertUnchanged();
  const active = store.active();
  const period = monthField.value();
  if (!period) fail('Geben Sie einen gültigen Vorschaumonat im Format MM.JJJJ ein.');
  if (!active.length) return fail('Übernehmen Sie zuerst KA-Dateien.');
  const started = performance.now(), read = store.io.read;
  let readMs = 0, index = 0;
  const url = URL.createObjectURL(new Blob([__KA_WORKER__], { type: 'text/javascript' }));
  let instance: Worker | undefined;
  let result: { audit: Audit; kpi: Calculation };
  try {
    instance = new Worker(url);
    const send = <T>(task: unknown) => new Promise<T>((resolve, reject) => {
      instance!.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result);
      instance!.onerror = () => reject(new Error('Die Analyse im Hintergrund wurde unterbrochen.'));
      instance!.postMessage(task);
    });
    const choice = select('plan-choice').value as PlanChoice;
    if (choice === 'fixed' && !planDate.value()) fail('Wählen Sie einen gültigen Planstichtag.');
    const asOf = reportDate.value();
    if (asOf === null || asOf && asOf < active[0].execution) fail('Wählen Sie einen gültigen Berichtsstichtag ab dem ersten Import.');
    const firstPlan = new Map(store.entries.filter(entry => entry.kind === 'KA_005' && entry.previous === null)
      .map(entry => [entry.execution, entry]));
    await send({ month: period, filter: select('frist').value as Fristart | '', referenceFilter,
      model: { planChoice: choice, planDate: planDate.value(), asOf, staffPlans } });
    while (index < active.length) {
      const execution = active[index].execution;
      const partitions: Partition[] = [], originalPlans: Partition[] = [];
      const readStarted = performance.now();
      while (active[index]?.execution === execution) {
        status('Gespeicherte Teststände werden gelesen · ' + (index + 1) + ' / ' + active.length);
        const entry = active[index++];
        partitions.push(await store.load(entry));
        const first = firstPlan.get(execution);
        if (choice === 'first' && entry.kind === 'KA_005' && first && first.id !== entry.id) originalPlans.push(await store.load(first));
      }
      readMs += performance.now() - readStarted;
      await send({ partitions, originalPlans });
    }
    result = await send<typeof result>({ finish: true });
  } finally {
    instance?.terminate();
    URL.revokeObjectURL(url);
  }
  await store.assertUnchanged();
  const rows = active.reduce((sum, entry) => sum + entry.rows, 0);
  track({ phase: 'Partitionen lesen', ms: readMs, read: store.io.read - read, written: 0,
    rows, outcome: 'Info', message: 'Aktive Stände gelesen und geprüft.' });
  track({ phase: 'Analyse und Übergabe', ms: performance.now() - started - readMs, read: 0, written: 0,
    rows, outcome: 'Info', message: 'Testmengen und Zuordnungen berechnet.' });
  if (!referenceFilter) {
    audit = result.audit;
    reference = result.kpi;
    auditFingerprint = fingerprint();
    auditInputs = optionsFingerprint();
    viewAudit(result.audit);
    for (const [field, values] of Object.entries(result.kpi.dimensions)) {
      options(select('ref-' + field), [['', 'Alle'], ...values.filter((value): value is string => value !== null)
        .map((value): [string, string] => [value, value])]);
    }
  }
  byId('reference-preview').replaceChildren(renderGrid(alphaOverview, result.kpi.report));
  const groups = result.kpi.groups;
  const previous = result.kpi.report.series.backlog?.at(-1)?.values.interval != null;
  table(byId('reference-groups'), ['Fehlergrund (privat)', 'Anfang', 'Zugang', 'Wechsel hinein', 'Abgang', 'Wechsel hinaus', 'Ende'],
    groups.map(({ name, changes }) => [name ?? 'Ohne Fehlergrund', ...[changes.before, changes.incoming, changes.shiftIn,
      changes.outgoing, changes.shiftOut].map(value => number(previous ? value : null)), number(changes.after)]), 'Keine KA_003-Stände erfasst.');
  return number(result.audit.series.length) + ' Stichtage ausgewertet.' +
    (referenceFilter ? ' Die Filterung gilt für die private KA_003-Vorschau.' : '');
}
action('calculate', 'Analyse', track => runAnalysis(track));
action('reference-filter', 'KA_003-Vorschau', track => {
  const keys = ['company', 'sector', 'version', 'invoiceType', 'locked', 'error'] as const;
  const filter = Object.fromEntries(keys.map(key => [key, select('ref-' + key).value]).filter(([, value]) => value));
  return runAnalysis(track, filter);
});


async function requireDraft() {
  await requireImport().assertUnchanged();
  if (!draft || draft.fingerprint !== fingerprint() || draft.draft.layout !== layout || draft.draft.design?.revision !== design.revision || draft.model !== json(modelFiles)) {
    return fail('Speichern Sie einen Entwurf für den aktuellen Stand und das gewählte Layout.');
  }
  return draft.draft;
}
action('draft', 'Entwurf speichern', async () => {
  await requireLedger().assertUnchanged();
  if (!audit || auditFingerprint !== fingerprint() || auditInputs !== optionsFingerprint() || audit.filter !== '' ||
      audit.month !== monthField.value() || select('frist').value !== '') {
    return fail('Werten Sie den aktuellen Stand mit allen Fristarten aus.');
  }
  const saved = { fingerprint: auditFingerprint, model: json(modelFiles), draft: checkedDraft(makeDraft(audit, layout, reference?.report, design)) };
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
  const released = await publish(folder, await requireDraft(), simulate);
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
  const { marker, payload } = await prepare(await requireDraft(), previous + 1);
  download('EWD-KA-Ergebnisse-V' + marker.generation + '-' + marker.id.slice(0, 8) + '.json',
    json({ format: 'ewd-ka-view-package-1', marker, payload }));
  return 'Ergebnispaket Version ' + marker.generation + ' steht zum Herunterladen bereit.';
});
action('rollback', 'Rückfall', async () => {
  const folder = resultFolder();
  const state = await releases(folder);
  const earlier = state.versions.find(item => item.id === select('versions').value);
  if (!earlier || state.versions[0] === earlier) return fail('Wählen Sie eine frühere, intakte Version.');
  const released = await publish(folder, { rows: earlier.rows, month: earlier.month, layout: earlier.layout,
    ...(earlier.kpi ? { kpi: earlier.kpi } : {}), ...(earlier.design ? { design: earlier.design } : {}) }, false, earlier.id);
  foundVersions = await releases(folder);
  return 'Rückfall als Version ' + released!.generation + ' veröffentlicht.';
});
function readableBatch(batch: BatchSnapshot) {
  const sum = totals(batch.results);
  return ['Importlauf ' + time(batch.info.at) + ' · ' + (batch.end?.state ?? 'Unterbrochen'),
    number(sum.successful) + ' übernommen · ' + number(sum.duplicate) + ' Dubletten · ' + number(sum.errors) +
      ' Fehler · ' + number(sum.conflicts) + ' Konflikte · ' + number(sum.open) + ' offen',
    'Dateigröße ' + bytes(sum.selectedBytes) + ' · Gelesene Zeilen ' + number(sum.readRows),
    ...batch.results.map(item => (item.kind ?? 'CSV') + ' · ' + (item.execution ? date(item.execution) : '—') + ' · ' +
      bytes(item.size) + ' · ' + item.state + ' · ' + localeMessage(item.detail)), ''];
}
action('report', 'Bericht bereitstellen', () => {
  const summary = journal.slice(-60).map(entry => time(entry.time) + ' · ' + entry.outcome + ' · ' + localeMessage(entry.message));
  download('EWD-KA-Pruefbericht-0.3.2.txt', '\ufeff' + [
    'EWD Dashboard 0.3.2 · Lesbarer Prüfbericht · Testdaten',
    'Browser: ' + (navigator.userAgent.includes('Edg/') ? 'Microsoft Edge' : navigator.userAgent.includes('Chrome/') ? 'Chrome / Chromium' : 'Anderer Browser'),
    'Speicher: ' + (memory ? 'Fenster' : 'ausgewählter Ordner'),
    ...(previousBatch || activeBatch ? readableBatch((previousBatch ?? activeBatch)!) : []),
    'Geöffnete Historienstände: ' + (ledger?.entries.length ?? 0),
    'Letzte geprüfte Freigabe: ' + (foundVersions?.versions[0]?.generation ?? 'Keine'),
    'Fehler im Protokoll: ' + journal.filter(item => item.outcome === 'Fehler').length,
    '', ...summary, '', 'Bitte beide Prüfberichte vor der Weitergabe prüfen.',
  ].join('\r\n'), 'text/plain;charset=utf-8');
  return 'Lesbarer Bericht steht zum Herunterladen bereit.';
}, 'click', false);
action('technical', 'Protokoll bereitstellen', () => {
  download('EWD-KA-Technisches-Protokoll-0.3.2.json', json({ version: '0.3.2', protocol: location.protocol,
    browser: navigator.userAgent, medium: memory ? 'Fenster' : 'Ausgewählter Ordner', unreadableLogs, events: journal }));
  return 'Technisches Protokoll steht zum Herunterladen bereit.';
}, 'click', false);
navigate();
render();

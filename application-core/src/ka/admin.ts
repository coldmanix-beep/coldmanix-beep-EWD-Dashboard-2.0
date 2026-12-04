import { freezeProjection, savedFrozen, saveFrozen } from './freeze';
import { kaFinanceV2, financeSettings, minorUnits, saveFinance, type Finance } from './finance';
import { archiveIntake, archiveTarget } from './intake-archive';
import { dimensionLabels, mappingColumns, readMappings, saveMapping, targets, type Dimension, type Mappable, type Mapping } from './mappings';
import { kpis, pointsFor } from './kpi';
import { checkScope, initPilot, profileLabel, readScope, type Profile, type Scope } from './profiles';
import { rememberFolders, permittedFolders } from './handle-store';
import { checkedPolicy, latestRun, runWeek, savedPolicy, saveWeeklyValue, defaultWeekPolicy,
  type WeekPolicy, type WeekRun, type SourceFile } from './weekly';
import { defaultDesign, readBoardSettings, storeDesign, storeStaff, type Design } from './board-settings';
import { layoutDesigner } from './layout-designer';
import { checkedStaff, type PlanChoice, type StaffPlan } from './planning';
import { backupIncludesResults, fullBackup, fullRestore } from './full-backup';
import { renderCatalog, renderGrid } from './kpi-view';
import { alphaOverview, title } from './widget-config';
import type { Calculation } from './kpi';
import type { Filter } from './snapshots';
import { fail, isLayout, isRecord, json, newId, type FileWriter } from '../contracts';
import { asReader, directoryPicker, readText, roleFile, roleText, type Directory } from '../files';
import { chooseWritable, openWriter, type FolderWriter } from '../write-files';
import { byId, download, element, options, status, table, userError } from '../ui';
import { boards, widgets } from './boards';
import { KaLedger, seal, unseal, type Log, type Policy } from './ledger';
import { checkedDraft, makeDraft, prepare, publish, releases, type Draft } from './publication';
import { addAmounts, cell, identity, planMonth, rowKey, types, type Kind, type Parsed, type Partition } from './schema';
import { week, weekGaps, type Audit } from './analysis';
import type { ModelOptions } from './business';
import type { Fristart } from './forecast';
import { bytes, date, exactCount, isoWeek, message as localeMessage, money, number, time } from '../locale';
import { BatchJournal, ImportSystemError, copyInfo, execute, pending, queue, states, totals, type BatchInfo, type BatchSnapshot, type Item } from './batch';
import { batchChoices, displayRows, fileTable, importSummary } from './import-view';
import { pickPlan, plusDays, schedule, shiftMonth } from './planning';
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
let sourceHandle: Directory | undefined;
let rootHandle: Directory | undefined;
let archiveHandle: Directory | undefined;
let pilotScope: Scope | null = null;
let weeklyRun: WeekRun | undefined;
let weekAbort: AbortController | undefined;
let mappingFiles: string[] = [];
let mappingRules: Mapping[] = [];
let finance: Awaited<ReturnType<typeof financeSettings>> = { names: [], latest: undefined, approved: undefined, effective: kaFinanceV2 };
const analysisConfiguration = () => json([modelFiles, mappingFiles, finance.names]);

const profile = () => select('profile-mode').value as Profile;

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
let auditRules = '';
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
const reviewDate = dateField('review-date', 'date');
const designer = layoutDesigner((_section, items) => byId('designer-preview-area').replaceChildren(
  renderGrid(items, reference?.report ?? { version: 1, series: {} }, '', '', undefined, undefined, !pilotScope)));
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
    catch { stop(); reject(new ImportSystemError('Der Verarbeitungsdienst konnte nicht gestartet werden.')); return; }
    if (cancellable) {
      cancel = () => { stop(); reject(new DOMException('Abbruch', 'AbortError')); };
    }
    instance.onmessage = ({ data }) => {
      if (data.progress) { progress(data.progress); return; }
      stop();
      if (data.error) reject(data.system ? new ImportSystemError(data.error) : new Error(data.error));
      else resolve(data.result);
    };
    instance.onerror = () => { stop(); reject(new ImportSystemError('Die Hintergrundverarbeitung konnte nicht abgeschlossen werden.')); };
    try { instance.postMessage(task); }
    catch { stop(); reject(new ImportSystemError('Die Datei konnte nicht an die Hintergrundverarbeitung übergeben werden.')); }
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
  select('profile-mode').disabled = Boolean(ledger);
  byId('root-status').textContent = rootHandle ? 'Stammordner verbunden · ' + profileLabel(profile()) : 'Stammordner fehlt.';
  byId('week-folders').textContent = (sourceHandle ? 'Eingang verbunden' : 'Eingang fehlt') + ' · ' +
    (privateHandle ? 'Datenordner verbunden' : 'Datenordner fehlt') + ' · ' + (releaseFolder ? 'Ergebnisse verbunden' : 'Ergebnisordner fehlt');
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
const lockedActions = new Set(['source-folder', 'run', 'refresh-source', 'confirm-conflict', 'restore', 'publish', 'simulate',
  'rollback', 'layout-save', 'designer-save', 'staff-save', 'mapping-save', 'finance-draft', 'finance-approve', 'finance-withdraw', 'freeze-projection', 'week-save-policy', 'policy-save', 'system-backup']);
const writerLock = () => 'ewd-ka-write:' + (pilotScope?.id ?? privateHandle?.name ?? 'temporary');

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
    try {
      const operation = () => fn(track);
      message = lockedActions.has(id) && privateHandle && navigator.locks ?
        await navigator.locks.request(writerLock(), { ifAvailable: true }, lock => lock ? operation() :
          fail('Ein anderes Fenster bearbeitet diesen Arbeitsstand. Versuchen Sie es nach Abschluss erneut.')) : await operation();
    }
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
async function compatibleDirectories(a: Directory | undefined, b: Directory | undefined) {
  if (a && b && (await a.resolve(b) !== null || await b.resolve(a) !== null)) {
    fail('Eingang, Datenordner und Ergebnisordner müssen getrennt sein.');
  }
}
function selectedProfile() {
  byId('profile-label').textContent = profileLabel(profile());
  byId('profile-hint').textContent = profile() === 'pilot' ?
    'Wählen Sie den Dashboard-Stammordner im intern genehmigten, geschützten Firmenbereich. Ergebnisse und Berichte bleiben dort.' :
    'Verwenden Sie für diesen Betriebsstand ausschließlich synthetische Dateien.';
}
select('profile-mode').addEventListener('change', selectedProfile);
selectedProfile();

async function openWorkspace(folder: FolderWriter, provision: boolean) {
  await compatibleDirectories(folder.directory, sourceHandle);
  await compatibleDirectories(folder.directory, releaseFolder?.directory);
  let scope: Scope | null = null;
  if (profile() === 'pilot') {
    scope = provision ? await initPilot(folder) : await readScope(folder);
    if (!scope) return fail('Wählen Sie den zuvor eingerichteten Pilot-Datenordner.');
  } else await checkScope(folder, null);
  if (releaseFolder) await checkScope(releaseFolder, scope);
  const next = await connect(folder);
  pilotScope = scope;
  privateHandle = folder.directory;
  rootHandle = archiveHandle = undefined;
  memory = false;
  select('profile-mode').disabled = true;
  weeklyRun = await latestRun(folder).catch(() => undefined);
  const settings = await savedPolicy(folder).catch(() => undefined);
  displayWeekPolicy(settings?.policy ?? defaultWeekPolicy);
  displayWeek();
  await displayBackup();
  return next;
}

async function openResults(folder: FolderWriter, provision: boolean) {
  await compatibleDirectories(folder.directory, sourceHandle);
  await compatibleDirectories(folder.directory, privateHandle);
  const selected: FolderWriter = { ...folder, read: name => readTextHandle(folder.directory, name) };
  if (profile() === 'pilot' && !pilotScope) return fail('Wählen Sie zuerst den geschützten Pilot-Datenordner.');
  if (pilotScope && provision) await initPilot(selected, pilotScope.id);
  await checkScope(selected, pilotScope);
  const scan = await releases(selected);
  if (scan.versions.some(version => Boolean(version.pilot) !== Boolean(pilotScope))) {
    return fail('Der Ergebnisordner enthält Freigaben eines anderen Betriebsprofils.');
  }
  releaseFolder = selected;
  rootHandle = archiveHandle = undefined;
  foundVersions = scan;
}
async function readTextHandle(folder: Directory, name: string) {
  return readText(await (await folder.getFileHandle(name)).getFile(), 8 * 1024 * 1024);
}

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
  const mapping = await readMappings(folder);
  const financeRules = await financeSettings(folder);
  const frozen = await savedFrozen(folder);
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
  mappingFiles = mapping.names;
  mappingRules = mapping.rules;
  finance = financeRules;
  byId('freeze-state').textContent = number(frozen.items.length) + ' Prognosen im geschützten Datenordner.';
  byId('frist-audit-table').replaceChildren();
  byId('finance-preview-table').replaceChildren();
  displayFinance();
  displayMapping();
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
  if (profile() === 'pilot' && !confirm('Liegen alle drei Ordner im intern genehmigten, geschützten Firmenbereich?')) {
    return 'Die Einrichtung des lokalen Echtdatenpiloten wurde abgebrochen.';
  }
  const chosen = await chooseWritable('workspace', [releaseFolder?.directory, sourceHandle].filter((item): item is Directory => Boolean(item)), true);
  const next = await openWorkspace(chosen, true);
  return 'Datenordner geöffnet. ' + next.entries.length + ' gespeicherte Stände.' +
    (next.rejected ? ' Registerfehler: ' + next.rejected + '. Weitere Änderungen sind gesperrt.' : '') +
    (unreadableLogs ? ' Einige Protokolle waren beschädigt.' : '');
});
action('memory', 'Test im Fenster starten', async () => {
  if (profile() === 'pilot') return fail('Ein Echtdatenpilot braucht getrennte dauerhafte Ordner.');
  if (pilotScope) return fail('Öffnen Sie zum Wechsel des Betriebsprofils eine neue Admin-Sitzung.');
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
  rootHandle = archiveHandle = undefined;
  weeklyRun = undefined;
  memory = true;
  select('profile-mode').disabled = true;
  return 'Test im Fenster geöffnet. Sichern Sie die Historie vor dem Schließen.';
});
action('release-folder', 'Ergebnisordner öffnen', async () => {
  if (profile() === 'pilot' && !pilotScope) return fail('Wählen Sie zuerst den geschützten Pilot-Datenordner.');
  await openResults(await chooseWritable('results', [privateHandle, sourceHandle].filter((item): item is Directory => Boolean(item)), true), true);
  return 'Ergebnisordner geöffnet.';
}, 'click', false);

const childNames = ['01_ADMIN', '02_IMPORT', '03_DATA', '04_RELEASE', '05_UPDATE', '06_ARCHIV', '07_BACKUP', '08_DOKUMENTATION'] as const;
async function rootChildren(root: Directory) {
  const handles = new Map<string, Directory>();
  for (const name of childNames) {
    try { handles.set(name, await root.getDirectoryHandle(name) as Directory); }
    catch (error) {
      if (error instanceof DOMException && ['NotFoundError', 'TypeMismatchError'].includes(error.name)) {
        return fail('Im Stammordner fehlt der Unterordner ' + name + '. Prüfen Sie die Paketstruktur.');
      }
      throw error;
    }
  }
  for (const [name, handle] of handles) {
    const path = await root.resolve(handle);
    if (path?.length !== 1 || path[0] !== name) return fail('Die Ordnerrolle ' + name + ' ist nicht eindeutig.');
  }
  return handles;
}
async function connectRoot(root: Directory, provision = false) {
  const dirs = await rootChildren(root);
  const data = openWriter(dirs.get('03_DATA')!, 192 * 1024 * 1024);
  const results = openWriter(dirs.get('04_RELEASE')!, 8 * 1024 * 1024);
  if (!(await data.names()).includes(roleFile) || await data.read(roleFile) !== roleText('workspace') ||
      !(await results.names()).includes(roleFile) || await results.read(roleFile) !== roleText('results')) {
    return fail('Die Kennzeichnungen von 03_DATA und 04_RELEASE fehlen oder stimmen nicht. Verwenden Sie die vollständige Paketstruktur.');
  }
  let scope = await readScope(data);
  const existingResultScope = await readScope(results);
  if (profile() === 'pilot' && provision && !existingResultScope) {
    const programs = ['Dashboard.html', 'P2-Dashboard.html'];
    if ((await results.names()).some(name => name !== roleFile && !programs.includes(name))) {
      return fail('Für die Einrichtung benötigt der Echtdatenpilot einen neuen Ergebnisordner.');
    }
    scope ??= await initPilot(data);
    await initPilot(results, scope.id, programs);
  }
  if (profile() === 'pilot' && !scope) return fail('Der Stammordner ist noch nicht als Echtdatenpilot eingerichtet.');
  if (profile() === 'synthetic' && scope) return fail('Wählen Sie für diesen Stammordner das lokale Pilotprofil.');
  await checkScope(results, scope);
  const scan = await releases(results);
  if (scan.versions.some(version => Boolean(version.pilot) !== Boolean(scope))) return fail('Die Freigaben gehören zu einem anderen Betriebsprofil.');
  await connect(data);
  select('profile-mode').disabled = true;
  privateHandle = data.directory;
  releaseFolder = results;
  foundVersions = scan;
  pilotScope = scope;
  rootHandle = root;
  sourceHandle = dirs.get('02_IMPORT');
  archiveHandle = dirs.get('06_ARCHIV');
  memory = false;
  weeklyRun = await latestRun(data).catch(() => undefined);
  const settings = await savedPolicy(data).catch(() => undefined);
  displayWeekPolicy(settings?.policy ?? defaultWeekPolicy);
  displayWeek();
  return 'Stammordner verbunden. Starten Sie den Wochenimport.';
}
action('dashboard-root', 'Stammordner verbinden', async () => {
  const pilot = profile() === 'pilot';
  const root = await directoryPicker('readwrite');
  if (pilot && !confirm('Liegt dieser Dashboard-Ordner vollständig im intern genehmigten, geschützten Firmenbereich?')) {
    return 'Die Einrichtung des lokalen Echtdatenpiloten wurde abgebrochen.';
  }
  return connectRoot(root, pilot);
}, 'click', false);

action('week-source', 'Eingangsordner verbinden', async () => {
  const folder = await directoryPicker('read');
  await compatibleDirectories(folder, privateHandle);
  await compatibleDirectories(folder, releaseFolder?.directory);
  sourceHandle = folder;
  rootHandle = archiveHandle = undefined;
  return 'Eingangsordner verbunden. Sie können den Wochenlauf starten.';
}, 'click', false);
action('week-remember', 'Browser-Freigaben speichern', async () => {
  if (!input('remember-consent').checked) return fail('Bestätigen Sie zuerst, dass dauerhaft gespeicherte Ordnerzugriffe erlaubt sind.');
  if (!privateHandle || !sourceHandle || !releaseFolder) return fail('Verbinden Sie zuerst alle drei Ordner.');
  await rememberFolders(profile(), rootHandle ? { root: rootHandle } : { data: privateHandle, source: sourceHandle, results: releaseFolder.directory });
  return 'Ordnerzugriffe hinterlegt. Sie gelten im Browser, solange dessen Berechtigung erteilt ist.';
}, 'click', false);
action('week-forget', 'Browser-Freigaben vergessen', async () => {
  await rememberFolders(profile(), null);
  input('remember-consent').checked = false;
  return 'Hinterlegte Browser-Freigaben entfernt.';
}, 'click', false);
async function reconnect() {
  const folders = await permittedFolders(profile());
  if (!folders) return 'Keine gespeicherten Ordnerzugriffe für dieses Betriebsprofil.';
  if (folders.root && !rootHandle) return connectRoot(folders.root);
  if (!privateHandle && folders.data) {
    const workspace = openWriter(folders.data, 192 * 1024 * 1024);
    if (await workspace.read(roleFile) !== roleText('workspace')) return fail('Der gespeicherte Datenordner ist nicht mehr gültig.');
    await openWorkspace(workspace, false);
  }
  if (!releaseFolder && folders.results) {
    const results = openWriter(folders.results, 8 * 1024 * 1024);
    if (await results.read(roleFile) !== roleText('results')) return fail('Der gespeicherte Ergebnisordner ist nicht mehr gültig.');
    await openResults(results, false);
  }
  if (!sourceHandle && folders.source) {
    await compatibleDirectories(folders.source, privateHandle);
    await compatibleDirectories(folders.source, releaseFolder?.directory);
    sourceHandle = folders.source;
  }
  return privateHandle && releaseFolder && sourceHandle ? 'Drei Ordner verbunden. Starten Sie den Wochenimport.' :
    'Wählen Sie die fehlenden Ordner erneut aus. Der Browser hat sie nicht dauerhaft freigegeben.';
}
action('week-reconnect', 'Ordner wieder verbinden', reconnect, 'click', false);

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
  const folder = await chooseSeparate([privateHandle, releaseFolder.directory, sourceHandle, archiveHandle], 'readwrite');
  const files = await fullBackup(privateFolder!, releaseFolder, openWriter(folder, archiveLimit), __KA_VERSION__, archiveProgress);
  await saveWeeklyValue(privateFolder!, 'backup', { at: new Date().toISOString(), files,
    latestEntry: requireLedger().entries.at(-1)?.id ?? null });
  await displayBackup();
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
  if (pilotScope) return fail('Pilotdaten und Prüfberichte bleiben in den geschützten Ordnern. Nutzen Sie dort die vollständige Ordnersicherung.');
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
  if (pilotScope) return fail('Pilotdaten und Prüfberichte bleiben in den geschützten Ordnern. Nutzen Sie dort die vollständige Ordnersicherung.');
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
    'Verfügbare Stellen', 'Zugang je Woche', 'Gewünschter Abgang je Woche', 'Mindestwochen', 'Mindestfälle'], staffPlans.map(item =>
    [date(item.month + '-01'), number(item.cases), number(item.minutes), number(item.hoursPerFte),
      number(item.availableFte), number(item.arrivals), number(item.departures), number(item.risk?.weeks), number(item.risk?.cases)]), 'Noch keine Szenario-Eingaben vorhanden.');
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
  const weeks = input('staff-risk-weeks'), cases = input('staff-risk-cases');
  const risk = weeks.value !== '' || cases.value !== '' ? { weeks: weeks.valueAsNumber, cases: cases.valueAsNumber } : undefined;
  const plan = checkedStaff({ month: staffMonth.value(), ...(risk ? { risk } : {}), ...Object.fromEntries(fields.map(field => {
    const control = input('staff-' + field);
    return [field, control.value === '' ? null : control.valueAsNumber];
  })) });
  modelFiles = await storeStaff(privateFolder!, plan, modelFiles);
  staffPlans = [...staffPlans.filter(item => item.month !== plan.month), plan].sort((a, b) => a.month.localeCompare(b.month));
  displayStaff();
  return 'Szenario gespeichert. Werten Sie die Historie mit den neuen Eingaben erneut aus.';
});
const optionsFingerprint = () => json([select('plan-choice').value, planDate.value(), reportDate.value(), analysisConfiguration()]);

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
async function computeAnalysis(store: KaLedger, period: string, filter: Fristart | '',
    model: ModelOptions, referenceFilter?: Filter, signal?: AbortSignal, progress?: (done: number, total: number) => void) {
  await store.assertUnchanged();
  const active = store.active().filter(entry => !model.asOf || entry.execution <= model.asOf);
  if (!active.length) return fail('Übernehmen Sie zuerst KA-Dateien.');
  const started = performance.now(), read = store.io.read;
  let readMs = 0, index = 0;
  const url = URL.createObjectURL(new Blob([__KA_WORKER__], { type: 'text/javascript' }));
  let instance: Worker | undefined;
  let result: { audit: Audit; kpi: Calculation };
  try {
    instance = new Worker(url);
    const send = <T>(task: unknown) => new Promise<T>((resolve, reject) => {
      if (signal?.aborted) { reject(signal.reason); return; }
      const interrupt = () => reject(signal!.reason);
      signal?.addEventListener('abort', interrupt, { once: true });
      const cleanup = () => signal?.removeEventListener('abort', interrupt);
      instance!.onmessage = ({ data }) => { cleanup(); data.error ? reject(new Error(data.error)) : resolve(data.result); };
      instance!.onerror = () => { cleanup(); reject(new Error('Die Analyse im Hintergrund wurde unterbrochen.')); };
      instance!.postMessage(task);
    });
    const firstPlan = new Map(store.entries.filter(entry => entry.kind === 'KA_005' && entry.previous === null)
      .map(entry => [entry.execution, entry]));
    await send({ month: period, filter, referenceFilter, model });
    while (index < active.length) {
      signal?.throwIfAborted();
      const execution = active[index].execution;
      const partitions: Partition[] = [], originalPlans: Partition[] = [];
      const readStarted = performance.now();
      while (active[index]?.execution === execution) {
        progress?.(index + 1, active.length);
        const entry = active[index++];
        partitions.push(await store.load(entry));
        signal?.throwIfAborted();
        const first = firstPlan.get(execution);
        if (model.planChoice === 'first' && entry.kind === 'KA_005' && first && first.id !== entry.id) originalPlans.push(await store.load(first));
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
  return { ...result, readMs, bytes: store.io.read - read, computeMs: performance.now() - started - readMs,
    rows: active.reduce((sum, entry) => sum + entry.rows, 0) };
}

async function runAnalysis(track: (event: EventLog) => void, referenceFilter?: Filter) {
  const store = requireLedger(), period = monthField.value();
  if (!period) return fail('Geben Sie einen gültigen Vorschaumonat im Format MM.JJJJ ein.');
  const choice = select('plan-choice').value as PlanChoice;
  if (choice === 'fixed' && !planDate.value()) fail('Wählen Sie einen gültigen Planstichtag.');
  const asOf = reportDate.value();
  const earliest = store.active()[0]?.execution;
  if (asOf === null || asOf && earliest && asOf < earliest) fail('Wählen Sie einen gültigen Berichtsstichtag ab dem ersten Import.');
  const policy = await savedPolicy(privateFolder!);
  const result = await computeAnalysis(store, period, select('frist').value as Fristart | '',
    { openEnd: true, planChoice: choice, planDate: planDate.value() ?? '', asOf, staffPlans, mappings: mappingRules, finance: finance.effective, financeRevision: finance.names.length }, referenceFilter, undefined,
    (done, total) => status('Gespeicherte Stände werden gelesen · ' + number(done) + ' / ' + number(total)));
  track({ phase: 'Partitionen lesen', ms: result.readMs, read: result.bytes, written: 0,
    rows: result.rows, outcome: 'Info', message: 'Aktive Stände gelesen und geprüft.' });
  track({ phase: 'Analyse und Übergabe', ms: result.computeMs, read: 0, written: 0,
    rows: result.rows, outcome: 'Info', message: 'Testmengen und Zuordnungen berechnet.' });
  if (!referenceFilter) {
    audit = result.audit;
    reference = result.kpi;
    auditFingerprint = fingerprint();
    auditInputs = optionsFingerprint();
    auditRules = json(policy.names);
    viewAudit(result.audit);
    for (const [field, values] of Object.entries(result.kpi.dimensions)) {
      options(select('ref-' + field), [['', 'Alle'], ...values.filter((value): value is string => value !== null)
        .map((value): [string, string] => [value, value])]);
    }
  }
  byId('reference-preview').replaceChildren(renderGrid(alphaOverview, result.kpi.report, '', '', undefined, undefined, !pilotScope));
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


action('frist-audit', 'Fristen im Plan prüfen', async () => {
  const store = requireImport();
  await store.assertUnchanged();
  const end = reportDate.value();
  const period = monthField.value();
  if (!period || end === null) return fail('Wählen Sie einen gültigen Vorschaumonat und Berichtsstichtag.');
  const available = store.active().filter(entry => entry.kind === 'KA_005' && (!end || entry.execution <= end));
  const choice = select('plan-choice').value as PlanChoice;
  const cutoff = end || available.at(-1)?.execution;
  const selected = cutoff ? pickPlan(available.map(entry => ({ date: entry.execution, entry })), cutoff, period, choice,
    planDate.value() ?? '')?.entry : undefined;
  if (!selected) return fail('Zu dieser Auswahl ist kein gespeicherter KA_005-Plan vorhanden.');
  const partition = await store.load(selected);
  const horizon = plusDays(shiftMonth(period, 12) + '-01', -1);
  const report = schedule(partition.rows, period + '-01', horizon);
  const alternative = schedule(partition.rows, period + '-01', horizon, { openEnd: true });
  const volume = (result: typeof report) => result.terms.reduce((sum, term) => sum + term.weight, 0);
  const rule = (await savedPolicy(privateFolder!)).policy.openEnd;
  byId('frist-sentinel').textContent = 'Termingewicht im Prüfhorizont · Ohne offenes Vertragsende: ' + number(volume(report)) +
    ' · Mit Vertragsgrenze 31.12.4999: ' + number(volume(alternative)) + ' · Freigegeben: ' + (rule ? 'mit Vertragsgrenze' : 'ohne offenes Vertragsende');
  await store.assertUnchanged();
  table(byId('frist-audit-table'), ['Originalfrist', 'Verarbeitungsstatus', 'Quellzeilen', 'Vertragsgewicht', 'Gewicht erzeugter Termine'],
    [...report.byRule].map(([key, stats]) => [JSON.parse(key)[0] || 'Leer', stats.status, number(stats.rows), number(stats.weight),
      number(stats.made)]), 'Keine Fristwerte gespeichert.');
  return 'Private Fristprüfung aus Plan vom ' + date(selected.execution) + ' bereit.';
}, 'click', false);

action('freeze-projection', 'Prognose einfrieren', async () => {
  const store = requireImport();
  await store.assertUnchanged();
  const day = audit?.series.at(-1)?.execution;
  if (!day || !reference || audit?.filter !== '' || auditInputs !== optionsFingerprint() || auditFingerprint !== fingerprint()) {
    return fail('Werten Sie zuerst den aktuellen Stand mit allen Fristarten aus.');
  }
  const policy = await savedPolicy(privateFolder!);
  if (json(policy.names) !== auditRules) return fail('Die fachlichen Regeln wurden geändert. Werten Sie den Stand erneut aus.');
  const calculation = freezeProjection(reference.report, day);
  const archive = {
    label: input('freeze-title').value.trim(), program: __KA_VERSION__, observedAsOf: day, requestedAsOf: reportDate.value(),
    input: store.active().filter(entry => entry.execution <= day).map(entry => ({ kind: entry.kind, execution: entry.execution, partition: entry.payloadHash })),
    openEnd: policy.policy.openEnd ?? false,
    plan: { choice: select('plan-choice').value, fixed: planDate.value() },
    model: modelFiles, finance: finance.names, mapping: mappingFiles, staffPlans, population: 'unfiltered',
    training: reference.training, kpi: Object.fromEntries(Object.entries(kpis).map(([id, definition]) => [id, definition.version])),
  };
  const quantity = await saveFrozen(privateFolder!, calculation, archive);
  draft = undefined;
  input('freeze-title').value = '';
  byId('freeze-state').textContent = number(quantity) + ' Prognosen im geschützten Datenordner.';
  return 'Prognose eingefroren. Veröffentlichen Sie einen neuen Entwurf oder starten Sie den Wochenimport.';
});
async function requireDraft() {
  await requireImport().assertUnchanged();
  const rules = await savedPolicy(privateFolder!);
  if (rules.names.length && draft?.model !== json([analysisConfiguration(), json(rules.names)])) {
    return fail('Prüfen Sie die aktuelle Fachregel und speichern Sie einen neuen Freigabeentwurf.');
  }
  if (json((await financeSettings(privateFolder!)).names) !== json(finance.names)) {
    return fail('Die Betragsdefinition wurde geändert. Verbinden Sie den Ordner erneut und werten Sie den Stand aus.');
  }
  if (!draft || draft.fingerprint !== fingerprint() || draft.draft.layout !== layout || draft.draft.design?.revision !== design.revision || ![analysisConfiguration(), json([analysisConfiguration(), json(rules.names)])].includes(draft.model ?? '')) {
    return fail('Speichern Sie einen Entwurf für den aktuellen Stand und das gewählte Layout.');
  }
  return draft.draft;
}
action('draft', 'Entwurf speichern', async () => {
  await requireLedger().assertUnchanged();
  if (json((await savedPolicy(privateFolder!)).names) !== auditRules || !audit || auditFingerprint !== fingerprint() || auditInputs !== optionsFingerprint() || audit.filter !== '' ||
      audit.month !== monthField.value() || select('frist').value !== '') {
    return fail('Werten Sie den aktuellen Stand mit allen Fristarten aus.');
  }
  const projections = await savedFrozen(privateFolder!);
  const saved = { fingerprint: auditFingerprint, model: json([analysisConfiguration(), auditRules]), draft: checkedDraft({ ...makeDraft(audit, layout, reference?.report, design),
    ...(projections.items.length ? { frozen: projections.items } : {}), ...(pilotScope ? { pilot: true } : {}) }) };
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
  await checkScope(folder, pilotScope);
  const proposal = await requireDraft();
  if (Boolean(proposal.pilot) !== Boolean(pilotScope)) return fail('Der Entwurf gehört zu einem anderen Betriebsprofil.');
  const released = await publish(folder, proposal, simulate);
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
  if (pilotScope) return fail('Pilot-Ergebnisse bleiben im geschützten Ergebnisordner. Der Paketdownload ist für synthetische Prüfungen vorgesehen.');
  const previous = journal.reduce((max, entry) =>
    Math.max(max, Number(/^Ergebnispaket Version (\d+) /.exec(entry.message)?.[1] ?? 0)), foundVersions?.highest ?? 0);
  const { marker, payload } = await prepare(await requireDraft(), previous + 1);
  download('EWD-KA-Ergebnisse-V' + marker.generation + '-' + marker.id.slice(0, 8) + '.json',
    json({ format: 'ewd-ka-view-package-1', marker, payload }));
  return 'Ergebnispaket Version ' + marker.generation + ' steht zum Herunterladen bereit.';
});
action('rollback', 'Rückfall', async () => {
  const folder = resultFolder();
  await checkScope(folder, pilotScope);
  const state = await releases(folder);
  const earlier = state.versions.find(item => item.id === select('versions').value);
  if (!earlier || state.versions[0] === earlier) return fail('Wählen Sie eine frühere, intakte Version.');
  const released = await publish(folder, { rows: earlier.rows, month: earlier.month, layout: earlier.layout,
    ...(earlier.kpi ? { kpi: earlier.kpi } : {}), ...(earlier.design ? { design: earlier.design } : {}), ...(earlier.frozen ? { frozen: earlier.frozen } : {}),
    ...(earlier.pilot ? { pilot: true } : {}), ...(earlier.weekly ? { weekly: earlier.weekly } : {}) }, false, earlier.id);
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
  if (pilotScope) return fail('Pilotdaten und Prüfberichte bleiben in den geschützten Ordnern. Nutzen Sie dort die vollständige Ordnersicherung.');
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
  if (pilotScope) return fail('Pilotdaten und Prüfberichte bleiben in den geschützten Ordnern. Nutzen Sie dort die vollständige Ordnersicherung.');
  download('EWD-KA-Technisches-Protokoll-0.3.2.json', json({ version: '0.3.2', protocol: location.protocol,
    browser: navigator.userAgent, medium: memory ? 'Fenster' : 'Ausgewählter Ordner', unreadableLogs, events: journal }));
  return 'Technisches Protokoll steht zum Herunterladen bereit.';
}, 'click', false);
navigate();
render();

function displayFinance() {
  byId('finance-profile').textContent = 'KA-Fachprofil 0.4.7 · Finanzdefinition 2 · Gesamtbetrag GESAMTRECHNUNG, Forderung −RESTBETRAG, Guthaben RESTBETRAG. Bestätigt durch Issue #23.';

  const definition = finance.latest;
  byId('finance-state').textContent = !definition ? 'Die finanziellen Kennzahlen warten auf eine Betragsdefinition.' :
    'Regelstand ' + number(finance.names.length) + ' · ' + ({
      draft: 'Entwurf zur Prüfung', approved: 'Fachlich bestätigt', withdrawn: 'Freigabe zurückgezogen',
    })[definition.status];
  if (!definition) return;
  select('finance-basis').value = definition.basis;
  select('finance-receivable-sign').value = definition.receivableSign;
  select('finance-credit-sign').value = definition.creditSign;
  input('finance-receivable').value = definition.receivable;
  input('finance-credit').value = definition.credit;
  input('finance-zero').checked = definition.includeZero;
}

action('finance-preview', 'Betragsspalte lokal prüfen', async () => {
  const store = requireImport();
  await store.assertUnchanged();
  const field = select('finance-basis').value;
  const rows = new Map<string, { category: string | null; amount: string | null; booked: boolean }>();
  for (const entry of store.active().filter(entry => entry.kind === 'KA_001')) {
    for (const row of (await store.load(entry)).rows) {
      rows.set(rowKey('KA_001', row), { category: cell('KA_001', row, 'Gutschrift/Forderung'),
        amount: cell('KA_001', row, field), booked: cell('KA_001', row, 'RECHNUNGSSTATUS')?.trim() === 'Gebucht' });
    }
  }
  await store.assertUnchanged();
  const category = new Map<string, { count: number; pos: bigint; neg: bigint; zero: number; invalid: number }>();
  for (const row of rows.values()) {
    if (!row.booked) continue;
    const label = row.category?.trim() || 'Ohne Bezeichnung';
    const group = category.get(label) ?? { count: 0, pos: 0n, neg: 0n, zero: 0, invalid: 0 };
    category.set(label, group);
    const amount = minorUnits(row.amount);
    group.count++;
    if (amount === null) group.invalid++;
    else if (amount > 0n) group.pos += amount;
    else if (amount < 0n) group.neg += amount;
    else group.zero++;
  }
  const format = (cents: bigint) => {
    const magnitude = (cents < 0n ? -cents : cents).toString().padStart(3, '0');
    return money((cents < 0n ? '-' : '') + magnitude.slice(0, -2) + '.' + magnitude.slice(-2));
  };
  table(byId('finance-preview-table'), ['Originalbezeichnung', 'Gebuchte Rechnungen', 'Positive Summe',
    'Negative Summe', 'Nullbeträge', 'Fehlend oder genauer als Cent'],
  [...category].map(([label, group]) => [label, number(group.count), format(group.pos), format(group.neg),
    number(group.zero), number(group.invalid)]), 'Keine gebuchten Rechnungen im lokalen Bestand.');
  return 'Private Vorschau bereit.';
}, 'click', false);

function proposedFinance(): Finance {
  return { version: 1, status: 'draft', currency: 'EUR', basis: select('finance-basis').value as Finance['basis'],
    receivable: input('finance-receivable').value.trim(), credit: input('finance-credit').value.trim(),
    receivableSign: select('finance-receivable-sign').value as Finance['receivableSign'],
    creditSign: select('finance-credit-sign').value as Finance['creditSign'], includeZero: input('finance-zero').checked };
}
function financeAction(id: string, state: Finance['status']) {
  action(id, 'Betragsdefinition versionieren', async () => {
    await requireImport().assertUnchanged();
    if (state === 'draft') {
      // Preview drafts are private. Editing an active rule creates a new, unapproved revision.
      finance = await saveFinance(privateFolder!, proposedFinance(), finance.names);
    } else {
      const current = finance.latest;
      if (!current || (state === 'approved' && current.status !== 'draft')) return fail('Speichern Sie zuerst einen neuen Regelentwurf.');
      if (state === 'approved' && json(current) !== json(proposedFinance())) {
        return fail('Die Eingabefelder wurden geändert. Speichern Sie den geprüften Regelentwurf erneut.');
      }
      if (!input('finance-confirm').checked) return fail('Bestätigen Sie den fachlichen Prüfschritt.');
      finance = await saveFinance(privateFolder!, { ...current, status: state }, finance.names);
    }
    input('finance-confirm').checked = false;
    displayFinance();
    return 'Betragsdefinition versioniert gespeichert.';
  });
}
financeAction('finance-draft', 'draft');
financeAction('finance-approve', 'approved');
financeAction('finance-withdraw', 'withdrawn');

function displayMapping() {
  table(byId('mapping-list'), ['Exporttyp', 'Merkmal', 'Quellwert (privat)', 'Freigegebene Gruppe'], mappingRules.map(rule =>
    [rule.kind, dimensionLabels[rule.dimension], rule.raw, targets[rule.dimension][rule.code] ?? 'Unbekannt']), 'Keine lokalen Zuordnungen erfasst.');
}
function mappingSource() {
  const columns = mappingColumns[select('mapping-kind').value as Mappable];
  options(select('mapping-dimension'), Object.entries(columns).map(([field, column]) =>
    [field, dimensionLabels[field as Dimension] + ' · ' + column]));
  mappingTargets();
}
function mappingTargets() {
  const labels = targets[select('mapping-dimension').value as Dimension];
  options(select('mapping-target'), [['', 'Unbekannt / Freigabe zurückziehen'], ...Object.entries(labels)]);
}
select('mapping-kind').addEventListener('change', mappingSource);
select('mapping-dimension').addEventListener('change', mappingTargets);
mappingSource();
action('mapping-save', 'Freigegebene Zuordnung speichern', async () => {
  await requireImport().assertUnchanged();
  if (!input('mapping-confirm').checked) return fail('Bestätigen Sie zuerst die interne fachliche Freigabe der Zuordnung.');
  const result = await saveMapping(privateFolder!, { kind: select('mapping-kind').value, dimension: select('mapping-dimension').value,
    raw: input('mapping-raw').value.trim(), code: select('mapping-target').value }, mappingFiles);
  mappingRules = result.rules;
  mappingFiles = result.names;
  displayMapping();
  input('mapping-raw').value = '';
  input('mapping-confirm').checked = false;
  return 'Zuordnung versioniert gespeichert. Sie gilt bei der nächsten Auswertung.';
});

action('review-source', 'Quellstand lokal prüfen', async () => {
  const store = requireImport();
  await store.assertUnchanged();
  const kind = select('review-kind').value as Kind, asOf = reviewDate.value();
  if (asOf === null) return fail('Geben Sie einen gültigen Kontrollstichtag ein.');
  const latest = store.active().findLast(entry => entry.kind === kind && (!asOf || entry.execution <= asOf));
  if (!latest) return fail('Für diesen Exporttyp gibt es bis zur Auswahl keinen gespeicherten Stand.');
  const { rows } = await store.load(latest);
  await store.assertUnchanged();
  const fields: Record<Kind, string[]> = {
    KA_001: ['EXPORT_TYP', 'RECHNUNGSSTATUS', 'Gutschrift/Forderung', 'RECHNUNGSART'],
    KA_003: ['Abrechnungsmonat', 'Überfällig in Monaten', 'Abrechnungssperre', 'Rechnungsart', 'Fehlergrund'],
    KA_005: ['FRIST', 'ABLESEART'],
    KA_006: ['EXPORT_TYP', 'RECHNUNGSSTATUS', 'FEHLERGRUND', 'Gutschrift/Forderung', 'RECHNUNGSART'],
  };
  const summary: string[][] = [
    ['Ausführungsstichtag', date(latest.execution)],
    [kind === 'KA_005' ? 'Eindeutige Vertragsgruppen' : 'Eindeutige Schlüssel', number(rows.length)],
    ['Identische Zeilen im Export', number(latest.duplicates)],
  ];
  if (kind === 'KA_003') {
    const months = rows.map(row => cell(kind, row, 'Abrechnungsmonat'));
    summary.push(['Planmonat fehlt', number(months.filter(month => !month?.trim()).length)],
      ['Planmonat ungültig', number(months.filter(month => month?.trim() && !planMonth(month)).length)]);
  }
  if (kind === 'KA_005') {
    summary.push(['Gesamtgewicht', exactCount(rows.reduce((sum, row) => sum + BigInt(row[0]!), 0n).toString())]);
  }
  table(byId('review-summary'), ['Quellprüfung', 'Ergebnis'], summary, 'Kein Quellstand.');
  const review = [];
  for (const field of fields[kind]) {
    const tally = new Map<string, { count: number; amounts: (string | null)[]; weight: bigint }>();
    for (const row of rows) {
      const original = cell(kind, row, field)?.trim() || 'Leer';
      const item = tally.get(original) ?? { count: 0, amounts: [], weight: 0n };
      item.count++;
      if ((kind === 'KA_001' || kind === 'KA_006') && field === 'Gutschrift/Forderung') {
        item.amounts.push(cell(kind, row, 'GESAMTRECHNUNG'));
      }
      if (kind === 'KA_005') item.weight += BigInt(row[0]!);
      tally.set(original, item);
    }
    for (const [label, { count, amounts, weight }] of tally) {
      review.push([field, label, number(count), kind === 'KA_005' ? exactCount(String(weight)) : '—', money(addAmounts(amounts))]);
    }
  }
  table(byId('review-fields'), ['Originalfeld', 'Wert', 'Zeilen', 'Vertragsgewicht', 'Gelieferte Summe GESAMTRECHNUNG'], review, 'Keine Feldwerte erfasst.');
  return 'Private Quellprüfung bereit.';
}, 'click', false);

const reviewMeasures = ['KA-W001', 'KA-W014', 'KA-W020', 'KA-W021', 'KA-W022', 'KA-W040', 'KA-W041', 'KA-W042'];
options(select('review-metric'), [['rows', 'Normalisierte Zeilen des zuletzt gespeicherten Exports'],
  ['weight', 'KA_005 · Gesamtgewicht'], ['regular', 'KA_005 · terminierbares Gewicht in der Vorschau'],
  ['infinite', 'KA_005 · Gewicht unendlicher Fristen'], ['intersection', 'Gemeinsame KA_003-/006-Aufträge'],
  ...reviewMeasures.map((key): [string, string] => [key, title(key)])]);
options(select('review-kind'), values(types));
action('review-run', 'Lokale Referenz vergleichen', async () => {
  const store = requireImport();
  await store.assertUnchanged();
  const expected = input('review-expected').valueAsNumber;
  if (!Number.isSafeInteger(expected) || expected < 0) return fail('Geben Sie einen geprüften, nichtnegativen Kontrollwert ein.');
  const key = select('review-metric').value, kind = select('review-kind').value as Kind;
  const asOf = reviewDate.value();
  if (asOf === null) return fail('Geben Sie einen gültigen Kontrollstichtag ein.');
  let actual: number | null, day: string;
  if (key === 'rows') {
    const entry = store.active().findLast(item => item.kind === kind && (!asOf || item.execution <= asOf));
    if (!entry) return fail('Dieser Exporttyp wurde noch nicht übernommen.');
    await store.load(entry);
    actual = entry.rows;
    day = entry.execution;
  } else {
    const release = asOf ? undefined : (await releases(resultFolder())).versions[0];
    const review = asOf ? await computeAnalysis(store, asOf.slice(0, 7), '', {
      asOf, mappings: mappingRules, finance: finance.effective, financeRevision: finance.names.length, staffPlans,
      openEnd: true,
    }) : undefined;
    const report = review?.kpi.report ?? release?.kpi;
    if (!report) return fail('Für den Vergleich wird eine geprüfte KA-Freigabe benötigt.');
    if (['weight', 'regular', 'infinite'].includes(key)) {
      const row = review ? review.audit.series.filter(item => item.forecast).map(item => ({ date: item.execution, forecast: item.forecast })).at(-1) :
        release?.rows.findLast(item => item.forecast);
      if (!row?.forecast) return fail('Für KA_005 steht kein gewichteter Stand zur Verfügung.');
      const value = Number(row.forecast[key as 'weight' | 'regular' | 'infinite']);
      actual = Number.isSafeInteger(value) ? value : null;
      day = row.date;
    } else {
      const definition = kpis[key === 'intersection' ? 'KA-Q-JOIN' : key];
      const point = pointsFor(report, definition).at(-1);
      if (!point) return fail('Die Kennzahl hat noch keine Daten.');
      actual = point.values[key === 'intersection' ? 'intersection' : definition.measure];
      day = point.date;
    }
  }
  if (actual == null) return fail('Für diesen Stichtag gibt es keinen vergleichbaren Wert.');
  await saveWeeklyValue(privateFolder!, 'review', { key, kind: key === 'rows' ? kind : null, day, expected, actual,
    difference: actual - expected, at: new Date().toISOString() });
  byId('review-result').textContent = (key === 'rows' ? kind + ' · Zeilen' : select('review-metric').selectedOptions[0].textContent) + ' · ' + date(day) +
    ' · Referenz ' + number(expected) + ' · Anwendung ' + number(actual) + ' · Abweichung ' + number(actual - expected);
  return 'Kontrollwert lokal geprüft. Das Ergebnis steht im privaten Prüfbericht.';
});
async function displayBackup() {
  const name = (await privateFolder!.names()).filter(file => /^ka-week-backup-[0-9]{13}-[a-f0-9]{32}\.json$/.test(file)).sort().at(-1);
  const backup = name ? await unseal(await privateFolder!.read(name)).catch(() => undefined) : undefined;
  byId('backup-freshness').textContent = isRecord(backup) && typeof backup.at === 'string' ?
    'Letzte verifizierte Vollsicherung: ' + time(backup.at) +
      (backup.latestEntry === ledger?.entries.at(-1)?.id ? ' · Importstand unverändert.' : ' · Seither wurden weitere Importstände gespeichert.') :
    'Noch kein bestätigter Vollsicherungsbeleg für diesen Arbeitsstand.';
}

function displayWeekPolicy(policy: WeekPolicy) {
  select('week-invoice-mode').value = policy.invoiceMode;
  input('week-open-end').checked = true;
  input('week-open-end').disabled = true;
  for (const kind of types) {
    input('week-offset-' + kind).value = String(policy.deliveries[kind].offset);
    select('week-frequency-' + kind).value = policy.deliveries[kind].cadence;
    input('week-min-' + kind).value = String(policy.limits?.[kind].minimum ?? '');
    input('week-max-' + kind).value = String(policy.limits?.[kind].maximum ?? '');
  }
}
function displayWeek() {
  const result = weeklyRun;
  if (ledger && privateFolder) void displayBackup().catch(() => {});
  byId('week-outcome').textContent = result ?
    ({ PASS: 'Bestanden', WARN: 'Bestanden mit Hinweisen', BLOCK: 'Angehalten' })[result.status] +
    ' · ' + time(result.at) + (result.week ? ' · ' + isoWeek(result.week) : '') : 'Noch kein gespeicherter Wochenlauf.';
  byId('week-detail').textContent = result ? 'Geprüfte Kennzahlen: ' + number(result.checkedKpis) +
    ' · Vorherige Freigabe: ' + number(result.previous) + ' · Bestätigte Freigabe: ' + number(result.released) +
    ' · Dauer: ' + number(result.ms / 1000) + ' s' : '';
  byId('week-notes').replaceChildren(...(result?.notes ?? []).map(note => element('li', localeMessage(note))));
  const archive = result?.archive ?? [];
  byId('archive-counts').textContent = archive.length ? number(archive.filter(item => item.state === 'archived').length) +
    ' archiviert · ' + number(archive.filter(item => item.state !== 'archived').length) + ' Archivierung offen' : '';
  table(byId('week-archive'), ['Exporttyp', 'Stichtag', 'Archivstatus'], archive.map(item =>
    [item.kind, date(item.execution), item.detail]), 'Keine Archivvorgänge in diesem Lauf.');
  table(byId('week-sources'), ['Exporttyp', 'Geprüfter Quelltag'], types.map(kind =>
    [kind, date(result?.sources[kind])]), 'Noch keine überprüfte Lieferung.');
  table(byId('week-files'), ['Exporttyp', 'Ausgeführt am', 'ISO-Woche', 'Kodierung', 'Dateigröße', 'Gelesene Zeilen', 'Übernommene Zeilen', 'Dauer', 'Ergebnis', 'Hinweis'],
    (result?.batch?.results ?? []).map(file => [file.kind ?? '—', date(file.execution), file.execution ? isoWeek(file.execution) : '—', file.encoding ?? '—', bytes(file.size),
      number(file.readRows), number(file.acceptedRows), number(file.ms === null ? null : file.ms / 1000) + ' s', file.state, localeMessage(file.detail)]),
    'Keine Dateien in diesem Lauf verarbeitet.');
  table(byId('week-phases'), ['Phase', 'Dauer in Sekunden', 'Partitionen gelesen', 'Partitionen geschrieben'],
    (result?.steps ?? []).map(step => [step.phase, number(step.ms / 1000), bytes(step.read), bytes(step.written)]),
    'Noch keine Messungen.');
}
action('week-save-policy', 'Lieferregel speichern', async () => {
  await requireImport().assertUnchanged();
  const bound = (id: string) => input(id).value ? input(id).valueAsNumber : null;
  const policy = checkedPolicy({ version: 1,
    openEnd: true,
    limits: Object.fromEntries(types.map(kind => [kind, { minimum: bound('week-min-' + kind), maximum: bound('week-max-' + kind) }])),
 invoiceMode: select('week-invoice-mode').value,
    deliveries: Object.fromEntries(types.map(kind => [kind, { offset: input('week-offset-' + kind).valueAsNumber,
      cadence: select('week-frequency-' + kind).value }])) });
  await saveWeeklyValue(privateFolder!, 'policy', policy);
  return 'Lieferregel gespeichert. Sie gilt ab dem nächsten Wochenlauf.';
});

async function weekFiles(directory: Directory, signal?: AbortSignal) {
  const files: SourceFile[] = [];
  let checked = 0;
  async function visit(folder: Directory, depth: number, prefix: string) {
    if (depth > 20) fail('Der Importordner ist zu tief verschachtelt. Wählen Sie kleinere Archivabschnitte.');
    for await (const [name, handle] of folder.entries()) {
      signal?.throwIfAborted();
      if (++checked > 20000 || files.length >= 10000) fail('Der Eingang enthält zu viele Einträge. Teilen Sie historische Lieferungen in kleinere Archivabschnitte.');
      if (handle.kind === 'directory') {
        await visit(handle as Directory, depth + 1, prefix + name + '/');
      } else {
        const reread = async () => (await folder.getFileHandle(name)).getFile();
        files.push({ file: /\.csv$/i.test(name) ? await reread() : new File([], name), reread,
          remove: () => folder.removeEntry(name), relativePath: prefix + name });
      }
    }
  }
  await visit(directory, 0, '');
  return files;
}
button('week-cancel').addEventListener('click', () => {
  weekAbort?.abort();
  button('week-cancel').disabled = true;
  byId('week-progress-label').textContent = 'Abbruch angefordert. Laufende Schreibprüfung wird beendet.';
});
async function launchWeek() {
  if (!privateHandle || !sourceHandle || !releaseFolder) {
    await reconnect().catch(() => {});
  }
  if (!privateHandle || !sourceHandle || !releaseFolder) return fail('Verbinden Sie zuerst Datenordner, Eingang und Ergebnisordner.');
  const store = requireImport(), workspace = privateFolder!, results = releaseFolder;
  const execution = async () => {
    const configuration = await savedPolicy(workspace);
    const boardSettings = await readBoardSettings(workspace);
    const settings = await store.settings();
    const mapping = await readMappings(workspace);
    const financial = await financeSettings(workspace);
    const projections = await savedFrozen(workspace);
    const matching = json([configuration.names, boardSettings.designs, boardSettings.models, settings.name, mapping.names, financial.names, projections.names]);
    const controller = new AbortController();
    const signal = controller.signal;
    weekAbort = controller;
    button('week-cancel').disabled = false;
    const bar = byId<HTMLProgressElement>('week-progress');
    bar.value = 0;
    try {
      if (rootHandle) {
        const dirs = await rootChildren(rootHandle);
        for (const [name, expected] of [['02_IMPORT', sourceHandle], ['03_DATA', privateHandle], ['04_RELEASE', results.directory], ['06_ARCHIV', archiveHandle]] as const) {
          if (!expected || !await dirs.get(name)!.isSameEntry(expected)) fail('Der Stammordner wurde geändert. Verbinden Sie ihn erneut.');
        }
      }
      const target = archiveHandle && archiveTarget(archiveHandle);
      const exclusive = Boolean(navigator.locks) && input('archive-exclusive').checked;
      const files = await weekFiles(sourceHandle!, signal);
      displayIntake(files);
      weeklyRun = await runWeek({ ledger: store, workspace, results, policy: configuration.policy, files,
        scope: pilotScope, frozen: projections.items, layout: settings.layout, design: boardSettings.design, staffPlans: boardSettings.staffPlans, mappings: mapping.rules, mappingRevision: mapping.names.length, signal,
        archive: target ? (source, entry) => archiveIntake(source, entry, workspace, target, signal, exclusive) : undefined,
        progress(phase, step, done, total) {
          bar.value = Math.max(0, step - 1) + (step === 6 ? 1 : total && done !== undefined ? done / total : 0);
          byId('week-progress-label').textContent = phase + (total && done !== undefined ? ' · ' + number(done) + ' / ' + number(total) : '');
        },
        async assertConfiguration() {
          const policy = await savedPolicy(workspace), boards = await readBoardSettings(workspace);
          if (json([policy.names, boards.designs, boards.models, (await store.settings()).name, (await readMappings(workspace)).names, (await financeSettings(workspace)).names, (await savedFrozen(workspace)).names]) !== matching) {
            fail('Die Einstellungen wurden während des Wochenlaufs geändert. Starten Sie erneut.');
          }
        },
        async parse(file, progress) {
          signal.throwIfAborted();
          const abort = () => cancel?.();
          signal.addEventListener('abort', abort, { once: true });
          try {
            return await worker({ file }, item => progress(item.phase, item.done, item.total), true);
          } finally { signal.removeEventListener('abort', abort); }
        },
        analyze: (cutoff, abortSignal) => computeAnalysis(store, cutoff.slice(0, 7), '',
          { openEnd: true, planChoice: 'before', asOf: cutoff, staffPlans: boardSettings.staffPlans, mappings: mapping.rules, finance: financial.effective, financeRevision: financial.names.length }, undefined, abortSignal,
          (done, total) => { byId('week-progress-label').textContent = 'Verifizierte Partitionen auswerten · ' + number(done) + ' / ' + number(total); }),
      });
      foundVersions = await releases(results);
      displayWeek();
      if (weeklyRun.status === 'BLOCK') return fail(weeklyRun.notes.at(-1) ?? 'Der Wochenlauf wurde angehalten.');
      return weeklyRun.released === weeklyRun.previous ? 'Die aktuelle Freigabe ist bereits vorhanden.' :
        'Version ' + number(weeklyRun.released) + ' automatisch veröffentlicht.';
    } finally { weekAbort = undefined; button('week-cancel').disabled = true; }
  };
  if (!navigator.locks) return execution();
  return navigator.locks.request(writerLock(), { ifAvailable: true },
    lock => lock ? execution() : fail('Ein anderes Fenster bearbeitet diesen Arbeitsstand. Versuchen Sie es nach Abschluss erneut.'));
}
action('week-run', 'KA-Import', launchWeek, 'click', false);
action('week-preview', 'Posteingang prüfen', async () => {
  if (!sourceHandle) return fail('Verbinden Sie zuerst den Dashboard-Stammordner.');
  displayIntake(await weekFiles(sourceHandle));
  return 'Posteingang geprüft. Starten Sie den Import für die Dateiprüfung.';
}, 'click', false);
function displayIntake(files: SourceFile[]) {
  table(byId('week-intake'), ['Datei', 'Exporttyp', 'Ausgeführt am', 'ISO-Woche', 'Dateigröße', 'Prüfstatus'],
    files.filter(({ file }) => /\.csv$/i.test(file.name)).map(({ file }) => {
      const match = identity(file.name);
      return [file.name, match?.kind ?? 'Unbekannt', date(match?.execution), match ? isoWeek(match.execution) : '—',
        bytes(file.size), match ? 'In der Warteschlange' : 'Dateiname nicht unterstützt'];
    }), 'Keine CSV-Dateien im Eingang.');
}
action('week-report', 'Wochenlauf-Protokoll bereitstellen', () => {
  if (!weeklyRun) return fail('Es ist noch kein Wochenlaufbericht vorhanden.');
  if (pilotScope) return fail('Der Bericht zum Echtdatenpilot liegt geprüft im privaten Arbeitsordner.');
  download('EWD-Wochenlauf.json', json(weeklyRun));
  return 'Wochenlaufbericht bereitgestellt.';
}, 'click', false);
displayWeek();

import { queryCubeBlockHistogram, readPeriodGroups, snapshotBalances, stagePeriodGroups, verifyCubeBlocks, type CubeSourceIndex } from './cube-blocks';
import { stageInvoiceCube } from './ka001-cube-stream';
import { stageSnapshotCube } from './ka-snapshot-cube-stream';
import { snapshotTransitions } from './snapshot-transitions';
import { riskOutlook } from './risk-outlook';
import { stagePlanCube } from './ka005-cube-stream';
import { orderRelations } from './order-relations-stream';
import { bookingRelations } from './booking-relations-stream';
import { orderBookingEvidence } from './order-booking-evidence-stream';
import { outputDateAccumulator, invoiceRegister, reduceOutputPeriodGroups } from './output';
import { invoiceVersions } from './invoice-history-spill';
import { historyLeafBytes } from '../csv-spill';
import { saveAssignments,type BaseAssignment } from './base-assignment';
import { localDate } from './schema';
import { activeReference } from '../lw/status-library';
import { lwTypes } from '../lw/headers';
import { calculateOrReuseSlices, type SlicedSource } from '../lw/sliced-history';
import { basePartIdentity, sameReferenceVersion } from '../export-contract';
import { hashFile } from '../csv-stream';
import { lwBoards } from '../lw/registry';
import { mountPlatform } from '../lw/admin';
import { readSettings as readPlatform } from '../lw/settings';
import { errorCoverageSession } from './error-coverage';
import { queryCube } from './cube';
import { activeTrace, RunTrace, ioMeasure, tagFile, type ProgressUnit } from '../io-metrics';
import { persistCheckpoint, persistMetric, readMetrics, renderMetrics } from './performance-view';
import './help';
import { classifyErrors, errorCatalog, errorCatalogVersion } from './error-catalog';
import './metric-fit';
import { deliveryText } from './delivery-view';
import { sourceRole, sourceStrategy, headerRevisionNumber, headerRevisions, filenameDiagnostic, filenamePatterns, exportContracts, contactAssignmentContract, type ActiveSource } from '../export-contract';
import { freezeProjection, savedFrozen, saveFrozen } from './freeze';
import { ensureKaProfile, kaFinanceV2, financeSettings, minorUnits, saveFinance, type Finance } from './finance';
import { archiveIntake, archiveTarget } from './intake-archive';
import { dimensionLabels, mappingColumns, readMappings, saveMapping, targets, type Dimension, type Mappable, type Mapping } from './mappings';
import { kpis, pointsFor, checkedReport, publicSeries } from './kpi';
import { checkScope, initPilot, profileLabel, readScope, type Profile, type Scope } from './profiles';
import { rememberFolders, permittedFolders } from './handle-store';
import { checkedPolicy, interruptedWeek, latestRun, runWeek, savedPolicy, saveWeeklyValue, defaultWeekPolicy,
  type WeekPolicy, type WeekRun, type IntakeRecord, type SourceFile } from './weekly';
import { defaultDesign, readBoardSettings, storeDesign, storeStaff, type Design } from './board-settings';
import { layoutDesigner } from './layout-designer';
import { checkedStaff, type PlanChoice, type StaffPlan } from './planning';
import { backupIncludesResults, fullBackup, fullRestore } from './full-backup';
import { renderCatalog, renderGrid } from './kpi-view';
import { alphaOverview, title } from './widget-config';
import type { Calculation } from './kpi';
import type { Filter, SnapshotPoint } from './snapshots';
import { digest, fail, isLayout, isRecord, json, newId, type FileWriter } from '../contracts';
import { asReader, directoryPicker, readText, roleFile, roleText, type Directory } from '../files';
import { chooseWritable, openWriter, type FolderWriter } from '../write-files';
import { byId, download, element, options, status, userError } from '../ui';
import { adminTable as table, type AdminCell } from './admin-table';
import { importTemplate } from './import-template';
import { boards, widgets } from './boards';
import { KaLedger, seal, unseal, type Entry, type Log, type Policy } from './ledger';
import { checkedDraft, makeDraft, prepare, publish, quarantineRelease, releaseIndex, type Draft } from './publication';
import { adapters, addAmounts, cell, identity, planMonth, rowKey, types, sourceTypes, kaTypes, type Kind, type Parsed, type Partition } from './schema';
import { week, weekGaps, analysisSession, type Audit } from './analysis';
import type { ModelOptions } from './business';
import type { Fristart } from './forecast';
import { bytes, date, exactCount, isoWeek, message as localeMessage, money, number, time } from '../locale';
import { BatchJournal, ImportSystemError, copyInfo, execute, pending, queue, states, totals, type BatchInfo, type BatchSnapshot, type Item } from './batch';
import { batchChoices, displayRows, fileTable, importSummary } from './import-view';
import { distributionFromCounts, expectedOutput, pickPlan, planActual, plusDays, schedule, shiftMonth, simulateWeek, staff, type Term } from './planning';
import { dateField } from './date-field';
import { initShell } from './shell';

declare const __KA_WORKER__: string;
declare const __KA_VERSION__: string;
declare const __KA_BUILD__: string;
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
let interruptedRun: Awaited<ReturnType<typeof interruptedWeek>>;
let weekAbort: AbortController | undefined;
let mappingFiles: string[] = [];
let mappingRules: Mapping[] = [];
let finance: Awaited<ReturnType<typeof financeSettings>> = { names: [], latest: undefined, approved: undefined, effective: kaFinanceV2 };
const analysisConfiguration = () => json([modelFiles, mappingFiles, finance.names]);

const profile = () => select('profile-mode').value as Profile;

let privateFolder: FileWriter | undefined;
let privateHandle: FolderWriter['directory'] | undefined;
let releaseFolder: FolderWriter | undefined;
let foundVersions: Awaited<ReturnType<typeof releaseIndex>> | undefined;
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
// One visible import surface and a guarded release-history exception area.
const fileException = element('details', '', 'card'); fileException.append(element('summary','Synthetischer Ausnahmeweg ohne Ordnerzugriff'), element('p','Nur für synthetische Tests: im Cockpit „Ohne Datenordner testen“ öffnen, CSV-Dateien auswählen und denselben Prüf-/Veröffentlichungslauf starten. Daten liegen nur bis zum Schließen im Fenster; kein Roharchiv. Historie vorher sichern.'));
fileException.append(byId('files').closest('label')!); const fileRun = element('button','Synthetische Auswahl prüfen und veröffentlichen'); fileRun.id='week-file-run'; fileException.append(fileRun); byId('wochenlauf').append(fileException);
const importHistory = element('details', '', 'card'); importHistory.id='import-history-area'; importHistory.append(element('summary','Dateiliste und gespeicherte Importläufe'), element('p','Gespeicherte Prüfungen einschließlich früherer Versionen. Suche, Ergebnisfilter, Sortierung und Seitenwechsel ändern keine Daten. Der aktuelle Import startet ausschließlich oben.')); importHistory.append(byId('measure-card'),byId('queue').closest('.card')!); byId('wochenlauf').append(importHistory);
const releaseExceptions = element('details', '', 'card');
releaseExceptions.append(element('summary', 'Veröffentlichungen und Wiederherstellung · geschützter Ausnahmebereich'));
const releasePanel = byId('release'); releasePanel.removeAttribute('data-panel'); releasePanel.hidden = false;
releaseExceptions.append(releasePanel); byId('data').append(releaseExceptions);
for (const id of ['publish', 'simulate']) { byId(id).hidden = true; byId<HTMLButtonElement>(id).disabled = true; }
initShell();
renderCatalog(byId('kpi-catalog'),table);

function navigate() {
  const route = location.hash;
  const requested = route === '#import' ? '#wochenlauf' : ['#release', '#sicherung'].includes(route) ? '#data' : route;
  if (location.hash === '#release') (byId('release').parentElement as HTMLDetailsElement).open = true;
  const panel = document.querySelector<HTMLElement>('section[data-panel]' + (/^#[a-z]+$/.test(requested) ? requested : '#cockpit'));
  if (!panel) return;
  const destination = route === '#sicherung' ? byId('backup-area') : route === '#release' ? byId('release') : panel;
  byId('breadcrumb').textContent = destination.querySelector('h1, h2')?.textContent ?? '';
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach(node => { node.hidden = node !== panel; });
  document.querySelectorAll<HTMLAnchorElement>('.nav-links a').forEach(anchor => {
    if (anchor.hash === route || (!route || route === '#wochenlauf') && anchor.hash === (route ? '#import' : '#cockpit')) anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  });
  if (destination !== panel) destination.scrollIntoView({ block: 'start' });
}
window.addEventListener('hashchange', navigate);
for(const kind of sourceTypes.filter(k=>!k.startsWith('KA_'))){const row=byId('week-offset-KA_001').closest('tr')!.cloneNode(true) as HTMLTableRowElement;row.querySelector('th')!.textContent=kind;for(const node of row.querySelectorAll<HTMLElement>('[id],[aria-label]')){if(node.id)node.id=node.id.replace('KA_001',kind);if(node instanceof HTMLInputElement && /week-(min|max)-/.test(node.id))node.removeAttribute('max');const label=node.getAttribute('aria-label');if(label)node.setAttribute('aria-label',label.replace('KA_001',kind));}byId('week-offset-KA_001').closest('tbody')!.append(row);}
options(select('policy-kind'), values(sourceTypes));
byId('registry').append(...boards.map(board => element('li', board.label + ' · ' +
  (board.id==='wechsel'?lwBoards.map(b=>b.label).join(', '):board.widgets.length ? board.widgets.map(widget => widgets[widget]).join(', ') : 'vorbereitet'))));

function requireLedger() { return ledger ?? fail('Wählen Sie unter Cockpit zuerst den Datenordner.'); }
function fingerprint() { return json(requireLedger().active().map(entry => entry.id)); }

function worker<T>(task: unknown, progress: (phase: Phase) => void, cancellable = false): Promise<T> {
  const url = URL.createObjectURL(new Blob([__KA_WORKER__], { type: 'text/javascript' }));
  return new Promise((resolve, reject) => {
    let instance: Worker;let workerIO=false;let staging:Promise<void>|undefined;let aborted=false;
    const stop = () => {
      if(workerIO&&activeTrace){activeTrace.pending--;workerIO=false;}instance?.terminate();
      URL.revokeObjectURL(url);
      cancel = undefined;
    };
    try { instance = new Worker(url); }
    catch { stop(); reject(new ImportSystemError('Der Verarbeitungsdienst konnte nicht gestartet werden.')); return; }
    if (cancellable) {
      cancel = () => {aborted=true;instance.terminate();const finish=()=>{stop();reject(new DOMException('Abbruch','AbortError'));};if(staging)staging.then(finish,finish);else finish();};
    }
    instance.onmessage = ({ data }) => {
      if(data.segment){staging=requireLedger().stage(data.segment.payload,data.segment.descriptor);staging.then(()=>{if(!aborted)instance.postMessage({segmentAck:true});},()=>{stop();reject(new ImportSystemError('Ein Importabschnitt konnte nicht bestätigt werden. Quelle erhalten und Datenordner erneut öffnen.'));});return;}
      if(data.ioStart){if(activeTrace){activeTrace.pending++;workerIO=true;}return;}
      if(data.phaseTiming){if(activeTrace)activeTrace.current.workerMs=(activeTrace.current.workerMs??0)+data.phaseTiming.ms;return;}
      if(data.io){const trace=activeTrace;if(trace&&workerIO){trace.pending--;workerIO=false;}if(trace)trace.record(trace.current,trace.value.currentFile||data.io.name,data.io.ms,data.io.read,0);return;}
      if(data.workerMs!==undefined&&activeTrace)activeTrace.current.workerMs=(activeTrace.current.workerMs??0)+data.workerMs;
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
  renderMetrics(byId('import-performance'));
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
  displayFinance();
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
  table(byId('inventory'), ['Typ', 'Wochen mit beobachteter Lieferung', 'Wochen ohne beobachtete Lieferung', 'Letzter Import', 'Partitionsgröße (Byte)', 'Zeilendubletten'],
    sourceTypes.map(kind => {
      const current = active.filter(entry => entry.kind === kind);
      const historical = all.filter(entry => entry.kind === kind);
      const storage = [...new Map(historical.map(entry => [entry.payloadHash, entry.totalStoredBytes??entry.storedBytes])).values()].reduce((a, b) => a + b, 0);
      return [kind, number(new Set(current.map(entry => week(entry.execution))).size), number(weekGaps(current.map(entry => entry.execution)).length),
        historical.length ? time(historical.at(-1)?.importedAt) : '—', number(storage), number(current.reduce((sum, entry) => sum + entry.duplicates, 0))];
    }), '');
  const activeIds = new Set(active.map(entry => entry.id));
  table(byId('history'), ['Typ', 'Quell-/BASE-Stichtag', 'Importzeit (MEZ/MESZ)', 'Zeilen', 'Version', 'Prüfsumme (Anfang)', 'Exportvertrag / Abdeckung'],
    all.slice(-300).reverse().map(entry => [entry.kind, date(entry.execution), time(entry.importedAt),
      number(entry.rows), activeIds.has(entry.id) ? entry.previous ? 'Aktive Korrektur' : 'Aktiv' : 'Historisch', entry.hash.slice(0, 10), entry.source ? deliveryText(entry.source) : 'Altbeleg: Rolle und Datumsbereiche werden aus der gespeicherten Partition ermittelt; Original-CSV nicht erforderlich.']), 'Noch keine Importe.');
  options(select('entry'), [...all].reverse().map(entry => [entry.id,
    entry.kind + ' · ' + date(entry.execution) + ' · ' + (activeIds.has(entry.id) ? entry.previous ? 'Korrektur · ' : 'Aktiv · ' : 'Historisch · ') +
    entry.id.slice(0, 6)]));
  options(select('versions'), (foundVersions?.versions ?? []).map(item => [item.id, 'Version ' + item.generation]));
  options(select('rejected-version'), (foundVersions?.invalidMarkers ?? []).map(item => [item.marker, 'Version ' + item.generation + ' · ' + item.marker.slice(16, 24)]));
  button('release-quarantine').disabled = !(foundVersions?.invalidMarkers.length);

  table(byId('release-history'), ['Version', 'Erstellt', 'Stände', 'Herkunft'],
    (foundVersions?.versions ?? []).map(item => [item.generation, time(item.at),
      number(item.rowCount), item.rollbackOf ? 'Rückfall' : 'Freigabe']), 'Keine geprüfte Version gefunden.');
  byId('release-status').textContent = (draft ? draft.fingerprint === fingerprint() && draft.draft.layout === layout ?
    'Geprüfter Entwurf gespeichert.' : 'Daten oder Layout wurden geändert. Werten Sie erneut aus und speichern Sie den Entwurf.' :
    'Noch kein gespeicherter Entwurf.') + (foundVersions?.rejected ? ' Beschädigte Versionen wurden übersprungen.' : '') +
    (foundVersions?.conflict ? ' Versionskonflikt im Ergebnisordner.' : '');
  renderLogs();
}

type EventLog = Omit<Log, 'id' | 'time'>;
const lockedActions = new Set(['source-folder', 'run', 'refresh-source', 'confirm-conflict', 'restore', 'publish', 'simulate',
  'rollback', 'layout-save', 'designer-save', 'staff-save', 'mapping-save', 'finance-draft', 'finance-approve', 'finance-withdraw', 'freeze-projection', 'week-save-policy', 'policy-save', 'system-backup', 'release-quarantine', 'lw-reference-activate', 'lw-reference-auto']);
const writerLock = () => 'ewd-ka-write:' + (pilotScope?.id ?? privateHandle?.name ?? 'temporary');

function action(id: string, label: string, fn: (track: (event: EventLog) => void) => Promise<string> | string, event = 'click', log = true) {
  byId(id).addEventListener(event, async () => {
    if (busy) { if(weekAbort && ['batch-history','compare','week-report','batch-export','report','technical'].includes(id)) { try { status(await fn(()=>{})); } catch(error) { status(userError(error),true); } } return; }
    busy = true;
    const controls = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input,select,button')]
      .filter(control => !control.disabled && !( ['week-run','week-resume','week-file-run','week-correction-run'].includes(id) && (control.closest('.nav-links') || control.id==='nav-toggle' || control.closest('#import-history-area') || control.closest('#import-performance') || ['compare','compare-kind','compare-from','compare-to'].includes(control.id)) ));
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
  interruptedRun = await interruptedWeek(folder,weeklyRun).catch(() => undefined);
  const settings = await savedPolicy(folder).catch(() => undefined);
  displayWeekPolicy(settings?.policy ?? defaultWeekPolicy);
  displayWeek();
  await displayBackup();
  return next;
}

async function openResults(folder: FolderWriter, provision: boolean) {
  await compatibleDirectories(folder.directory, sourceHandle);
  await compatibleDirectories(folder.directory, privateHandle);
  const selected: FolderWriter = { ...folder, read: (name, limitBytes) => readTextHandle(folder.directory, name, limitBytes) };
  if (profile() === 'pilot' && !pilotScope) return fail('Wählen Sie zuerst den geschützten Pilot-Datenordner.');
  if (pilotScope && provision) await initPilot(selected, pilotScope.id);
  await checkScope(selected, pilotScope);
  const scan = await releaseIndex(selected);
  if (scan.versions.some(version => Boolean(version.pilot) !== Boolean(pilotScope))) {
    return fail('Der Ergebnisordner enthält Freigaben eines anderen Betriebsprofils.');
  }
  releaseFolder = selected;
  rootHandle = archiveHandle = undefined;
  foundVersions = scan;
}
async function readTextHandle(folder: Directory, name: string, limitBytes = 64 * 1024 * 1024) {
  return readText(await (await folder.getFileHandle(name)).getFile(), Math.min(64 * 1024 * 1024, limitBytes), 'Ergebnisordner', name);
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
  const migratedProfile = await ensureKaProfile(folder);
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
  if (migratedProfile) byId('finance-profile').textContent = 'Fachprofil 0.4.7 einmalig übernommen. Historische lokale Regeln bleiben unverändert erhalten.';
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
  await readMetrics(folder);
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
  interruptedRun = undefined;
  memory = true; releaseFolder = undefined; sourceHandle = undefined; foundVersions = undefined; windowResults = undefined;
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
    try { handles.set(name, await ioMeasure('Betriebsordner öffnen',name,()=>root.getDirectoryHandle(name)) as Directory); }
    catch (error) {
      if (error instanceof DOMException && ['NotFoundError', 'TypeMismatchError'].includes(error.name)) {
        return fail('Im Stammordner fehlt der Unterordner ' + name + '. Prüfen Sie die Paketstruktur.');
      }
      throw error;
    }
  }
  for (const [name, handle] of handles) {
    const path = await ioMeasure('Ordnerrolle prüfen',name,()=>root.resolve(handle));
    if (path?.length !== 1 || path[0] !== name) return fail('Die Ordnerrolle ' + name + ' ist nicht eindeutig.');
  }
  return handles;
}
async function connectRoot(root: Directory, provision = false) {
  const dirs = await rootChildren(root);
  const data = openWriter(dirs.get('03_DATA')!, 192 * 1024 * 1024);
  const results = openWriter(dirs.get('04_RELEASE')!, 64 * 1024 * 1024);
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
  const scan = await releaseIndex(results);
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
  interruptedRun = await interruptedWeek(data,weeklyRun).catch(() => undefined);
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
  return 'Eingangsordner verbunden. Sie können den Importlauf starten.';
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
    const results = openWriter(folders.results, 64 * 1024 * 1024);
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
// Queue/worker/journal remain shared in runWeek; no second KA writing pipeline.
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
  const missing = kaTypes.filter(kind => current.gaps[kind].length);
  byId('gaps').textContent = missing.length ? 'Fehlende Wochen ab Montag: ' +
    missing.map(kind => kind + ' ' + current.gaps[kind].map(isoWeek).join(', ')).join(' · ') : 'Keine Lücke zwischen erfassten Wochen erkannt.';
  table(byId('audit'), ['Erfasst am', ...kaTypes, 'Rechnungen im Stand', 'Neu', 'Geändert', 'Gesamtrechnung (bekannte Beträge)'],
    current.series.map(row => [date(row.execution), ...kaTypes.map(kind => number(row.totals[kind])), number(row.deltaStock),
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
  const changes=reference?.report.cube?.sources.KA_001?.changes;const detail=byId('private-delivery-changes');if(changes)table(detail,['Lieferstichtag','Erstmals geliefert','Fachlich aktualisiert','Erneut beobachtet'],changes.observed.map(day=>{const values=queryCube(changes,{from:day,to:day});return[date(day),number((values as unknown as Record<string,number>).newIds),number((values as unknown as Record<string,number>).updatedIds),number((values as unknown as Record<string,number>).unchangedIds)];}),'Keine Lieferbewegungen.');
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
let kaAggregateCache:{key:string;audit:Audit;kpi:Calculation}|undefined;
type InvoiceSourceAnalysis={audit:Audit;kpi:Calculation;rows:number;cohort:Map<string,number>};
let invoiceSourceCache:{folder:FileWriter;key:string;value:InvoiceSourceAnalysis}|undefined;
type SnapshotKind='KA_003'|'KA_006';
type SnapshotResult={index:CubeSourceIndex;daily:SnapshotPoint[];weekly:SnapshotPoint[]};
const snapshotSourceCache=new Map<SnapshotKind,{folder:FileWriter;key:string;value:SnapshotResult}>();
let planBlockCache:{folder:FileWriter;key:string;index:CubeSourceIndex}|undefined;
type RelationResults = {
  orders: Awaited<ReturnType<typeof orderRelations>>;
  bookings: Awaited<ReturnType<typeof bookingRelations>>;
  orderEvidence: Awaited<ReturnType<typeof orderBookingEvidence>>;
};
type RelationCache<T> = {entry?:{folder:FileWriter;key:string;value:T}};
const orderRelationCache:RelationCache<RelationResults['orders']> = {};
const bookingRelationCache:RelationCache<RelationResults['bookings']> = {};
const orderEvidenceCache:RelationCache<RelationResults['orderEvidence']> = {};
const lwAggregateCache=new Map<string,{key:string;source:import('../lw/model').Source}>();
let pairAggregateCache:{key:string;overlap:import('../lw/model').LwCube['overlap']}|undefined;
const verifiedPieces=new Set<string>();
async function verifyEncodedPiece(entry:import('./ledger').Entry,text:string){
 const key=await digest(json([entry.kind,entry.execution,entry.payloadHash,entry.rows,entry.source]));
 if(verifiedPieces.has(key)){if(new TextEncoder().encode(text).length!==entry.storedBytes||await digest(text)!==entry.payloadHash)fail('Eine historische Partition ist verändert oder unvollständig.');return;}
 await worker({verifyPart:{entry,text}},()=>{});if(verifiedPieces.size>=10000)verifiedPieces.clear();verifiedPieces.add(key);
}
async function computeAnalysis(store: KaLedger, period: string, filter: Fristart | '',
    model: ModelOptions, referenceFilter?: Filter, signal?: AbortSignal, progress?: (done: number, total: number, label?: string, unit?: ProgressUnit) => void, publishSlices = false) {
  const started = performance.now(), read = store.io.read;
  await store.assertUnchanged();
  const platform=await readPlatform(privateFolder!);model={...model,lwOrdered:true,lwObservations:platform.value.observations,lwMappings:platform.value.mappings,lwMappingRevision:platform.value.mappingRevision??(platform.value.mappings.length?platform.value.revision:0)};
  const referenceChoices = store.entries.filter(entry => !model.asOf || entry.execution <= model.asOf);
  const reference = activeReference(referenceChoices, platform.value.referencePin && referenceChoices.some(entry => entry.id === platform.value.referencePin?.entry)
    ? platform.value.referencePin : null);
  const active = store.active().filter(entry => entry.kind !== 'REF_001' && (!model.asOf || entry.execution <= model.asOf));
  if (reference) active.push(reference);
  active.sort((a,b)=>{const category=(e:typeof a)=>e.kind==='REF_001'?0:e.kind.startsWith('KA_')?1:2;return category(a)-category(b)||(a.kind.startsWith('LW_')?(a.source?.structure||a.knowledgePolicy||(a.kind==='LW_002'&&(a.source?.dates.caseCreated?.future??0)>0)?a.importedAt:a.execution).localeCompare(b.source?.structure||b.knowledgePolicy||(b.kind==='LW_002'&&(b.source?.dates.caseCreated?.future??0)>0)?b.importedAt:b.execution):a.execution.localeCompare(b.execution));});
  if (!active.length) return fail('Übernehmen Sie zuerst gültige Exportdateien.');
  const experimental = publishSlices && Boolean(privateHandle) && !pilotScope;
  const invoiceInputs=active.filter(entry=>entry.kind==='KA_001');
  let streamedKa:InvoiceSourceAnalysis|undefined;
  let streamedKaFailure:string|undefined;
  async function verifyReusedInputs(kind:string,entries:Entry[]){
    let checked=0;
    for(const input of entries)for await(const {entry,text} of store.encodedParts(input)){
      signal?.throwIfAborted();
      if(new TextEncoder().encode(text).length!==entry.storedBytes||await digest(text)!==entry.payloadHash)
        fail('Ein vorhandener Quellabschnitt ist verändert oder unvollständig.');
      progress?.(++checked,0,kind+' · '+(kind==='KA_001'?'Vorhandene Rechnungsabschnitte prüfen':'Vorhandene Bestandsabschnitte prüfen'),'Partitionen');
    }
  }
  async function calculateInvoiceSource(dataFolder: NonNullable<typeof privateHandle>) {
    if(invoiceInputs.some(entry=>!['BASE','DELTA'].includes(entry.source?.content ?? '')))fail('Für KA_001 fehlt eine unterstützte BASE-/DELTA-Lieferrolle.');
    const entry=invoiceInputs.at(-1)!, newByOrdinal=new Map<number,number>();
    let rows=0,maxKeys=0,leaves=0;
    const daily=outputDateAccumulator(entry.execution);
    async function* latestInvoices(){
      for await(const {current} of invoiceVersions(invoiceInputs,store,dataFolder,signal,undefined,event=>{
        maxKeys=Math.max(maxKeys,event.keys);
        leaves=Math.max(leaves,event.leaf);
        progress?.(event.rows,0,'KA_001 · '+event.phase+' · Datensätze','Datensätze');
      },true,undefined,({current,previous})=>{
        if(!previous){
          rows++;
          newByOrdinal.set(current.ordinal,(newByOrdinal.get(current.ordinal)??0)+1);
        }
      })){
        const register=invoiceRegister(model.mappings,model.finance);
        register.add({kind:'KA_001',execution:invoiceInputs[current.ordinal].execution,rows:[current.row]});
        for(const invoice of register.rows()){
          daily.add(invoice);
          yield invoice;
        }
      }
    }
    const periodBlocks=await stagePeriodGroups(reduceOutputPeriodGroups(latestInvoices(),entry.execution,dataFolder,model.finance?.status==='approved',signal),privateFolder!);
    if(activeTrace){
      activeTrace.value.note='KA_001 Rechnungsindex · maximal '+maxKeys+' Schlüssel pro Blatt · '+leaves+' Blätter.';
      activeTrace.value.invoiceWindow={configuredLeafBytes:historyLeafBytes,observedMaxKeys:maxKeys,observedLeaves:leaves};
    }
    const empty=analysisSession(period,filter,model.openEnd);
    for(const input of invoiceInputs)empty.add([{kind:'LW_003',execution:input.execution,rows:[]}]);
    const audit=empty.finish();
    let stock=0;
    for(const [ordinal,row] of audit.series.entries()){
      stock+=newByOrdinal.get(ordinal)??0;
      row.totals.KA_001=invoiceInputs[ordinal].rows;
      row.deltaStock=stock;
    }
    const testBlockSize = new URLSearchParams(location.search).get('synthetic-cube-block-bytes');
    const invoiceCube = await stageInvoiceCube(invoiceInputs,store,dataFolder,privateFolder!,model.mappings ?? [],signal,
      testBlockSize ? Number(testBlockSize) : undefined,(phase,done)=>progress?.(done,0,'KA_001 · '+phase,phase.includes('Mustervergleich')?'Muster':phase.includes('Vertragszuordnungen')?'Zuordnungen':
        phase==='Ergebnisblöcke'?'Ergebnisblöcke':'Datensätze'));
    const invoice=daily.finish();
    if(invoice.stock!==rows)fail('Rechnungsbestand und privater Versionsindex widersprechen sich.');
    const confirmedOutput=[...invoice.dates.values()].reduce((sum,point)=>sum+point.issued,0);
    const kpi: Calculation = {
      report: checkedReport({version:2,profile:'ka-0.4.7-finance-v2',cube:{version:4,profile:'ka-0.4.7-finance-v2',sources:{}},cubeBlocks:{KA_001:invoiceCube},periodBlocks,series:{
        invoiceStats:[{date:entry.execution,values:{
          invoiceStock:rows,confirmedOutput,baseFiles:invoiceInputs.filter(e=>e.source?.content==='BASE').length,
          deltaFiles:invoiceInputs.filter(e=>e.source?.content==='DELTA').length,unknownDelivery:0,
          financeRevision:model.finance?.version===2?2:model.financeRevision??null,
          backtests:0,mae:null,
          future:invoice.future,missingDate:invoice.missingDate,missingBis:invoice.missingBis,
          negativeLag:invoice.negativeLag,lagMismatch:invoice.lagMismatch,
          p50:invoice.latency.p50,p75:invoice.latency.p75,p90:invoice.latency.p90,mean:invoice.latency.mean,samples:invoice.latency.count,
          ...Object.fromEntries(invoice.lagBins.map((count,i)=>['lag'+i,count])),
          ...Object.fromEntries(invoice.groupLatency),
        }}],
        created:[...invoice.created].sort(([a],[b])=>a.localeCompare(b)).map(([date,created])=>({date,values:{created}})),
        output:invoice.dates.size?[...invoice.dates].sort(([a],[b])=>a.localeCompare(b)).map(([date,values])=>({date,values:{type0:0,type1:0,type2:0,type3:0,type4:0,...values}})):
          [{date:entry.execution,values:{issued:0,type0:0,type1:0,type2:0,type3:0,type4:0}}],
      }}), training:invoice.latency, groups:[], dimensions:{},
    };
    await store.assertUnchanged();
    return {audit,kpi,rows,cohort:invoice.cohort};
  }
  if (experimental && invoiceInputs.length && privateHandle) {
    try {
      const key=await digest(json([__KA_VERSION__,invoiceInputs,period,filter,model.openEnd,model.mappings,model.finance,
        model.financeRevision,new URLSearchParams(location.search).get('synthetic-cube-block-bytes')]));
      let invoice:InvoiceSourceAnalysis|undefined;
      const cached=invoiceSourceCache;
      if(cached && cached.folder===privateFolder && cached.key===key){
        try {
          await verifyReusedInputs('KA_001',invoiceInputs);
          const report=cached.value.kpi.report;
          if(!report.cubeBlocks?.KA_001||!report.periodBlocks)fail('Der geprüfte Rechnungsindex ist unvollständig.');
          await verifyCubeBlocks(privateFolder!,report.cubeBlocks.KA_001,signal);
          for await(const _group of readPeriodGroups(privateFolder!,report.periodBlocks))signal?.throwIfAborted();
          invoice=structuredClone(cached.value);
          if(activeTrace)activeTrace.value.note='KA_001 · Geprüfte unveränderte Rechnungsergebnisse wiederverwendet.';
        } catch(error) {
          signal?.throwIfAborted();
          invoiceSourceCache=undefined;
        }
      }
      if(!invoice){
        invoice=await calculateInvoiceSource(privateHandle);
        invoiceSourceCache={folder:privateFolder!,key,value:structuredClone(invoice)};
      }
      if(active.every(entry=>entry.kind==='KA_001'))return {audit:invoice.audit,kpi:invoice.kpi,rows:invoice.rows,slicedLw:[],failedLw:[],invoiceStream:true,readMs:0,bytes:store.io.read-read,computeMs:performance.now()-started};
      streamedKa=invoice;
    } catch(error) {
      signal?.throwIfAborted();
      streamedKaFailure=userError(error);
    }
  }
  const slicedLw: SlicedSource[] = [];
  const failedLw: import('../lw/headers').LwKind[] = [];
  const slicedKinds = new Set<string>();
  if (publishSlices && privateHandle && signal) {
    for (const kind of lwTypes) {
      const deliveries = active.filter(entry => entry.kind === kind);
      if (!deliveries.length || !deliveries.every(entry => entry.source?.structure)) continue;
      slicedKinds.add(kind);
      try {
        activeTrace?.phase(kind + ' · Historie und Ergebnisse abschnittsweise berechnen');
        const index = await calculateOrReuseSlices(kind, deliveries, active.findLast(entry => entry.kind === 'REF_001'),
          store, privateHandle, privateFolder!, {
            mappings: platform.value.mappings,
            mappingRevision: model.lwMappingRevision ?? 0,
            observations: platform.value.observations,
          }, signal, (done,total) => progress?.(done,total,kind+' · Datensätze in den Berechnungsschritten','Datensätze'));
        slicedLw.push(index);
      } catch {
        signal.throwIfAborted();
        failedLw.push(kind);
      }
    }
  }
  const kaEntries=active.filter(e=>e.kind.startsWith('KA_')),{lwMappings,lwMappingRevision,lwObservations,lwOrdered,asOf,...kaModel}=model;
  const segmentedSnapshots = experimental && kaEntries.some(entry => entry.kind !== 'KA_001');
  const kaKey=await digest(json([__KA_VERSION__,kaEntries.map(e=>[e.id,e.payloadHash,e.importedAt]),store.entries.filter(e=>e.kind==='KA_005'&&e.previous===null).map(e=>[e.id,e.payloadHash]),period,filter,referenceFilter,kaModel]));
  const cachedKa=!segmentedSnapshots&&!streamedKaFailure&&streamedKa?{key:kaKey,...streamedKa}:!segmentedSnapshots&&!streamedKaFailure&&kaAggregateCache?.key===kaKey?kaAggregateCache:undefined,sourceKeys=new Map<string,string>(),sourceHits=new Map<string,import('../lw/model').Source>();
  const referenceKey=active.filter(e=>e.kind==='REF_001').map(e=>[e.payloadHash,e.importedAt]);
  for(const kind of sourceTypes.filter(k=>k.startsWith('LW_'))){if(slicedKinds.has(kind))continue;const entries=active.filter(e=>e.kind===kind);const key=await digest(json([__KA_VERSION__,entries.map(e=>[e.id,e.payloadHash,e.importedAt]),referenceKey,model.lwMappings?.filter(m=>m.source===kind),kind==='LW_002'?model.lwObservations:[]]));sourceKeys.set(kind,key);const old=lwAggregateCache.get(kind);if(old?.key===key)sourceHits.set(kind,{...old.source,mappingRevision:model.lwMappingRevision??0});}
  const pairKey=sourceKeys.get('LW_002')+':'+sourceKeys.get('LW_003');if(pairAggregateCache?.key!==pairKey){sourceHits.delete('LW_002');sourceHits.delete('LW_003');}

  let readMs = 0;
  type Computed = { audit: Audit; kpi: Calculation };
  async function runWorker(entries: typeof active) {
    if(!entries.length)return {
      audit:analysisSession(period,filter,model.openEnd).finish(),
      kpi:{report:checkedReport(model.finance&&(model.finance.version===1||model.finance.status!=='approved')?
        {version:1,series:{}}:{version:2,profile:'ka-0.4.7-finance-v2',cube:{version:4,profile:'ka-0.4.7-finance-v2',sources:{}},series:{}}),training:null,groups:[],dimensions:{}},
    };
    let index = 0;
    const url = URL.createObjectURL(new Blob([__KA_WORKER__], { type: 'text/javascript' }));
    let instance: Worker | undefined;
    try {
      instance = new Worker(url);
      const send = <T>(task: unknown) => new Promise<T>((resolve, reject) => {
        if (signal?.aborted) { reject(signal.reason); return; }
        const interrupt = () => reject(signal!.reason);
        signal?.addEventListener('abort', interrupt, { once: true });
        const cleanup = () => signal?.removeEventListener('abort', interrupt);
        instance!.onmessage = ({ data }) => {if(data.io){if(activeTrace)activeTrace.record(activeTrace.current,data.io.name,data.io.ms,data.io.read??0,data.io.written??0);return;}if(data.taskPhase){if(activeTrace){if(data.stage==='start')activeTrace.phase(data.taskPhase);else {activeTrace.current.workerMs=data.ms;activeTrace.phase('Berechnungsergebnis validieren und übergeben');}}return;} if(data.workerMs!==undefined&&activeTrace)activeTrace.current.workerMs=(activeTrace.current.workerMs??0)+data.workerMs; cleanup(); data.error ? reject(new Error(data.error)) : resolve(data.result); };
        instance!.onerror = () => { cleanup(); reject(new Error('Die Analyse im Hintergrund wurde unterbrochen.')); };
        instance!.postMessage(task);
      });
      const firstPlan = new Map(store.entries.filter(entry => entry.kind === 'KA_005' && entry.previous === null)
        .map(entry => [entry.execution, entry]));
      await send({ month: period, filter, referenceFilter, model,...(publishSlices&&privateHandle?{cubeScratch:privateHandle}:{}) });
      while (index < entries.length) {
        signal?.throwIfAborted();
        const execution = entries[index].execution;
        const encodedParts: {entry: import('./ledger').Entry;text:string;original?:boolean}[]=[];
        const readStarted = performance.now();let workerWait=0;
        while (entries[index]?.execution === execution) {
          const entry = entries[index++];
          progress?.(index - 1, entries.length, entry.kind + ' · Lieferungen zur Analyse einlesen','Lieferungen');
          if(entry.kind.startsWith('KA_')&&entry.segmentCount){let pieceIndex=0;for await(const piece of store.encodedParts(entry)){signal?.throwIfAborted();await send({kaChunk:{root:entry,entry:piece.entry,text:piece.text,last:++pieceIndex===entry.segmentCount}});progress?.(pieceIndex,entry.segmentCount,entry.kind+' · Abschnitte im Hintergrund eingelesen','Partitionen');}}else if(entry.kind.startsWith('LW_')||entry.kind==='REF_001'){for await(const piece of store.encodedParts(entry)){signal?.throwIfAborted();const wait=performance.now();await send({encodedParts:[{entry:piece.entry,text:piece.text}]});workerWait+=performance.now()-wait;}}else encodedParts.push({entry,text:await store.readEncoded(entry)});
          signal?.throwIfAborted();
          const first = firstPlan.get(execution);
          if (model.planChoice === 'first' && entry.kind === 'KA_005' && first && first.id !== entry.id){if(first.segmentCount){let i=0;for await(const piece of store.encodedParts(first))await send({kaChunk:{root:first,entry:piece.entry,text:piece.text,last:++i===first.segmentCount,original:true}});}else encodedParts.push({entry:first,text:await store.readEncoded(first),original:true});}
        }
        readMs += performance.now() - readStarted-workerWait;
        await send({encodedParts,finalDate:true});
      }
      return await send<Computed>({ finish: true });
    } finally {
      instance?.terminate();
      URL.revokeObjectURL(url);
    }
  }

  const work = active.filter(entry => !(entry.kind.startsWith('KA_') && (cachedKa || segmentedSnapshots || streamedKaFailure && entry.kind==='KA_001')) &&
    !sourceHits.has(entry.kind) && !slicedKinds.has(entry.kind));
  const kaWork = work.filter(entry => entry.kind.startsWith('KA_'));
  const hasInlineLw = work.some(entry => entry.kind.startsWith('LW_'));
  let result: Computed;
  let kaFailure: string | undefined;
  let failedKa: Partial<Record<import('./schema').KaKind,string>> | undefined = streamedKaFailure ? {KA_001:streamedKaFailure} : undefined;
  const dependencyWarnings:string[]=[];
  let historicalBacktest:{count:number;mae:number|null}|undefined;
  try {
    result = await runWorker(publishSlices && !hasInlineLw ? kaWork : work);
  } catch (error) {
    signal?.throwIfAborted();
    if (!publishSlices) throw error;
    try {
      if (!hasInlineLw) throw error;
      result = await runWorker(kaWork);
    } catch (kaError) {
      signal?.throwIfAborted();
      kaFailure = userError(kaError);
      result = await runWorker([]);
    }
    const sources: import('../lw/model').LwCube['sources'] = {};
    for (const kind of lwTypes) {
      const deliveries = work.filter(entry => entry.kind === kind);
      if (!deliveries.length) continue;
      try {
        const one = await runWorker(reference ? [reference, ...deliveries] : deliveries);
        const source = one.kpi.report.lw?.sources[kind];
        if (!source) fail('Die Quelle hat kein überprüfbares Berechnungsergebnis.');
        sources[kind] = source;
      } catch {
        signal?.throwIfAborted();
        failedLw.push(kind);
      }
    }
    if (Object.keys(sources).length) result.kpi.report.lw = { version: 1, calculation: 'lw-051.1', sources, overlap: [] };
  }
  const fresh=result.kpi.report.lw,allSources={...Object.fromEntries(sourceHits),...fresh?.sources},sources=Object.fromEntries(sourceTypes.filter(k=>k.startsWith('LW_')&&allSources[k as import('../lw/headers').LwKind]).map(k=>[k,allSources[k as import('../lw/headers').LwKind]])),overlap=sourceHits.has('LW_002')?pairAggregateCache?.overlap??[]:fresh?.overlap??[];
  for(const kind of sourceTypes.filter(k=>k.startsWith('LW_'))){const source=sources[kind as import('../lw/headers').LwKind];if(source)lwAggregateCache.set(kind,{key:sourceKeys.get(kind)!,source});else lwAggregateCache.delete(kind);}
  pairAggregateCache={key:pairKey,overlap};
  if(segmentedSnapshots){
    // Build each source from its ledger partitions. Until the historical
    // relationships and full series are integrated, they remain unavailable.
    const sourceFailure=kaFailure ?? 'Segmentierte Quellberechnung noch nicht bestätigt.';
    failedKa={...Object.fromEntries([...new Set(kaEntries.filter(entry=>entry.kind!=='KA_001').map(entry=>entry.kind))]
      .map(kind=>[kind,sourceFailure])),...failedKa};
    const lw=result.kpi.report.lw;
    const base=streamedKa ?? await runWorker([]);
    const audit={...base.audit,series:base.audit.series.map(row=>({...row,totals:{...row.totals}}))};
    const auditByDay=new Map(audit.series.map(row=>[row.execution,row]));
    const blocks={...base.kpi.report.cubeBlocks};
    let planSeries: Pick<Calculation['report']['series'],'terms'|'forecastStats'|'forecast'> = {};
    const snapshotSeries: Pick<Calculation['report']['series'],'backlog'|'booking'|'backlogWeekly'|'bookingWeekly'> = {};
    let backlogForRisk:SnapshotPoint[]=[];
    async function calculateSnapshot(kind:SnapshotKind,entries:Entry[],scratch:NonNullable<typeof privateHandle>):Promise<SnapshotResult>{
      const latest=entries.at(-1)!.execution,values:Record<string,number|null>={stock:0,missingContract:0,error0after:0,error1after:0};
      const transitions=snapshotTransitions(kind,entries.map(entry=>entry.execution));
      const initialize=(prefix:string,count:number)=>{for(let i=0;i<count;i++)values[prefix+i]=0;};
      if(kind==='KA_003'){
        for(const [prefix,count] of [['age',6],['overdue',6],['lock',3],['ageError',12],['riskNow',36],['sector',3],['rawType',5]] as const)initialize(prefix,count);
        Object.assign(values,{planUnknown:0,planMissing:0,planInvalid:0,ageQuality:0,overdueCases:0,overdueDays:0});
      }else{
        initialize('status',9);initialize('bookingAge',6);
        for(let i=0;i<9;i++)values['statusGroup'+i+'after']=0;
        Object.assign(values,{statusError:0,missingOrder:0});
      }
      const index=await stageSnapshotCube(kind,entries,store,scratch,privateFolder!,model.mappings??[],signal,undefined,
        (phase,done)=>progress?.(done,0,kind+' · '+phase,phase.endsWith('Mustervergleich')?'Muster':phase.endsWith('Zuordnungen')?'Zuordnungen':
          phase.endsWith('Ergebnisblöcke')?'Ergebnisblöcke':/Entitaetsmuster/.test(phase)?'Muster':/Sortierläufe/.test(phase)?'Sortierläufe':/Gleichheitsklassen|Entitätszuordnungen/.test(phase)?'Zuordnungen':'Datensätze'),(day,measures)=>{
          if(day!==latest)return;
          for(const [field,amount] of Object.entries(measures)){
            const next=(values[field]??0)+amount;if(!Number.isSafeInteger(next))fail('Der Snapshotwert überschreitet die sichere Zahlengröße.');
            values[field]=next;
          }
        },transitions.add);
      if(values.stock!==entries.at(-1)!.rows)fail('Snapshotbestand und Lieferbeleg widersprechen sich.');
      if(kind==='KA_003')values.overdueMean=values.overdueCases ? values.overdueDays! / values.overdueCases : null;
      const balances=await snapshotBalances(privateFolder!,index,signal);
      const groups=transitions.finish();
      const combined=(group:SnapshotPoint[],points:typeof balances.daily)=>group.map((point,i)=>{
        if(point.date!==points[i]?.date)fail('Bestands- und Bewegungsstichtage widersprechen sich.');
        return {...point,values:{...(point.date===latest?values:{}),...point.values,...points[i].values}};
      });
      return {index,daily:combined(groups.daily,balances.daily),weekly:combined(groups.weekly,balances.weekly)};
    }
    for(const kind of ['KA_003','KA_006'] as const){
      const entries=kaEntries.filter(entry=>entry.kind===kind);
      if(!entries.length || !privateHandle)continue;
      try {
        const key=await digest(json([__KA_BUILD__,entries,model.mappings,reference?.payloadHash]));
        let snapshot:SnapshotResult|undefined;
        const cached=snapshotSourceCache.get(kind);
        if(cached && cached.folder===privateFolder && cached.key===key){
          try {
            await verifyReusedInputs(kind,entries);
            await verifyCubeBlocks(privateFolder!,cached.value.index,signal);
            snapshot=cached.value;
          } catch(error) {
            signal?.throwIfAborted();
            snapshotSourceCache.delete(kind);
          }
        }
        if(!snapshot){
          snapshot=await calculateSnapshot(kind,entries,privateHandle);
          snapshotSourceCache.set(kind,{folder:privateFolder!,key,value:snapshot});
        }
        blocks[kind]=snapshot.index;
        const dataset=kind==='KA_003'?'backlog':'booking';
        const weeklyDataset=kind==='KA_003'?'backlogWeekly':'bookingWeekly';
        snapshotSeries[dataset]=publicSeries(dataset,snapshot.daily);
        snapshotSeries[weeklyDataset]=publicSeries(weeklyDataset,snapshot.weekly);
        if(kind==='KA_003')backlogForRisk=snapshot.weekly;
        for(const entry of entries){
          let row=auditByDay.get(entry.execution);
          if(!row){const empty=analysisSession(period,filter,model.openEnd);empty.add([{kind:'LW_003',execution:entry.execution,rows:[]}]);
            row=empty.finish().series[0];audit.series.push(row);auditByDay.set(entry.execution,row);}
          row.totals[kind]=entry.rows;
        }
        delete failedKa[kind];
      }catch(error){signal?.throwIfAborted();delete blocks[kind];delete snapshotSeries[kind==='KA_003'?'backlog':'booking'];delete snapshotSeries[kind==='KA_003'?'backlogWeekly':'bookingWeekly'];if(kind==='KA_003')backlogForRisk=[];failedKa[kind]=userError(error);}
    }
    async function cachedRelation<T>(cache:RelationCache<T>,kinds:readonly Kind[],
      label:string,calculate:()=>Promise<T>):Promise<T> {
    const folder=privateFolder!;
    // The corresponding source blocks were built from verified partitions or reverified above.
    // These series only depend on this source pair and this calculation revision.
    const inputs=kaEntries.filter(entry=>kinds.includes(entry.kind));
    const key=await digest(json([__KA_BUILD__,inputs,model.mappings,reference?.payloadHash]));
    const hit=cache.entry;
    const value=hit?.folder===folder&&hit.key===key ? hit.value : await calculate();
    activeTrace?.phase(label+(hit?.folder===folder&&hit.key===key?' · Geprüfte Ergebnisse wiederverwenden':' · Bestätigt'));
    cache.entry={folder,key,value};
    return value;
  }
  let relationSeries: Pick<Calculation['report']['series'],'joins'|'orderLinks'|'bookingLinks'|'bookingLinksWeekly'> = {};
    if(blocks.KA_003 && blocks.KA_006 && privateHandle){
      try {
        const scratch=privateHandle;
        activeTrace?.phase('KA_003 und KA_006 · Auftragsbeziehungen');
        const points=await cachedRelation(orderRelationCache,['KA_003','KA_006'],'Auftragsbeziehungen',
          ()=>orderRelations(kaEntries,store,scratch,signal));
        if(points.length) relationSeries={
          joins:publicSeries('joins',points.map(({date,joins})=>({date,values:joins}))),
          orderLinks:publicSeries('orderLinks',points.map(({date,links})=>({date,values:links}))),
        };
      } catch(error) {
        signal?.throwIfAborted();
        dependencyWarnings.push('Auftragsbeziehungen zwischen KA_003 und KA_006 nicht verfügbar: '+userError(error));
      }
    }
    if(blocks.KA_001 && blocks.KA_006 && privateHandle){
      try {
        const scratch=privateHandle;
        activeTrace?.phase('KA_001 und KA_006 · Buchungsnachweise');
        const points=await cachedRelation(bookingRelationCache,['KA_001','KA_006'],'Buchungsnachweise',
          ()=>bookingRelations(kaEntries,store,scratch,signal));
        if(points.daily.length) relationSeries.bookingLinks=publicSeries('bookingLinks',points.daily);
        if(points.weekly.length) relationSeries.bookingLinksWeekly=publicSeries('bookingLinksWeekly',points.weekly);
      } catch(error) {
        signal?.throwIfAborted();
        dependencyWarnings.push('Buchungsnachweise zwischen KA_001 und KA_006 nicht verfügbar: '+userError(error));
      }
    }
    if(blocks.KA_001 && blocks.KA_003 && privateHandle){
      try {
        const scratch=privateHandle;
        activeTrace?.phase('KA_001 und KA_003 · Buchungsnachweise');
        const points=await cachedRelation(orderEvidenceCache,['KA_001','KA_003'],'Auftragsbuchungsnachweise',
          ()=>orderBookingEvidence(kaEntries,store,scratch,signal));
        for(const [key,evidence] of [['backlog',points.daily],['backlogWeekly',points.weekly]] as const){
          const byDay=new Map(evidence.map(point=>[point.date,point.values]));
          snapshotSeries[key]=publicSeries(key,snapshotSeries[key]!.map(point=>({
            ...point,values:{...point.values,...byDay.get(point.date)},
          })));
        }
      } catch(error) {
        signal?.throwIfAborted();
        dependencyWarnings.push('Buchungsnachweise zwischen KA_001 und KA_003 nicht verfügbar: '+userError(error));
      }
    }
    const plans=kaEntries.filter(entry=>entry.kind==='KA_005');
    if(plans.length && privateHandle){
      try {
        const folder=privateFolder!;
        const planKey=await digest(json([__KA_BUILD__,plans,model.mappings,reference?.payloadHash]));
        let index:CubeSourceIndex|undefined;
        if(planBlockCache?.folder===folder && planBlockCache.key===planKey){
          try{
            await verifyReusedInputs('KA_005',plans);
            await verifyCubeBlocks(folder,planBlockCache.index,signal);
            index=planBlockCache.index;
          }catch(error){signal?.throwIfAborted();planBlockCache=undefined;}
        }
        if(!index){
          index=await stagePlanCube(plans,store,privateHandle,folder,model.mappings??[],signal,undefined,
            (phase,done)=>progress?.(done,0,'KA_005 · '+phase,phase.endsWith('Ergebnisblöcke')?'Ergebnisblöcke':'Datensätze'));
          planBlockCache={folder,key:planKey,index};
        }
        const latest=plans.at(-1)!, month=latest.execution.slice(0,7),from=month+'-01',to=plusDays(shiftMonth(month,12)+'-01',-1);
        const byDay=new Map<string,Record<string,number>>(), termGroups=new Map<string,Term>(),terminations=new Map<string,number>();
        let contractWeight=0,openWeight=0,infiniteWeight=0;
        for await(const {partition} of store.parts(latest)){
          signal?.throwIfAborted();
          if(partition.kind!=='KA_005'||partition.execution!==latest.execution)fail('Planabschnitt widerspricht dem Lieferbeleg.');
          const part=schedule(partition.rows,from,to,{mappings:model.mappings,openEnd:model.openEnd??true});
          contractWeight+=part.contractWeight;if(!Number.isSafeInteger(contractWeight))fail('Das Plangewicht überschreitet die sichere Zahlengröße.');
          openWeight+=part.open;infiniteWeight+=part.infinite;
          if(!Number.isSafeInteger(openWeight)||!Number.isSafeInteger(infiniteWeight))fail('Das Fristgewicht überschreitet die sichere Zahlengröße.');
          for(const [key,value] of part.terminations){const sum=(terminations.get(key)??0)+value;
            if(!Number.isSafeInteger(sum))fail('Das Endgewicht überschreitet die sichere Zahlengröße.');terminations.set(key,sum);}
          for(const [day,values] of part.byDay){
            const merged=byDay.get(day)??{};
            for(const [field,value] of Object.entries(values)){
              const next=(merged[field]??0)+value;if(!Number.isSafeInteger(next))fail('Die Terminmenge überschreitet die sichere Zahlengröße.');
              merged[field]=next;
            }
            byDay.set(day,merged);
          }
          for(const term of part.terms){
            const key=JSON.stringify([term.date,term.flavor,term.monthly]),old=termGroups.get(key);
            const weight=(old?.weight??0)+term.weight;if(!Number.isSafeInteger(weight))fail('Das Prognosegewicht überschreitet die sichere Zahlengröße.');
            termGroups.set(key,{...term,weight});
          }
        }
        const terms=[...byDay].sort(([a],[b])=>a.localeCompare(b)).map(([date,values])=>({date,values}));
        const weeks=new Map<string,number>(),months=new Map<string,number>();let appointments=0;
        for(const {date,values} of terms){const count=values.scheduled??0;appointments+=count;
          const w=week(date),m=date.slice(0,7);weeks.set(w,(weeks.get(w)??0)+count);months.set(m,(months.get(m)??0)+count);}
        if(!Number.isSafeInteger(appointments)||[...weeks.values(),...months.values()].some(value=>!Number.isSafeInteger(value)))
          fail('Die Terminmenge überschreitet die sichere Zahlengröße.');
        const peak=(groups:Map<string,number>)=>[...groups].sort(([a,x],[b,y])=>y-x||a.localeCompare(b))[0];
        const topWeek=peak(weeks),topMonth=peak(months);
        planSeries={terms,forecastStats:[{date:latest.execution,values:{appointmentWeight:appointments,contractWeight,
          topWeek:topWeek?Number(topWeek[0].replaceAll('-','')):null,topWeekWeight:topWeek?.[1]??null,
          topMonth:topMonth?Number((topMonth[0]+'01').replace('-','')):null,topMonthWeight:topMonth?.[1]??null}}]};
        const training=streamedKa?.kpi.training;
        if(training?.count){
          const cutoff=invoiceInputs.at(-1)!.execution>latest.execution?invoiceInputs.at(-1)!.execution:latest.execution;
          const predicted=expectedOutput([...termGroups.values()].sort((a,b)=>a.date.localeCompare(b.date)),training,cutoff);
          const months=new Set([month,...predicted.expected.keys()]);
          planSeries.forecast=[...months].sort().map(key=>({date:key+'-01',values:{
            expected:predicted.expected.get(key)??null,expectedSample:predicted.expected.has(key)?training.count:null,
            expectedBefore:key===month?predicted.beforeCutoff:null,
          }}));
        }
        // Historical plan/actual uses the same plan-selection rule as the
        // existing reference calculation; each verified partition is read in
        // bounded windows rather than reconstructing an entire delivery.
        const earliest=shiftMonth(month,-23),lastMonth=shiftMonth(month,11),rangeStart=earliest+'-01';
        const lastPrediction=planSeries.forecast?.at(-1)?.date.slice(0,7)??lastMonth;
        const reportEnd=lastPrediction>lastMonth?lastPrediction:lastMonth;
        const rangeEnd=plusDays(shiftMonth(reportEnd,1)+'-01',-1);
        const originals=new Map(store.entries.filter(entry=>entry.kind==='KA_005'&&entry.previous===null).map(entry=>[entry.execution,entry]));
        const planVersions=plans.map(entry=>({date:entry.execution,entry:model.planChoice==='first'?(originals.get(entry.execution)??entry):entry}));
        const monthlyPlans=new Map<string,Map<string,number>>();
        for(const version of planVersions){
          const totals=new Map<string,number>();
          for await(const {partition} of store.parts(version.entry)){
            signal?.throwIfAborted();
            if(partition.kind!=='KA_005'||partition.execution!==version.date)fail('Historischer Planabschnitt widerspricht dem Lieferbeleg.');
            const calculated=schedule(partition.rows,rangeStart,rangeEnd,{details:false,openEnd:model.openEnd??true});
            for(const term of calculated.terms){const key=term.date.slice(0,7),sum=(totals.get(key)??0)+term.weight;
              if(!Number.isSafeInteger(sum))fail('Das historische Plangewicht überschreitet die sichere Zahlengröße.');totals.set(key,sum);}
          }
          monthlyPlans.set(version.date,totals);
        }
        const asOf=kaEntries.map(entry=>entry.execution).sort().at(-1)!,invoiceDay=streamedKa ? invoiceInputs.at(-1)?.execution : undefined;
        const evaluated: {target:string;forecast:number;actual:number}[]=[];
        try {
          if(streamedKa && invoiceDay){
          const candidates=[...new Set([...invoiceInputs,...plans].map(entry=>entry.execution))].sort();
          let previousMonth='';const origins:{day:string;target:string;plan:typeof plans[number]}[]=[];
          for(const day of candidates){
            const originMonth=day.slice(0,7),plan=plans.findLast(entry=>entry.execution<=day);
            if(!plan||!invoiceInputs.some(entry=>entry.execution<=day)||originMonth===previousMonth)continue;
            previousMonth=originMonth;origins.push({day,target:shiftMonth(originMonth,1),plan});
          }
          const valid:{target:string;forecast:number}[]=[];
          for(const origin of origins){
            signal?.throwIfAborted();
            const index=streamedKa.kpi.report.cubeBlocks?.KA_001;
            if(!index)fail('Für die historische Latenz fehlt der geprüfte Rechnungsindex.');
            const histogram=await queryCubeBlockHistogram(privateFolder!,index,{origin:origin.day},'lag','history',signal);
            const distribution=distributionFromCounts(new Map(histogram));if(!distribution.count)continue;
            const grouped=new Map<string,Term>(),first=origin.target+'-01',last=plusDays(shiftMonth(origin.target,1)+'-01',-1);
            for await(const {partition} of store.parts(origin.plan)){
              signal?.throwIfAborted();
              if(partition.kind!=='KA_005'||partition.execution!==origin.plan.execution)fail('Rückprüfungsplan widerspricht dem Lieferbeleg.');
              for(const term of schedule(partition.rows,first,last,{details:false,openEnd:model.openEnd??true}).terms){
                const key=JSON.stringify([term.date,term.flavor,term.monthly]),old=grouped.get(key),weight=(old?.weight??0)+term.weight;
                if(!Number.isSafeInteger(weight))fail('Das Rückprüfungsgewicht überschreitet die sichere Zahlengröße.');grouped.set(key,{...term,weight});
              }
            }
            const forecast=expectedOutput([...grouped.values()].sort((a,b)=>a.date.localeCompare(b.date)),distribution,origin.day).expected.get(origin.target)??0;
            if(!Number.isFinite(forecast))fail('Die historische Prognose ist nicht endlich.');
            valid.push({target:origin.target,forecast});if(valid.length>12)valid.shift();
          }
          for(const origin of valid){
            const last=plusDays(shiftMonth(origin.target,1)+'-01',-1);if(last>invoiceDay)continue;
            const actual=(streamedKa.kpi.report.series.output??[]).filter(point=>point.date>=origin.target+'-01'&&point.date<=last)
              .reduce((sum,point)=>sum+(point.values.issued??0),0);
            if(!Number.isSafeInteger(actual))fail('Die Rückprüfungsmenge überschreitet die sichere Zahlengröße.');
            evaluated.push({...origin,actual});
          }
          historicalBacktest={count:evaluated.length,mae:evaluated.length?evaluated.reduce((sum,item)=>sum+Math.abs(item.actual-item.forecast),0)/evaluated.length:null};
          }
        }catch(error){signal?.throwIfAborted();dependencyWarnings.push('Historische Forecast-Rückprüfung nicht verfügbar: '+userError(error));}
        const points=new Map((planSeries.forecast??[]).map(point=>[point.date.slice(0,7),point]));
        const staffing=new Map((model.staffPlans??[]).map(plan=>[plan.month,plan]));
        for(let key=earliest;key<=reportEnd;key=shiftMonth(key,1)){
          const chosen=pickPlan(planVersions,asOf,key,model.planChoice??'before',model.planDate);
          const planned=chosen ? monthlyPlans.get(chosen.date)?.get(key)??0 : null;
          const actual=streamedKa && invoiceDay && key<=invoiceDay.slice(0,7)?streamedKa.cohort.get(key)??null:null;
          const staffPlan=staffing.get(key);
          const valid=key>=month&&key<=lastMonth;
          if(!chosen && !valid && actual===null && !staffPlan && !points.has(key))continue;
          const point=points.get(key)??{date:key+'-01',values:{expected:null,expectedSample:null,expectedBefore:null}};
          const selected=valid?[...termGroups.values()].filter(term=>term.date.slice(0,7)===key):undefined;
          const weight=(predicate:(term:Term)=>boolean)=>selected ? selected.filter(predicate).reduce((sum,term)=>sum+term.weight,0) : null;
          const staffingValues=staffPlan?staff(staffPlan):undefined;
          const backtest=evaluated.find(item=>item.target===key);
          Object.assign(point.values,planActual(planned,actual),{planVersion:chosen?Number(chosen.date.replaceAll('-','')):null,
            retrospective:chosen?Number(chosen.date>=key+'-01'):null,
            standard:weight(term=>term.flavor==='Standard'),fixed:weight(term=>term.flavor==='FIX'),special:weight(term=>term.flavor==='SA'),
            monthly:weight(term=>term.monthly),terminations:valid?terminations.get(key)??0:null,open:valid?openWeight:null,infinite:valid?infiniteWeight:null,
            cases:staffPlan?.cases??null,minutes:staffPlan?.minutes??null,effort:staffingValues?.effort??null,
            fte:staffingValues?.fte??null,capacityGap:staffingValues?.capacityGap??null});
          if(historicalBacktest)Object.assign(point.values,{backtest:backtest?.forecast??null,backtestActual:backtest?.actual??null});
          if(Object.values(point.values).some(value=>typeof value==='number'&&!Number.isFinite(value)))fail('Eine Plankennzahl ist nicht endlich.');
          points.set(key,point);
        }
        planSeries.forecast=[...points.values()].sort((a,b)=>a.date.localeCompare(b.date));
        blocks.KA_005=index;
        for(const entry of plans){
          let row=auditByDay.get(entry.execution);
          if(!row){const empty=analysisSession(period,filter,model.openEnd);empty.add([{kind:'LW_003',execution:entry.execution,rows:[]}]);
            row=empty.finish().series[0];audit.series.push(row);auditByDay.set(entry.execution,row);}
          row.totals.KA_005=entry.rows;
        }
        delete failedKa.KA_005;
      }catch(error){signal?.throwIfAborted();delete blocks.KA_005;planSeries={};failedKa.KA_005=userError(error);}
    }
    audit.series.sort((a,b)=>a.execution.localeCompare(b.execution));
    if(!Object.keys(failedKa).length)failedKa=undefined;
    const scenario:NonNullable<Calculation['report']['series']['scenario']> = [];
    let outlook:NonNullable<Calculation['report']['series']['outlook']> = [];
    const backlog=snapshotSeries.backlog?.at(-1)?.values.stock,asOf=kaEntries.map(entry=>entry.execution).sort().at(-1);
    if(backlog!==null && backlog!==undefined && asOf){
      let stock=backlog;const staffing=new Map((model.staffPlans??[]).map(plan=>[plan.month,plan]));
      outlook=riskOutlook(backlogForRisk,asOf,staffing.get(plusDays(asOf,7).slice(0,7)));
      for(let i=1;i<=52;i++){
        const date=plusDays(asOf,i*7),input=staffing.get(date.slice(0,7));if(!input)break;
        const values=simulateWeek(stock,input);stock=values.stock;scenario.push({date,values});
      }
    }
    result={audit,kpi:{...base.kpi,report:checkedReport({version:2,profile:'ka-0.4.7-finance-v2',cube:{version:4,profile:'ka-0.4.7-finance-v2',sources:{}},...(base.kpi.report.version===2?base.kpi.report:{}),series:{...base.kpi.report.series,...planSeries,...snapshotSeries,...relationSeries,...(scenario.length?{scenario}:{}),...(outlook.length?{outlook}:{})},...(Object.keys(blocks).length?{cubeBlocks:blocks}:{}),...(lw?{lw}:{})})}};
    kaFailure=undefined;
  }
  const {lw:_lw,...kaReport}=result.kpi.report;
  if(!cachedKa && !kaFailure && !segmentedSnapshots && !failedKa)kaAggregateCache={key:kaKey,audit:{...result.audit,series:result.audit.series.filter(row=>Object.values(row.totals).some(v=>v!==null))},kpi:{...result.kpi,report:kaReport}};
  const base=kaFailure || segmentedSnapshots || failedKa ? result : cachedKa??kaAggregateCache!;result.kpi={...base.kpi,report:checkedReport({...base.kpi.report,...(Object.keys(sources).length?{lw:{version:1,calculation:'lw-051.1',sources,overlap}}:{})})};
  result.audit={...base.audit,series:[...base.audit.series]};const dates=new Set(result.audit.series.map(row=>row.execution));for(const day of new Set(active.map(e=>e.execution))){if(dates.has(day))continue;const empty=analysisSession(period,filter,model.openEnd);empty.add([{kind:'LW_003',execution:day,rows:[]}]);result.audit.series.push(...empty.finish().series);}result.audit.series.sort((a,b)=>a.execution.localeCompare(b.execution));
  if(segmentedSnapshots && streamedKa && !kaFailure){
    const report=result.kpi.report, invoice=streamedKa.kpi.report;
    if(report.version!==2 || invoice.version!==2 || !report.cube || !invoice.cubeBlocks?.KA_001 || !invoice.periodBlocks)
      fail('KA-Quellen können ohne bestätigtes gemeinsames Berichtsformat nicht veröffentlicht werden.');
    const series={...report.series,...invoice.series};
    if(series.invoiceStats)series.invoiceStats=series.invoiceStats.map(point=>({...point,values:{...Object.fromEntries(
      Object.entries(point.values).filter(([field])=>field!=='backtests'&&field!=='mae')),
      ...(historicalBacktest?{backtests:historicalBacktest.count,mae:historicalBacktest.mae}:{})}}));
    const invoiceRows=new Map(streamedKa.audit.series.map(row=>[row.execution,row]));
    for(const row of result.audit.series){
      const source=invoiceRows.get(row.execution);
      if(source){row.totals.KA_001=source.totals.KA_001;row.deltaStock=source.deltaStock;
        row.newInvoices=source.newInvoices;row.changedInvoices=source.changedInvoices;row.amounts=source.amounts;}
    }
    result.kpi={...result.kpi,training:streamedKa.kpi.training,report:checkedReport({...report,series,
      cubeBlocks:{...report.cubeBlocks,KA_001:invoice.cubeBlocks.KA_001},periodBlocks:invoice.periodBlocks})};
  }
  if(streamedKaFailure && !kaFailure){
    const report=result.kpi.report,series={...report.series};
    if(!segmentedSnapshots)delete series.forecast;
    delete series.bookingLinks;delete series.bookingLinksWeekly;
    for(const key of ['backlog','backlogWeekly'] as const)if(series[key])series[key]=series[key]!.map(point=>({...point,values:Object.fromEntries(
      Object.entries(point.values).filter(([field])=>!/^booked(?:Evidence|Group)/.test(field)))}));
    result.kpi={...result.kpi,report:checkedReport({...report,series})};
  }
  if(streamedKa){let stock:number|null=null;for(const row of result.audit.series){if(row.totals.KA_001!==null)stock=row.deltaStock;else row.deltaStock=stock;}}
  if(activeTrace&&(cachedKa||sourceHits.size))activeTrace.value.note=(activeTrace.value.note?activeTrace.value.note+' ':'')+'Unveränderte Aggregate aus derselben Sitzung wiederverwendet: '+(cachedKa?'KA; ':'')+[...sourceHits.keys()].join(', ')+'. Eingangs- und Partitionsprüfsummen bleiben geprüft.';

  await store.assertUnchanged();
  return { ...result, ...(experimental&&invoiceInputs.length?{invoiceStream:true}:{}), slicedLw, failedLw, kaFailure, failedKa, dependencyWarnings, referenceDay: reference?.execution, referenceId: reference?.id, readMs, bytes: store.io.read - read, computeMs: performance.now() - started - readMs,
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
    openEnd: true, profile: 'ka-0.4.7-finance-v2', financeDefinition: finance.effective,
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
  foundVersions = await releaseIndex(folder);
  return released ? 'Version ' + released.generation + ' veröffentlicht.' : 'Unterbrechung simuliert. Die vorige Freigabe bleibt gültig.';
}
if (false) action('publish', 'Veröffentlichung', () => publishDraft(false));
if (false) action('simulate', 'Testunterbrechung', () => publishDraft(true));
action('refresh', 'Freigaben prüfen', async () => {
  foundVersions = await releaseIndex(resultFolder(), undefined, true);
  return 'Versionsliste geprüft.';
}, 'click', false);
action('manual', 'Ergebnispaket erstellen', async () => {
  if (memory && windowResults && !pilotScope) {
    const latest = (await releaseIndex(windowResults)).versions[0]; if (!latest) return fail('Starten Sie zuerst den synthetischen Import über das Import Center.');
    const payload = await windowResults.read('ka-view-'+latest.id+'.json'), markerName = 'ka-view-'+String(latest.generation).padStart(7,'0')+'-'+latest.id+'.ok.json';
    download('EWD-KA-Ergebnisse-V'+latest.generation+'.json',json({format:'ewd-ka-view-package-1',marker:JSON.parse(await windowResults.read(markerName)),payload})); return 'Synthetisches Ergebnispaket bereitgestellt.';
  }
  if (pilotScope) return fail('Pilot-Ergebnisse bleiben im geschützten Ergebnisordner. Der Paketdownload ist für synthetische Prüfungen vorgesehen.');
  const previous = journal.reduce((max, entry) =>
    Math.max(max, Number(/^Ergebnispaket Version (\d+) /.exec(entry.message)?.[1] ?? 0)), foundVersions?.highest ?? 0);
  const { marker, payload } = await prepare(await requireDraft(), previous + 1);
  download('EWD-KA-Ergebnisse-V' + marker.generation + '-' + marker.id.slice(0, 8) + '.json',
    json({ format: 'ewd-ka-view-package-1', marker, payload }));
  return 'Ergebnispaket Version ' + marker.generation + ' steht zum Herunterladen bereit.';
});
action('release-quarantine', 'Fehlerhafte Freigabe kennzeichnen', async () => {
  const folder = resultFolder();
  await checkScope(folder, pilotScope);
  const candidate = foundVersions?.invalidMarkers.find(item => item.marker === select('rejected-version').value);
  const reason = input('quarantine-reason').value.trim();
  if (!candidate || !reason || !input('quarantine-confirm').checked || !privateFolder) {
    return fail('Wählen Sie den zuvor geprüften fehlerhaften Marker, begründen und bestätigen Sie die Kennzeichnung.');
  }
  await saveWeeklyValue(privateFolder, 'review', { quarantine: candidate, reason, at: new Date().toISOString() });
  await quarantineRelease(folder, candidate);
  foundVersions = await releaseIndex(folder);
  input('quarantine-confirm').checked = false;
  return 'Fehlerhafte Freigabe gekennzeichnet. Die Dateien bleiben erhalten. Sie können den Importlauf erneut starten.';
});
action('rollback', 'Rückfall', async () => {
  if (!input('rollback-confirm').checked || !input('rollback-reason').value.trim()) return fail('Prüfen Sie die frühere Version, nennen Sie den Grund und bestätigen Sie den Rückfall.');
  const folder = resultFolder();
  await checkScope(folder, pilotScope);
  const state = await releaseIndex(folder, { id: select('versions').value });
  const earlier = state.selected;
  if (!earlier || state.versions[0]?.id === earlier.id) return fail('Wählen Sie eine frühere, intakte Version.');
  const released = await publish(folder, { rows: earlier.rows, month: earlier.month, layout: earlier.layout,
    ...(earlier.kpi ? { kpi: earlier.kpi } : {}), ...(earlier.design ? { design: earlier.design } : {}), ...(earlier.frozen ? { frozen: earlier.frozen } : {}),
    ...(earlier.pilot ? { pilot: true } : {}), ...(earlier.slicedLw ? { slicedLw: earlier.slicedLw } : {}), ...(earlier.lwStatus ? { lwStatus: earlier.lwStatus } : {}), ...(earlier.weekly ? { weekly: earlier.weekly } : {}) }, false, earlier.id);
  await saveWeeklyValue(privateFolder!, 'review', { rollback: released!.id, target: earlier.id, reason: input('rollback-reason').value.trim(), at: new Date().toISOString() });
  input('rollback-confirm').checked = false;
  foundVersions = await releaseIndex(folder);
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
  byId('finance-state').textContent = 'Wirksam: bestätigtes KA-Fachprofil 0.4.7. ' +
    (definition ? 'Historie: ' + finance.names.length + ' lokale Finanzregelstände; letzter Stand ' + ({ draft: 'Entwurf', approved: 'bestätigt', withdrawn: 'zurückgezogen' })[definition.status] +
      '. Diese Regeln bleiben für alte Veröffentlichungen erhalten und werden nicht überschrieben.' : 'Keine frühere lokale Finanzregel gespeichert.');
  for (const id of ['finance-basis', 'finance-receivable-sign', 'finance-credit-sign', 'finance-receivable', 'finance-credit', 'finance-zero', 'finance-confirm', 'finance-draft', 'finance-approve', 'finance-withdraw']) {
    const control = byId<HTMLInputElement>(id); control.disabled = true;
    if (control.tagName === 'BUTTON') control.hidden = true;
  }
  select('finance-basis').closest<HTMLElement>('.filters')!.hidden = true;
  input('finance-confirm').parentElement!.hidden = true;
  select('finance-basis').value = 'GESAMTRECHNUNG';
  input('finance-receivable').value = 'Forderung'; input('finance-credit').value = 'Guthaben';
  select('finance-receivable-sign').value = 'negative'; select('finance-credit-sign').value = 'positive'; input('finance-zero').checked = true;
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


function displayMapping() {
  table(byId('mapping-list'), ['Exporttyp', 'Merkmal', 'Quellwert (privat)', 'Freigegebene Gruppe'], mappingRules.map(rule =>
    [rule.kind, dimensionLabels[rule.dimension], rule.raw, rule.label ?? targets[rule.dimension][rule.code] ?? 'Unbekannt']), 'Keine lokalen Zuordnungen erfasst.');
}
function mappingSource() {
  const columns = mappingColumns[select('mapping-kind').value as Mappable];
  options(select('mapping-dimension'), Object.entries(columns).map(([field, column]) =>
    [field, dimensionLabels[field as Dimension] + ' · ' + column]));
  mappingTargets();
}
function mappingTargets() {
  const labels = targets[select('mapping-dimension').value as Dimension];
  options(select('mapping-target'), [['approved', 'Fachlich freigegebene Bezeichnung'], ['', 'Unbekannt / Freigabe zurückziehen'], ...Object.entries(labels)]);
}
select('mapping-kind').addEventListener('change', mappingSource);
select('mapping-dimension').addEventListener('change', mappingTargets);
mappingSource();
action('mapping-save', 'Freigegebene Zuordnung speichern', async () => {
  await requireImport().assertUnchanged();
  if (!input('mapping-confirm').checked) return fail('Bestätigen Sie zuerst die interne fachliche Freigabe der Zuordnung.');
  const result = await saveMapping(privateFolder!, { kind: select('mapping-kind').value, dimension: select('mapping-dimension').value,
    raw: input('mapping-raw').value.trim(), code: select('mapping-target').value, ...(select('mapping-target').value === 'approved' ? { label: input('mapping-label').value.trim() } : {}) }, mappingFiles);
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
  if(kind.startsWith('LW_')){const ids=new Set<string>(),categories=new Map<string,number>();let rows=0;for await(const p of store.parts(latest)){for(const row of p.partition.rows){rows++;ids.add(cell(kind,row,adapters[kind].key!)!);for(const field of ['SPARTE','FXPROZESSSTATUSID','CRM_STATUS_ID','CRM_STATUSID','STATUSID_EINGEHEND','ANTWORT_PROZESSSTATUSID','IST_KUENDIGUNG']){const raw=cell(kind,row,field);if(raw===null)continue;const key=field+' · '+raw;if(categories.has(key)||categories.size<10000)categories.set(key,(categories.get(key)??0)+1);}}await new Promise(r=>setTimeout(r,0));}await store.assertUnchanged();table(byId('review-summary'),['Quellprüfung','Ergebnis'],[['Nominale Liefergrenze',date(latest.execution)],['Kenntnis im Dashboard',time(latest.importedAt)],['Eindeutige Hauptschlüssel dieser Lieferung',number(ids.size)],['Normalisierte Zeilen einschließlich Kindbeziehungen',number(rows)],['Identische Zeilen im Export',number(latest.duplicates)],['Quellgröße',bytes(latest.bytes)],['Gespeicherte Abschnitte',number(latest.segmentCount??1)]],'Keine Quelle.');table(byId('review-fields'),['Belegtes Merkmal','Zeilen (keine additive Hauptobjektmenge)'],[...categories].map(([key,n])=>[key,number(n)]),'Keine entsprechenden Merkmale.');return 'Quelle abschnittsweise geprüft. Merkmalsanzeige auf 10.000 Kategorien begrenzt; Originalfelder und Historie unverändert erhalten.';}
  const { rows } = await store.load(latest);
  await store.assertUnchanged();
  const fields: Partial<Record<Kind, string[]>> = {
    KA_001: ['EXPORT_TYP', 'RECHNUNGSSTATUS', 'Gutschrift/Forderung', 'RECHNUNGSART'],
    KA_003: ['Abrechnungsmonat', 'Überfällig in Monaten', 'Abrechnungssperre', 'Rechnungsart', 'Fehlergrund'],
    KA_005: ['FRIST', 'ABLESEART'],
    KA_006: ['EXPORT_TYP', 'RECHNUNGSSTATUS', 'FEHLERGRUND', 'Gutschrift/Forderung', 'RECHNUNGSART'],
  };
  const summary: string[][] = [
    ['Deklarierter Quellstichtag', date(latest.execution)],
    [kind === 'KA_005' ? 'Eindeutige Vertragsgruppen' : 'Eindeutige Hauptschlüssel dieser Lieferung', number(kind.startsWith('LW_')?new Set(rows.map(row=>cell(kind,row,adapters[kind].key!))).size:rows.length)],
    ['Normalisierte Zeilen einschließlich Kindbeziehungen',number(rows.length)],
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
  for (const field of fields[kind] ?? adapters[kind].columns.filter(c=>!c.includes('ID')&&!c.startsWith('EBD'))) {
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
options(select('review-kind'), values(sourceTypes));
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
    const release = asOf ? undefined : (await releaseIndex(resultFolder(), 'latest')).selected;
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

const weekPolicyTable = byId('week-policy-table');
const weekPolicyRows = [...weekPolicyTable.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(row=>
  [...row.cells].map(cell=>cell.querySelector('input,select') as HTMLElement | null ?? cell.textContent));
const weekPolicyColumns = ['Typ',{label:'Tagesabweichung',kind:'number' as const},
  {label:'Lieferturnus',kind:'status' as const},{label:'Mindestens Zeilen (optional)',kind:'number' as const},
  {label:'Höchstens Zeilen (optional)',kind:'number' as const}];
table(weekPolicyTable,weekPolicyColumns,weekPolicyRows,'Keine Lieferregeln.');

function displayWeekPolicy(policy: WeekPolicy) {
  select('week-invoice-mode').value = policy.invoiceMode;
  input('week-open-end').checked = true;
  input('week-open-end').disabled = true;
  for (const kind of sourceTypes) {
    input('week-offset-' + kind).value = String(policy.deliveries[kind].offset);
    select('week-frequency-' + kind).value = policy.deliveries[kind].cadence;
    input('week-min-' + kind).value = String(policy.limits?.[kind].minimum ?? '');
    input('week-max-' + kind).value = String(policy.limits?.[kind].maximum ?? '');
  }
  table(weekPolicyTable,weekPolicyColumns,weekPolicyRows,'Keine Lieferregeln.');
}
function displayWeek() {
  const result = weeklyRun;
  const pending = weekAbort ? undefined : interruptedRun;
  byId('week-interrupted').textContent = pending ? 'Unterbrochener Lauf vom ' + time(pending.started) +
    ' · Letzte gespeicherte Phase: ' + pending.phase + '. Der Freigabestand wird anhand der Marker im Ergebnisordner geprüft.' : '';
  if (ledger && privateFolder) void displayBackup().catch(() => {});
  byId('week-outcome').textContent = result ?
    ({ PASS: 'Bestanden', WARN: 'Bestanden mit Hinweisen', BLOCK: 'Angehalten' })[result.status] +
    ' · ' + time(result.at) + (result.week ? ' · ' + isoWeek(result.week) : '') : 'Noch kein gespeicherter Importlauf.';
  byId('week-detail').textContent = result ? 'Geprüfte Kennzahlen: ' + number(result.checkedKpis) +
    ' · Vorherige Freigabe: ' + number(result.previous) + ' · Bestätigte Freigabe: ' + number(result.released) +
    ' · Dauer: ' + number(result.ms / 1000) + ' s' : '';
  byId('week-notes').replaceChildren(...(result?.notes ?? []).map(note => element('li', localeMessage(note))));
  const archive = result?.archive ?? [];
  byId('archive-counts').textContent = archive.length ? number(archive.filter(item => item.state === 'archived').length) +
    ' archiviert · ' + number(archive.filter(item => item.state !== 'archived').length) + ' Archivierung offen' : '';
  table(byId('week-archive'), ['Exporttyp', 'Stichtag', 'Archivstatus'], archive.map(item =>
    [item.kind, date(item.execution), item.detail]), 'Keine Archivvorgänge in diesem Lauf.');
  table(byId('week-sources'), ['Exporttyp', 'Geprüfter Quelltag'], sourceTypes.map(kind =>
    [kind, date(result?.sources[kind])]), 'Noch keine überprüfte Lieferung.');
  table(byId('week-files'), ['Exporttyp', 'Ausgeführt am', 'ISO-Woche', 'Kodierung', 'Dateigröße', 'Gelesene Zeilen', 'Übernommene Zeilen', 'Dauer', 'Ergebnis', 'Hinweis'],
    (result?.batch?.results ?? []).map(file => [file.kind ?? '—', date(file.execution), file.execution ? isoWeek(file.execution) : '—', file.encoding ?? '—', bytes(file.size),
      number(file.readRows), number(file.acceptedRows), number(file.ms === null ? null : file.ms / 1000) + ' s', file.state, localeMessage(file.detail)]),
    'Keine Dateien in diesem Lauf verarbeitet.');
  table(byId('week-phases'), ['Phase', 'Dauer in Sekunden', 'Partitionen gelesen', 'Partitionen geschrieben'],
    (result?.steps ?? []).map(step => [step.phase, number(step.ms / 1000), bytes(step.read), bytes(step.written)]),
    'Noch keine Messungen.');
  if(result?.records&&!weekAbort)displayIntake(result.records.map(record=>({file:{name:record.path,size:record.size},persisted:record})));
}
action('week-save-policy', 'Lieferregel speichern', async () => {
  await requireImport().assertUnchanged();
  const bound = (id: string) => input(id).value ? input(id).valueAsNumber : null;
  const policy = checkedPolicy({ version: 1,
    openEnd: true,
    limits: Object.fromEntries(sourceTypes.map(kind => [kind, { minimum: bound('week-min-' + kind), maximum: bound('week-max-' + kind) }])),
 invoiceMode: select('week-invoice-mode').value,
    deliveries: Object.fromEntries(sourceTypes.map(kind => [kind, { offset: input('week-offset-' + kind).valueAsNumber,
      cadence: select('week-frequency-' + kind).value }])) });
  await saveWeeklyValue(privateFolder!, 'policy', policy);
  return 'Lieferregel gespeichert. Sie gilt ab dem nächsten Importlauf.';
});

async function weekFiles(directory: Directory, signal?: AbortSignal) {
  const files: SourceFile[] = [];
  let checked = 0;
  async function visit(folder: Directory, depth: number, prefix: string) {
    if (depth > 20) fail('Der Importordner ist zu tief verschachtelt. Wählen Sie kleinere Archivabschnitte.');
    const iterator=folder.entries();
    for (;;) { const next=await ioMeasure('Eingangseintrag lesen',prefix,()=>iterator.next());if(next.done)break;const [name,handle]=next.value;
      signal?.throwIfAborted();
      if (++checked > 20000 || files.length >= 10000) fail('Der Eingang enthält zu viele Einträge. Teilen Sie historische Lieferungen in kleinere Archivabschnitte.');
      if (handle.kind === 'directory') {
        await visit(handle as Directory, depth + 1, prefix + name + '/');
      } else {
        const reread = async () => { const handle=await ioMeasure('Eingangsdatei öffnen',prefix+name,()=>folder.getFileHandle(name));return tagFile(await ioMeasure('Eingangsmetadaten',directory.name+'/'+prefix+name,()=>handle.getFile()),directory.name+'/'+prefix+name); };
        files.push({ file: /\.csv$/i.test(name) ? await reread() : new File([], name), reread,
          remove: () => ioMeasure('Geprüften Eingang entfernen',directory.name+'/'+prefix+name,()=>folder.removeEntry(name)), relativePath: prefix + name });
      }
    }
  }
  await visit(directory,0,'');
  return files;
}
button('week-cancel').addEventListener('click', () => {
  weekAbort?.abort();
  button('week-cancel').disabled = true;
  byId('week-progress-label').textContent = 'Abbruch angefordert. Laufende Schreibprüfung wird beendet.';
});
let windowResults: FileWriter | undefined;
let chosenCorrection: { name: string; path?:string; kind: Kind; execution: string; hash: string; previous: string | null } | undefined;
async function launchWeek(resume = false) {
  const exception = !resume && memory && !pilotScope && files.length > 0;
  if (!exception && (!privateHandle || (!resume && !sourceHandle) || !releaseFolder)) {
    await reconnect().catch(() => {});
  }
  if (!exception && (!privateHandle || (!resume && !sourceHandle) || !releaseFolder)) return fail(resume ? 'Verbinden Sie zuerst Datenordner und Ergebnisordner.' : 'Verbinden Sie zuerst Datenordner, Eingang und Ergebnisordner.');
  if (exception && !windowResults) {
    const data = new Map<string,string>(); windowResults = { names: async()=>[...data.keys()], read: async name=>data.get(name)??fail('Datei fehlt.'), create: async(name,text)=>{if(data.has(name))fail('Datei bereits vorhanden.');data.set(name,text);} };
  }
  const store = requireImport(), workspace = privateFolder!, results = releaseFolder ?? windowResults!;
  const execution = async () => {
    const trace=new RunTrace(__KA_VERSION__);const controller=new AbortController(),signal=controller.signal;weekAbort=controller;button('week-cancel').disabled=false;let traceStatus: 'PASS'|'WARN'|'BLOCK'|'Abgebrochen'='BLOCK';let traceNote='Vorbereitung unterbrochen';
    const checkpoints: string[] = [];
    let checkpointIndex = 0, pendingCheckpoint: Promise<void> | undefined;
    let lastCheckpoint = performance.now(), diagnosticWarning = '';
    const diagnosticDirectory = navigator.locks ? privateHandle : undefined;
    const pulse=window.setInterval(() => {
      const displayStart = performance.now();
      updateGlobalProgress();
      if(location.hash==='#performance')renderMetrics(byId('import-performance'));
      const display = trace.value.displayCost ??= {ms:0,samples:0};
      display.ms+=performance.now()-displayStart; display.samples++;
      if (!diagnosticDirectory || !startVerified || pendingCheckpoint || diagnosticWarning || performance.now()-lastCheckpoint < 45000) return;
      lastCheckpoint = performance.now();
      pendingCheckpoint = (async () => {
        checkpoints.push(await persistCheckpoint(workspace,trace.snapshot(),++checkpointIndex));
        while (checkpoints.length > 3) {
          await diagnosticDirectory.removeEntry(checkpoints[0]);
          checkpoints.shift();
        }
      })().catch(() => { diagnosticWarning = ' · Diagnose-Zwischenbeleg oder dessen Bereinigung nicht bestätigt.'; })
        .finally(() => { pendingCheckpoint = undefined; });
    },1000);
    let startVerified = false;
    let lastBeat=performance.now();const heartbeat=window.setInterval(()=>{const now=performance.now();trace.value.heartbeatMaxMs=Math.max(trace.value.heartbeatMaxMs??0,now-lastBeat-100);lastBeat=now;},100);
    try { await persistMetric(workspace,trace.snapshot(),false); startVerified = true;
    const configuration = await savedPolicy(workspace);
    const boardSettings = await readBoardSettings(workspace);
    const settings = await store.settings();
    const mapping = await readMappings(workspace);
    const financial = await financeSettings(workspace);
    const projections = await savedFrozen(workspace);
    const platform = await readPlatform(workspace);
    const matching = json([configuration.names, boardSettings.designs, boardSettings.models, settings.name, mapping.names, financial.names, projections.names,platform.names]);
    signal.throwIfAborted();
    button('week-cancel').disabled = false;
    const bar = byId<HTMLProgressElement>('week-progress');
    bar.removeAttribute('value');
    const showProgress = (phase: string, done?: number, total?: number, unit?: ProgressUnit) => {
      trace.phase(phase);
      if (done !== undefined && unit) {
        trace.progress(done,total,unit);
        if (unit === 'Datensätze') trace.current.rows = done;
      }
      if (unit && total && done !== undefined && done <= total) { bar.max = total; bar.value = done; }
      else bar.removeAttribute('value');
      byId('week-progress-label').textContent = phase + (done !== undefined && unit ?
        (phase.endsWith(unit)?'':' · '+unit)+' · '+number(done)+(total? ' / '+number(total):'') : '');
    };
    try {
      if (rootHandle) {
        const dirs = await rootChildren(rootHandle);
        for (const [name, expected] of [['02_IMPORT', sourceHandle], ['03_DATA', privateHandle], ['04_RELEASE', (results as FolderWriter).directory], ['06_ARCHIV', archiveHandle]] as const) {
          if (!expected || !await ioMeasure('Ordneridentität prüfen',name,()=>dirs.get(name)!.isSameEntry(expected))) fail('Der Stammordner wurde geändert. Verbinden Sie ihn erneut.');
        }
      }
      const target = archiveHandle && archiveTarget(archiveHandle);
      const exclusive = Boolean(navigator.locks) && input('archive-exclusive').checked;
      const incoming = resume ? [] : exception ? files.map(item=>({file:item.file,reread:async()=>item.file})) : await weekFiles(sourceHandle!, signal);
      weeklyRun=undefined;intakeStatus.clear();
      trace.value.files=incoming.filter(s=>/\.csv$/i.test(s.file.name)).length;
      const fileOutcomes = {stored:0,duplicate:0,conflict:0,error:0,open:trace.value.files};
      trace.value.fileOutcomes = fileOutcomes;
      const outcomes = new Map<File,keyof typeof fileOutcomes>();
      displayIntake(incoming);
      weeklyRun = await runWeek({ correction: chosenCorrection, rollbackResolution: input('rollback-resolved').checked ? input('rollback-resolution').value.trim() : undefined, ledger: store, workspace, results, policy: configuration.policy, files: incoming,
        scope: pilotScope, scratch: privateHandle, frozen: projections.items, layout: settings.layout, design: boardSettings.design, staffPlans: boardSettings.staffPlans, mappings: mapping.rules, mappingRevision: mapping.names.length, signal,
        archive: target ? (source, entry) => archiveIntake(source, entry, workspace, target, signal, exclusive) : undefined,
        archivePart: target ? async (source, entry) => {
          const result = await archiveIntake(source, entry, workspace, target, signal, false);
          return result.state === 'copy-only' ? { ...result, detail: 'BASE-Teilkopie geprüft. Das Original bleibt im Eingang.' } : result;
        } : undefined,
        progress(phase, _step, done, total, unit) { showProgress(phase,done,total,unit); },
        verifyPartition:async(store,entry)=>{for await(const p of store.encodedParts(entry))await verifyEncodedPiece(p.entry,p.text);},
        fileStatus(file,state) {
          if (intakeStatus.get(file) !== state) {
            intakeStatus.set(file,state); scheduleIntake(); trace.confirm();
          }
          trace.value.currentFile=file.name;
          if (!/\.csv$/i.test(file.name)) return;
          const previous = outcomes.get(file) ?? 'open';
          const next = /übernommen$|^BASE-Teil.*gespeichert/i.test(state) ? 'stored' : state === 'Dublette' ? 'duplicate' :
            /Konflikt/.test(state) ? 'conflict' : /Fehler|Speicherung prüfen|Nicht unterstützt/.test(state) ? 'error' : 'open';
          if (previous !== next) {
            fileOutcomes[previous]--; fileOutcomes[next]++;
            outcomes.set(file,next);
            trace.value.processed = trace.value.files!-fileOutcomes.open;
          }
        },
        async assertConfiguration() {
          const policy = await savedPolicy(workspace), boards = await readBoardSettings(workspace);
          if (json([policy.names, boards.designs, boards.models, (await store.settings()).name, (await readMappings(workspace)).names, (await financeSettings(workspace)).names, (await savedFrozen(workspace)).names,(await readPlatform(workspace)).names]) !== matching) {
            fail('Die Einstellungen wurden während des Importlaufs geändert. Starten Sie erneut.');
          }
        },
        async parse(file, progress) {
          signal.throwIfAborted();
          const identified=identity(file.name),old=store.entries.findLast(e=>e.kind===identified?.kind&&e.execution===identified.execution&&e.source?.originalName===file.name&&e.encoding&&e.originalModified===file.lastModified&&(e.source?.structure||e.kind==='REF_001'));
          if(old&&old.bytes===file.size){const hash=await hashFile(file,progress,signal);if(hash===old.hash){progress('Identischer geprüfter Originalinhalt',file.size,file.size);return {parsed:{encoding:old.encoding!,hash,bytes:file.size,readRows:old.rows+old.duplicates,duplicates:old.duplicates,storedRows:old.rows,partition:{kind:old.kind,execution:old.execution,rows:[],source:old.source}},payload:await store.readEncoded(old)};}}

          const abort = () => cancel?.();
          signal.addEventListener('abort', abort, { once: true });
          try {
            return await worker({ file, scratch: privateHandle }, item => progress(item.phase,item.done,item.total), true);
          } finally { signal.removeEventListener('abort', abort); }
        },
        analyze: (cutoff, abortSignal) => computeAnalysis(store, cutoff.slice(0, 7), '',
          { openEnd: true, planChoice: 'before', asOf: cutoff, staffPlans: boardSettings.staffPlans, mappings: mapping.rules, finance: financial.effective, financeRevision: financial.names.length }, undefined, abortSignal,
          (done, total, label, unit) => {
            trace.value.currentFile='';
            showProgress(label ?? 'Lieferungen auswerten',done,total,unit);
          }, true),
      });
      interruptedRun = undefined;
      trace.phase('Freigabe und Importbelege nachlesen');foundVersions = await releaseIndex(results);
      if (weeklyRun.batch) { previousBatch = weeklyRun.batch; activeBatch = weeklyRun.batch; measured = []; batchList = await batchJournal!.list(); refreshHistory(weeklyRun.batch.info.id); }
      displayWeek();displayIntake(intakeFiles);
      traceStatus=signal.aborted?'Abgebrochen':weeklyRun.status;traceNote=weeklyRun.notes.join(' · ')||weeklyRun.phase;
      if (weeklyRun.status === 'BLOCK') return fail(weeklyRun.notes.at(-1) ?? 'Der Importlauf wurde angehalten.');
      if (weeklyRun.multipartOnly) return 'BASE-Teil gespeichert. Vollständige Gruppe erforderlich.';
      if (weeklyRun.referenceOnly) return 'Systemreferenz gespeichert. ' +
        (store.active().some(entry => entry.kind !== 'REF_001') ? 'Bei Bedarf die Berechnung aus gespeicherten Daten fortsetzen.' : 'Eine Fachfreigabe ist noch nicht erforderlich.');
      return weeklyRun.released === weeklyRun.previous ? 'Die aktuelle Freigabe ist bereits vorhanden.' :
        'Version ' + number(weeklyRun.released) + ' automatisch veröffentlicht.';
    } finally { if(signal.aborted){traceStatus='Abgebrochen';traceNote='Abbruch bestätigt. Gespeicherte Teilresultate und letzte Freigabe erhalten.';} chosenCorrection = undefined; input('week-correction-confirm').checked = false; input('rollback-resolved').checked = false; weekAbort = undefined; button('week-cancel').disabled = true; }
    } catch(error) { if(signal.aborted){traceStatus='Abgebrochen';traceNote='Abbruch bestätigt. Bereits gespeicherte private Stände und letzte Freigabe bleiben erhalten.';return traceNote;} if(traceStatus!=='Abgebrochen'){traceNote=userError(error);traceStatus='BLOCK';}throw error; } finally {if(signal.aborted)traceStatus='Abgebrochen';weekAbort=undefined;button('week-cancel').disabled=true;window.clearInterval(pulse);window.clearInterval(heartbeat);
      if (traceStatus === 'BLOCK' || traceStatus === 'Abgebrochen') {
        const bar = byId<HTMLProgressElement>('week-progress');
        bar.max = 1;
        bar.value = 0;
        byId('week-progress-label').textContent = traceStatus === 'Abgebrochen' ? 'Lauf abgebrochen.' : 'Lauf angehalten. Details im Laufbericht.';
      }
      await pendingCheckpoint;
      await persistMetric(workspace,trace.end(traceStatus,traceNote+diagnosticWarning),true);updateGlobalProgress();displayWeek();renderMetrics(byId('import-performance'));}
  };
  if (!navigator.locks) return execution();
  return navigator.locks.request(writerLock(), { ifAvailable: true },
    lock => lock ? execution() : fail('Ein anderes Fenster bearbeitet diesen Arbeitsstand. Versuchen Sie es nach Abschluss erneut.'));
}
input('base-assignment-files').addEventListener('change',()=>{const files=Array.from(input('base-assignment-files').files??[]),list=byId('base-assignment-list');list.replaceChildren();input('base-assignment-confirm').checked=false;for(const[fileIndex,file]of files.entries()){const label=element('label',file.name+' · Teilnummer '),part=element('input');part.type='number';part.min='1';part.max=String(files.length);part.value=String(fileIndex+1);part.dataset.baseAssignmentPart=String(fileIndex);label.append(part);list.append(label);}});
action('base-assignment-save','BASE-Teile lokal zuordnen',async()=>{if(!privateFolder)fail('Bitte zuerst den Stammordner verbinden.');if(!input('base-assignment-confirm').checked)fail('Bestätigen Sie zuerst den geprüften gemeinsamen BASE-Stichtag und die Teilfolge.');const files=Array.from(input('base-assignment-files').files??[]),execution=localDate(input('base-assignment-date').value.trim()),reason=input('base-assignment-reason').value.trim();if(!execution||execution.length!==10||files.length<2||files.length>200)fail('Zwei bis200 LW_003-Originale und eine gültige deutsche Liefergrenze angeben.');const at=new Date().toISOString(),values:BaseAssignment[]=[];for(const[i,file]of files.entries()){if(identity(file.name)?.kind!=='LW_003')fail('Es werden nur erkennbare LW_003-Originaldateien mit unverändertem20-Spaltenvertrag zugeordnet.');const part=Number(byId('base-assignment-list').querySelector<HTMLInputElement>('[data-base-assignment-part="'+i+'"]')!.value);status('Original prüfen: '+file.name);values.push({format:1,name:file.name,hash:await hashFile(file),execution,part,total:files.length,reason,at});}await saveAssignments(privateFolder,values);input('base-assignment-confirm').checked=false;return 'BASE-Zuordnung geprüft gespeichert. Unveränderte Originale in02_IMPORT bereitstellen und normalen Import starten.';});
action('week-run', 'EWD-Import', () => launchWeek(), 'click', false);
action('week-resume', 'Gespeicherten Stand veröffentlichen', () => launchWeek(true), 'click', false);
action('week-preview', 'Posteingang prüfen', async () => {
  if (!sourceHandle) return fail('Verbinden Sie zuerst den Dashboard-Stammordner.');
  displayIntake(await weekFiles(sourceHandle));
  return 'Posteingang geprüft. Starten Sie den Import für die Dateiprüfung.';
}, 'click', false);
let intakeFiles: {file:Pick<File,'name'|'size'>;persisted?:IntakeRecord}[]=[];const intakeStatus=new Map<File,string>();let intakeTimer:ReturnType<typeof setTimeout>|undefined;function scheduleIntake(){if(!intakeTimer)intakeTimer=setTimeout(()=>{intakeTimer=undefined;displayIntake(intakeFiles);},200);}
const profileRows: AdminCell[][] = (Object.keys(exportContracts) as ActiveSource[]).flatMap(kind => {
  const profile = exportContracts[kind];
  return headerRevisions(kind).map((header, index) => {
    const revision = headerRevisionNumber(kind, header);
    const controls = element('div', '', 'actions');
    for (const base of kind === 'REF_001' ? [false] : [false, true]) {
      const label = kind === 'REF_001' ? 'Referenz' : base ? 'BASE' : 'Regulär';
      const link = element('button', label + ' · CSV');
      link.type = 'button';
      link.setAttribute('aria-label', kind + ' Revision ' + revision + ' ' + label + ' CSV herunterladen');
      link.onclick = () => {
        const {name, text} = importTemplate(kind, index, base);
        download(name, text, 'text/csv;charset=utf-8');
      };
      controls.append(link);
    }
    return [kind, profile.label, {text: number(header.length), value: header.length},
      {text: number(revision) + (index === 0 ? ' (führend)' : ''), value: revision},
      sourceStrategy(kind), profile.keyColumns.join(', '), filenamePatterns(kind).join(' oder '), controls];
  });
});
profileRows.push([contactAssignmentContract.source, 'Kontaktzuweisungen', null, null,
  'Vollständiger Bestandsstand', contactAssignmentContract.key, 'Noch nicht freigeschaltet', 'Nur dokumentierter Vertrag']);
table(byId('import-profile-table'), ['Export-ID', 'Bezeichnung', {label:'Spalten',kind:'number'},
  {label:'Revision',kind:'number'}, 'Importstrategie', 'Schlüssel', 'Dateiname', 'Leere CSV-Vorlage'],
  profileRows, 'Keine Importprofile verfügbar.');
function displayIntake(files: {file:Pick<File,'name'|'size'>;persisted?:IntakeRecord}[]) {
 intakeFiles=files;const search=input('intake-search').value.toLocaleLowerCase('de');byId('intake-count').textContent=number(files.filter(s=>/\.csv$/i.test(s.file.name)).length)+' CSV-Dateien · '+number(files.filter(s=>s.persisted||intakeStatus.has(s.file as File)).length)+' mit Verarbeitungsstatus';
  table(byId('week-intake'), ['Datei', 'Exporttyp', 'Fachlicher Quell-/BASE-Stichtag', 'ISO-Woche', 'Dateigröße', 'Prüfstatus', 'Lieferrolle und Strategie', 'Schlüssel','Archiv','Veröffentlichung'],
    files.filter(({ file }) => /\.csv$/i.test(file.name)&&file.name.toLocaleLowerCase('de').includes(search)).map(({ file,persisted }) => {
      const match = identity(persisted?.name??file.name);
      return [file.name, match?.kind ?? 'Unbekannt', {text:date(match?.execution),value:match?.execution??null}, match ? isoWeek(match.execution) : '—',
        {text:bytes(file.size),value:file.size}, persisted?.state ?? intakeStatus.get(file as File) ?? (match ? 'In der Warteschlange' : filenameDiagnostic(file.name)), match ? sourceRole(match.kind,Boolean(match.base)) + ' · ' + sourceStrategy(match.kind) : '—', match ? adapters[match.kind].keyColumns.join(', ') : '—', persisted?.archive??'Noch nicht bestätigt',persisted?.publication??'Noch nicht bestätigt'];
    }), 'Keine CSV-Dateien im Eingang.');
}
action('week-report', 'Importlauf-Protokoll bereitstellen', () => {
  if (!weeklyRun) return fail('Es ist noch kein Importlaufbericht vorhanden.');
  if (pilotScope) return fail('Der Bericht zum Echtdatenpilot liegt geprüft im privaten Arbeitsordner.');
  download('EWD-Importlauf.json', json(weeklyRun));
  return 'Importlaufbericht bereitgestellt.';
}, 'click', false);
displayWeek();

const correctionChoices: { name: string; path?:string; kind: Kind; execution: string; hash: string; previous: string | null; proof: string }[] = [];
action('week-conflicts', 'Konflikte prüfen', async () => {
 const store = requireImport(); if (!sourceHandle) return fail('Verbinden Sie den Stammordner.'); correctionChoices.length = 0;
 const incoming = await weekFiles(sourceHandle);
 for (const source of incoming) {
  const id = identity(source.file.name); if (!id) continue;
  const part = basePartIdentity(source.file.name);
  const previous = store.entries.findLast(e => e.kind === id.kind && e.execution === id.execution && (!part || e.baseGroup) &&
   (id.kind !== 'REF_001' || sameReferenceVersion(e.source?.originalName, source.file.name))); if (!part && !previous && incoming.filter(item=>{const guess=identity(item.file.name);return guess?.kind===id.kind&&guess.execution===id.execution;}).length<2) continue;
  const result = await worker<{ parsed: Parsed; payload: string }>({ file: source.file, scratch: privateHandle }, () => {}, true); if (result.parsed.hash === previous?.hash) continue;
  correctionChoices.push({ name: source.file.name, path:source.relativePath, kind: id.kind, execution: id.execution, hash: result.parsed.hash, previous: previous?.id ?? null,
   proof: (source.relativePath??source.file.name) + ' · ' + id.kind + ' · ' + date(id.execution) + ' · Original-SHA-256 ' + result.parsed.hash + ' · Vorgänger ' + (previous?.id ?? 'Kein gespeicherter Stand') + ' / ' + (previous?.hash ?? '—') + ' · gültige Zeilen ' + number(result.parsed.storedRows ?? result.parsed.partition.rows.length) });
 }
 options(select('week-correction'), correctionChoices.map((item, i) => [String(i), item.path??item.name])); showCorrection(); return 'Konfliktvorschau geprüft. Bestätigen Sie nur die gewünschte konkrete Revision.';
});
function showCorrection() { byId('week-correction-proof').textContent = correctionChoices[Number(select('week-correction').value)]?.proof ?? 'Keine geprüfte Konfliktdatei vorhanden.'; input('week-correction-confirm').checked = false; }
select('week-correction').addEventListener('change', showCorrection);
action('week-correction-run', 'Korrektur und Freigabe', async () => {
 if (!input('week-correction-confirm').checked) return fail('Bestätigen Sie die konkrete geprüfte Korrektur.');
 chosenCorrection = correctionChoices[Number(select('week-correction').value)]; if (!chosenCorrection) return fail('Prüfen Sie die Datei erneut.'); return launchWeek();
}, 'click', false);

byId('error-catalog-version').textContent = errorCatalogVersion;
table(byId('error-catalog'), ['Interner EWD-Code','Quelle','Fachliche Fehlergruppe','Obergruppe','Regelart','Statische geprüfte Muster','Regelreihenfolge · keine Dringlichkeit','Revision'], errorCatalog.map(rule=>[rule.code,rule.kind,rule.label,rule.cluster,rule.mode==='exact'?'Genaue normalisierte Kategorie':'Statische Überschrift am Meldungsanfang',rule.aliases.join(' / '),rule.priority,rule.revision]), 'Keine Regeln.');
let latestErrorCoverage:ReturnType<ReturnType<typeof errorCoverageSession>['finish']>|undefined;
let unknownMessages: (string|number)[][] = [];
function showUnknown() { table(byId('error-unknown'), ['Quelle','Stichtag','Originaltext · privat'], unknownMessages, 'Keine unbekannten Meldungen.'); }
action('error-audit','Lokale Fehlerregeln prüfen',async()=>{
 const coverage=errorCoverageSession();const store=requireLedger(), counts=new Map<string,number>(); unknownMessages=[];
 for(const entry of store.active().filter(e=>e.kind==='KA_003'||e.kind==='KA_006')){
  const part=await store.load(entry);coverage.add(part);
  for(const row of part.rows){const raw=cell(part.kind,row,part.kind==='KA_003'?'Fehlergrund':'FEHLERGRUND')??'', result=classifyErrors(part.kind as 'KA_003'|'KA_006',raw);
   const local=mappingRules.findLast(rule=>rule.kind===part.kind&&rule.dimension==='error'&&rule.raw===raw.trim());
   const category=local?'Lokale ausdrückliche Zuordnung':result.state==='empty'?'Ohne Fehlergrund':result.state==='unknown'?'Unbekannt · lokal prüfen':result.state==='blocked'?'Sensibler unbekannter Text · gesperrt':result.state==='partial'?'Teilweise erkannt · lokal prüfen':result.labels.length>1?'Bekannt · Mehrfachfehler':'Bekannte Gruppe';
   counts.set(part.kind+' · '+category,(counts.get(part.kind+' · '+category)??0)+1);
   if(['unknown','blocked','partial'].includes(result.state)&&!local)unknownMessages.push([part.kind,date(part.execution),raw]);
  }
 }
 latestErrorCoverage=coverage.finish();table(byId('error-coverage-unique'),['Eindeutige Objekte · letzter Stand je ID','Anzahl'],Object.entries(latestErrorCoverage.uniqueObjectsLatest),'Keine Objekte.');table(byId('error-coverage-messages'),['Meldungserkennung · eigener Nenner','Anzahl'],Object.entries(latestErrorCoverage.messages),'Keine Meldungen.');
 table(byId('error-audit-table'),['Regelprüfung / Abdeckung','Objektbeobachtungen'],[...counts], 'Keine Quellbeobachtungen.');showUnknown();
 byId('error-audit-status').textContent=errorCatalogVersion+' · '+number(unknownMessages.length)+' unbekannte Meldungen. Bekannte Überschriften sind erkannt; variable Detailzeilen bleiben unverändert privat. Die exakten lokalen Zuordnungen unten werden mit Revision gespeichert. Keine historischen Freigaben werden verändert. RC3.6.2-Regelstand nicht verfügbar: vollständige Wiederherstellung erst nach lokalem Referenzabgleich belegbar.';
 return 'Lokale Fehlerprüfung abgeschlossen.';
},'click',false);

action('week-file-run','Synthetische Ausnahme · gleiche Engine',()=>{if(!memory||pilotScope)return fail('Dieser Ausnahmeweg erfordert den synthetischen Test im Fenster.');return launchWeek();},'click',false);

input('intake-search').addEventListener('input',()=>displayIntake(intakeFiles));
const globalImportBox = byId('global-import');
const globalImportPhase = element('strong'), globalImportDetails = element('span'), globalImportAbort = element('button','Import bewusst abbrechen');
globalImportAbort.type = 'button';
globalImportAbort.onclick = () => { weekAbort?.abort(); cancel?.(); updateGlobalProgress(); };
function updateGlobalProgress() {
 const trace = activeTrace;
 if (!trace) {
   globalImportBox.textContent = weeklyRun ? 'Letzter Import: '+weeklyRun.phase : 'Kein Import aktiv';
   return;
 }
 if (!globalImportPhase.isConnected) globalImportBox.replaceChildren(globalImportPhase,globalImportDetails,globalImportAbort);
 const v = trace.value, p = trace.current;
 const stopped = weekAbort?.signal.aborted;
 const since = (performance.now()-trace.lastProgress)/1000;
 const waiting = stopped ? 'Abbruch angefordert · sicherer Schritt wird abgeschlossen' :
   trace.pending ? 'Warte auf Dateizugriff · '+number(trace.pending)+' ausstehend' : 'Verarbeitung im Hintergrund';
 const progress = p.progress, counts = v.fileOutcomes;
 globalImportPhase.textContent = p.phase;
 globalImportDetails.textContent = (v.currentFile?' · '+v.currentFile:'') +
   (progress?' · '+number(progress.done)+(progress.total===null?'':' / '+number(progress.total))+' '+progress.unit:'') +
   (counts ? ' · '+number(counts.stored)+' übernommen, '+number(counts.duplicate)+' Dubletten, '+number(counts.conflict)+
    ' Konflikte, '+number(counts.error)+' Fehler, '+number(counts.open)+' offen' : '') +
   ' · Laufzeit '+number((performance.now()-trace.started)/1000)+' s · Letzter bestätigter Fortschritt vor '+number(since)+
   ' s · '+waiting+(since>=60&&!stopped?' · Seit mindestens einer Minute kein Fortschritt bestätigt':'');
 globalImportAbort.disabled = Boolean(stopped) || !weekAbort;
}
window.addEventListener('beforeunload',event=>{if(activeTrace){event.preventDefault();event.returnValue='';}});

action('error-coverage-save','Lokale Abdeckungsübersicht speichern',()=>{if(!latestErrorCoverage)return fail('Zuerst lokale Fehlerregeln prüfen.');download('EWD-Fehlerkatalog-Abdeckung-privat.json',json(latestErrorCoverage));return 'Abdeckungsübersicht nur im geschützten Firmenbereich aufbewahren. Nicht nach GitHub oder in die Cloud übertragen.';},'click',false);

mountPlatform({ technical: byId('platform-content'), tariff: byId('tariff-content'),
  reference: byId('reference-content'), geo: byId('geo-content'), topics: byId('topics-content') },()=>({workspace:privateFolder??fail('Stammordner zuerst öffnen.'),ledger:requireImport()}),(id,label,fn)=>action(id,label,fn));

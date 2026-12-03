import { boards, widgets } from './boards';
import { fail, isLayout, json, type Partition } from './contracts';
import { directoryPicker, readText } from './files';
import { maxImportBytes, type ImportPhase, type ImportResult } from './importer';
import { Operation, comparableMeasurements } from './observability';
import { prepareRelease, publish, viewerPackage } from './publish';
import { scanReleases } from './release';
import { byId, download, element, number, options, status, table, userError } from './ui';
import { allOrders, decodeWorkspace, emptyWorkspace, encodeWorkspace, folderDataStore, withImport, workspaceFootprint,
  type DataStore, type Workspace } from './workspace';

import { chooseWritable, type FolderWriter } from './write-files';

declare const __WORKER_SOURCE__: string;

type Scan = Awaited<ReturnType<typeof scanReleases>>;
type ActionResult = { message: string; updated?: Workspace; observe?: boolean };
type WorkerResult = { imported?: ImportResult; partitions: Partition[] };
type Progress = { phase: ImportPhase; done: number; total: number };

const select = (id: string) => byId<HTMLSelectElement>(id);
const input = (id: string) => byId<HTMLInputElement>(id);
const button = (id: string) => byId<HTMLButtonElement>(id);

let data = emptyWorkspace();
let store: DataStore | undefined;
let results: FolderWriter | undefined;
let privateFolder: FolderWriter | undefined;
let sizeOnDisk: Awaited<ReturnType<typeof workspaceFootprint>> | undefined;
let scan: Scan | undefined;
let queue: File[] = [];
let busy = false;
let stopWorker: (() => void) | undefined;

function navigation() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-panel]')];
  const known = links.find(link => link.hash === location.hash);
  if (!known && location.hash === '#content') return;
  const panel = known?.hash ?? '#cockpit';
  document.querySelectorAll<HTMLElement>('[data-module]').forEach(node => { node.hidden = '#' + node.id !== panel; });
  for (const link of links) {
    if (link.hash === panel) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', navigation);

function queueFiles(files: File[]) {
  queue = files.filter(file => /\.csv$/i.test(file.name));
  options(select('csv-queue'), queue.length ? queue.map((file, i) => [String(i), file.name]) : [['', 'Keine Datei ausgewählt']]);
  status(queue.length ? queue.length + ' CSV-Datei(en) bereit. Wählen Sie eine Datei zur Prüfung.' : 'Keine CSV-Datei gefunden.', !queue.length);
}

input('csv-input').addEventListener('change', () => {
  queueFiles(Array.from(input('csv-input').files ?? []));
  input('csv-input').value = '';
});

function overview(entries: [string, string | number][]) {
  byId('overview').replaceChildren(...entries.flatMap(([label, value]) => [element('dt', label), element('dd', String(value))]));
}
function render() {
  const last = data.imports.at(-1);
  const bytes = data.imports.reduce((sum, batch) => sum + batch.bytes, 0);
  const rowCount = data.imports.reduce((sum, batch) => sum + batch.rows.length, 0);
  const dates = new Set(data.imports.flatMap(batch => batch.dates));
  const latest = scan?.valid[0]?.manifest;
  const latestManual = manualSequence();
  overview([
    ['Testaufträge', rowCount], ['Stichtage', dates.size], ['Letzter Import', last ? new Date(last.at).toLocaleString('de-DE') : 'Noch kein Import'],
    ['Entwurf', data.draft ? 'Gespeichert · ' + data.draft.partitions.length + ' Stichtag(e)' : 'Noch kein Entwurf'],
    ['Freigabe', scan?.conflicted ? 'Versionskonflikt' :
      latest ? 'Version ' + latest.generation : latestManual ? 'Manuelles Paket ' + latestManual : 'Noch keine Freigabe'],
    ['Arbeitsordner', store ? 'Verbunden' : 'Arbeitsstand nur im Fenster'], ['Eingelesene Daten', number(bytes) + ' Byte'],
  ]);
  byId('store-status').textContent = store ? 'Privater Arbeitsordner verbunden.' + (sizeOnDisk ?
    ' ' + sizeOnDisk.versions + ' gespeicherte Stände · ' + number(sizeOnDisk.bytes) + ' Byte.' : '') :
    'Ohne Arbeitsordner bleibt der Stand in diesem Fenster. Für später „Arbeitsstand sichern“ wählen.';
  table(byId('data-table'), ['Importiert', 'Zeilen', 'Dateigröße', 'Stichtage', 'Prüfsumme (Anfang)'],
    data.imports.map(batch => [new Date(batch.at).toLocaleString('de-DE'), batch.rows.length, number(batch.bytes) + ' Byte',
      batch.dates.join(', '), batch.hash.slice(0, 12)]), 'Noch keine Testdateien übernommen.');
  table(byId('performance-table'), ['Vorgang', 'Phase', 'Laufzeit (ms)', 'Zeilen', 'Byte', 'Zeilen/s'],
    data.metrics.slice(-100).reverse().map(metric => [metric.operation.slice(0, 8), metric.phase, number(metric.ms), metric.rows,
      metric.bytes, metric.ms > 0 && metric.rows ? number(metric.rows * 1000 / metric.ms) : '–']), 'Noch keine Messungen.');
  table(byId('comparison-table'), ['Phase', 'Zeilen', 'Byte', 'Messungen', 'Median (ms)', 'p95 (ms)'],
    comparableMeasurements(data.metrics).map(group => [group.phase, group.rows, group.bytes, group.n,
      group.median === null ? 'Zu wenige Messungen' : number(group.median),
      group.p95 === null ? 'Zu wenige Messungen' : number(group.p95)]), 'Noch keine Vergleichswerte.');
  select('layout').value = data.layout;
  byId('release-status').textContent = (results ? 'Ergebnisordner verbunden.' : 'Kein Ergebnisordner verbunden. Ein Ergebnispaket lässt sich herunterladen.') +
    (data.draft ? draftIsCurrent() ? ' Entwurf wurde gespeichert.' : ' Der Entwurf stammt aus einem früheren Stand. Speichern Sie einen neuen Entwurf.' :
      ' Speichern Sie zuerst einen Entwurf.') + scanNotes();
  options(select('rollback-version'), (scan?.valid ?? []).map(({ manifest }) => [manifest.id,
    'Version ' + manifest.generation + ' · ' + manifest.id.slice(0, 6)]));
  table(byId('versions'), ['Version', 'Erstellt', 'Stichtage', 'Herkunft'],
    (scan?.valid ?? []).map(({ manifest, partitions }) => [manifest.generation,
      new Date(manifest.created).toLocaleString('de-DE'), partitions.length,
      manifest.rollbackOf ? 'Rückfall auf ' + manifest.rollbackOf.slice(0, 8) : 'Veröffentlichung']), 'Noch keine gültigen Versionen gefunden.');
  renderLogs();
}
function renderLogs() {
  const allowed = data.events.filter(entry => (!select('severity').value || entry.severity === select('severity').value) &&
    (!select('phase').value || entry.phase === select('phase').value));
  options(select('phase'), [['', 'Alle'], ...[...new Set(data.events.map(entry => entry.phase))].sort()
    .map((phase): [string, string] => [phase, phase])]);
  table(byId('log-table'), ['Zeit', 'Vorgang', 'Schweregrad', 'Phase', 'Meldung'],
    allowed.slice(-100).reverse().map(entry => [new Date(entry.time).toLocaleString('de-DE'), entry.operation.slice(0, 8),
      entry.severity, entry.phase, entry.message]), 'Keine Meldungen für diese Auswahl.');
}
for (const id of ['severity', 'phase']) select(id).addEventListener('change', renderLogs);
byId('widgets').append(...widgets.map(widget => element('li',
  widget.title + ' · ' + boards.filter(board => board.widgets.includes(widget.id)).map(board => board.title).join(', '))));

function scanNotes() {
  if (!scan) return '';
  return (scan.conflicted ? ' Es gibt widersprüchliche Versionsnummern. Die Veröffentlichung ist gesperrt.' : '') +
    (scan.rejected ? ' ' + scan.rejected + ' beschädigte Freigabe(n) ausgelassen.' : '') +
    (scan.staged ? ' ' + scan.staged + ' unvollständige Freigabe(n) ausgelassen.' : '');
}
function manualSequence() {
  return Math.max(0, ...data.events.filter(entry => entry.phase === 'Veröffentlichung')
    .map(entry => Number(/^Paketversion=(\d+)$/.exec(entry.detail ?? '')?.[1] ?? 0)));
}
function draftIsCurrent() {
  return Boolean(data.draft && data.draft.layout === data.layout &&
    json(data.draft.sourceHashes) === json(data.imports.map(batch => batch.hash)));
}
function currentDraft() {
  if (!data.draft) return fail('Speichern Sie zuerst einen Entwurf.');
  if (!draftIsCurrent()) return fail('Importstand oder Layout haben sich geändert. Speichern Sie einen neuen Entwurf.');
  return data.draft;
}
function nextGeneration() {
  return Math.max(scan?.highestMarker ?? 0, manualSequence()) + 1;
}
const isAborted = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

function appendObservation(base: Workspace, op: Operation): Workspace {
  return { ...base, events: [...base.events, ...op.events], metrics: [...base.metrics, ...op.metrics] };
}

function bind(id: string, phase: string, fn: (op: Operation) => Promise<ActionResult> | ActionResult, event = 'click') {
  byId(id).addEventListener(event, async () => {
    if (busy) return;
    busy = true;
    const controls = [...document.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>('button,input,select')]
      .filter(control => !control.disabled);
    for (const control of controls) control.disabled = true;
    const op = new Operation();
    let success: ActionResult | undefined;
    let message: string;
    status('Aktion läuft …');
    try {
      success = await fn(op);
      message = success.message;
      if (success.observe !== false) op.log('Info', phase, message);
    } catch (error) {
      message = userError(error);
      op.log(isAborted(error) ? 'Warnung' : 'Fehler', phase, message,
        error instanceof Error ? error.name : 'Unbekannter Fehler');
    }
    const candidate = success?.updated ?? data;
    let saveFailed = false;
    try {
      if (success?.observe !== false) {
        const updated = appendObservation(candidate, op);
        if (store) {
          const started = performance.now();
          const bytes = await store.save(updated);
          op.measure('Arbeitsstand speichern', started, bytes);
          if (privateFolder) sizeOnDisk = await workspaceFootprint(privateFolder).catch(() => undefined);
        }
        data = store ? { ...updated, metrics: [...updated.metrics, op.metrics.at(-1)!] } : updated;
      } else {
        data = candidate;
      }
    } catch (error) {
      saveFailed = true;
      op.log('Fehler', 'Arbeitsstand speichern', userError(error), 'Schreibprüfung');
      data = appendObservation(data, op);
      message = (success?.updated ? 'Die Änderung am Arbeitsstand wurde nicht übernommen. ' : message + ' ') +
        'Das Protokoll liegt nur im Fenster vor. ' + userError(error);
    } finally {
      render();
      status(message, !success || saveFailed);
      if (id === 'import-run') byId('progress-label').textContent = success && !saveFailed ? 'Übernahme abgeschlossen.' : 'Import ohne bestätigte Übernahme beendet.';
      for (const control of controls) control.disabled = false;
      busy = false;
    }
  });
}

function updateProgress(phase: ImportPhase, done: number, total: number) {
  const captions: Record<ImportPhase, string> = {
    lesen: 'Datei lesen', struktur: 'Spalten prüfen', pruefen: 'Testaufträge prüfen',
    aufbereiten: 'Ergebnisse berechnen', speichern: 'Geprüften Stand übernehmen',
  };
  byId('progress-label').textContent = captions[phase] + (total > 1 ? ' · ' + number(done) + ' von ' + number(total) : ' …');
  const bar = byId<HTMLProgressElement>('progress');
  if (total) { bar.max = total; bar.value = done; }
  else bar.removeAttribute('value');
}

function processInWorker(rows: Parameters<typeof allOrders>[0], file: File | undefined,
  onProgress: (progress: Progress) => void): Promise<WorkerResult> {
  const url = URL.createObjectURL(new Blob([__WORKER_SOURCE__], { type: 'text/javascript' }));
  return new Promise<WorkerResult>((resolve, reject) => {
    let worker: Worker;
    const close = () => {
      worker?.terminate();
      URL.revokeObjectURL(url);
      stopWorker = undefined;
      button('cancel').disabled = true;
    };
    try { worker = new Worker(url); }
    catch (error) { close(); reject(error); return; }
    if (file) {
      stopWorker = () => { close(); reject(new DOMException('Abgebrochen', 'AbortError')); };
      button('cancel').disabled = false;
    }
    worker.onerror = () => { close(); reject(new Error('Die Verarbeitung im Hintergrund konnte nicht starten.')); };
    worker.onmessage = ({ data: result }) => {
      if (result.progress) { onProgress(result.progress); return; }
      close();
      if (result.error) reject(new Error(result.error));
      else resolve(result);
    };
    try { worker.postMessage({ file, rows: allOrders(rows),
      known: { hashes: rows.imports.map(batch => batch.hash), dates: rows.imports.flatMap(batch => batch.dates) } }); }
    catch (error) { close(); reject(error); }
  });
}
button('cancel').addEventListener('click', () => stopWorker?.());

bind('source-folder', 'Organisation', async () => {
  const directory = await directoryPicker('read');
  const files = [];
  for await (const [name, handle] of directory.entries()) {
    if (/\.csv$/i.test(name) && handle.kind === 'file') files.push(await (handle as FileSystemFileHandle).getFile());
  }
  queueFiles(files.sort((a, b) => a.name.localeCompare(b.name)));
  return { message: files.length + ' CSV-Datei(en) im Testordner gefunden.', observe: false };
});

bind('import-run', 'Import', async op => {
  const file = select('csv-queue').value === '' ? undefined : queue[Number(select('csv-queue').value)];
  if (!file || !file.size || file.size > maxImportBytes) fail('Wählen Sie eine gefüllte CSV-Testdatei bis 64 MiB.');
  const start = performance.now();
  let launched = start;
  let checked = start;
  let phase: ImportPhase = 'lesen';
  updateProgress('lesen', 0, 0);
  try {
    const result = await processInWorker(data, file, progress => {
      if (progress.phase !== phase) {
        op.log('Info', progress.phase === 'struktur' ? 'Datei prüfen' : progress.phase === 'aufbereiten' ? 'Ergebnisse berechnen' :
          progress.phase === 'lesen' ? 'Lesen' : 'Datei prüfen', byId('progress-label').textContent ?? 'Prüfung');
        if (progress.phase === 'struktur') {
          launched = performance.now();
          op.measure('Lesen', start, file.size);
        }
        if (progress.phase === 'aufbereiten') {
          checked = performance.now();
          op.measure('Datei prüfen', launched, file.size);
        }
        phase = progress.phase;
      }
      updateProgress(progress.phase, progress.done, progress.total);
    });
    const parsed = result.imported!;
    op.measure('Ergebnisse berechnen', checked, file.size, data.imports.reduce((sum, batch) => sum + batch.rows.length, parsed.rows.length));
    op.measure('Import', start, parsed.bytes, parsed.rows.length);
    const updated = withImport(data, parsed);
    updateProgress('speichern', 1, 1);
    byId('progress-label').textContent = 'Datei geprüft. Arbeitsstand wird übernommen.';
    return { message: parsed.rows.length + ' Testaufträge übernommen. Speichern Sie im Release Center einen Entwurf.', updated };
  } catch (error) {
    byId('progress-label').textContent = 'Import ohne Änderung beendet.';
    throw error;
  }
});

bind('workspace-folder', 'Organisation', async () => {
  const selected = await chooseWritable('workspace', results?.directory);
  const adapter = folderDataStore(selected);
  const loaded = await adapter.load();
  let updated = loaded.data;
  if (!loaded.data.imports.length && !loaded.data.events.length && !loaded.data.draft) {
    if (data.imports.length || data.events.length || data.draft || data.layout !== 'compact') {
      await adapter.save(data);
      updated = data;
    }
  } else if (data.imports.length && !store && !confirm('Der Ordner enthält einen Arbeitsstand. Möchten Sie den Stand im Fenster durch diesen gespeicherten Stand ersetzen?')) {
    return { message: 'Der Stand im Fenster bleibt geöffnet.', observe: false };
  }
  store = adapter;
  privateFolder = selected;
  sizeOnDisk = await workspaceFootprint(selected).catch(() => undefined);
  return { message: 'Privater Arbeitsordner geöffnet.' + (loaded.invalid ? ' Ein beschädigter neuerer Stand wurde ausgelassen.' : ''),
    updated, observe: false };
});
bind('backup', 'Organisation', async () => {
  download('EWD-Privater-Arbeitsstand.json', await encodeWorkspace(data, 0));
  return { message: 'Private Sicherung zum Herunterladen bereit. Geben Sie sie nicht als Ergebnispaket weiter.', observe: false };
});
bind('restore', 'Organisation', async () => {
  const control = input('restore');
  const file = control.files?.[0];
  control.value = '';
  if (!file) return { message: 'Keine Sicherung ausgewählt.', observe: false };
  const recovered = await decodeWorkspace(await readText(file, 192 * 1024 * 1024));
  if ((data.imports.length || data.draft) && !confirm('Möchten Sie den aktuellen Stand im Fenster durch die ausgewählte Sicherung ersetzen?')) {
    return { message: 'Der Stand im Fenster bleibt geöffnet.', observe: false };
  }
  return { message: 'Geprüfte Sicherung geöffnet.', updated: recovered.data };
}, 'change');

bind('save-layout', 'Layout', () => {
  const layout = select('layout').value;
  if (!isLayout(layout)) fail('Wählen Sie eine verfügbare Darstellung.');
  return { message: 'Layout im Arbeitsstand gespeichert. Speichern Sie einen neuen Entwurf, um es zu veröffentlichen.',
    updated: { ...data, layout } };
});
bind('draft', 'Veröffentlichung', async op => {
  if (!data.imports.length) fail('Übernehmen Sie zuerst eine synthetische Testdatei.');
  const start = performance.now();
  const { partitions } = await processInWorker(data, undefined, () => {});
  op.measure('Ergebnisse berechnen', start, 0, data.imports.reduce((sum, batch) => sum + batch.rows.length, 0));
  await prepareRelease(partitions, data.layout, 1);
  return { message: 'Entwurf gespeichert. Er steht Anwendern noch nicht zur Verfügung.',
    updated: { ...data, draft: { partitions, layout: data.layout, saved: new Date().toISOString(), sourceHashes: data.imports.map(batch => batch.hash) } } };
});
bind('validate', 'Veröffentlichung', async () => {
  const draft = currentDraft();
  await prepareRelease(draft.partitions, draft.layout, 1);
  return { message: 'Der Entwurf ist vollständig und kann veröffentlicht werden.' };
});

bind('results-folder', 'Veröffentlichung', async () => {
  const chosen = await chooseWritable('results', privateFolder?.directory);
  scan = await scanReleases(chosen);
  results = chosen;
  return { message: 'Ergebnisordner geöffnet.' + scanNotes(), observe: false };
});
bind('refresh', 'Veröffentlichung', async () => {
  if (!results) fail('Wählen Sie zuerst den Ergebnisordner aus.');
  scan = await scanReleases(results);
  return { message: 'Versionsliste geprüft.' + scanNotes(), observe: false };
});

async function releaseDraft(simulated: boolean, op: Operation) {
  if (!results) fail('Wählen Sie zuerst den Ergebnisordner aus oder laden Sie ein Ergebnispaket herunter.');
  const draft = currentDraft();
  scan = await scanReleases(results);
  if (scan.conflicted) fail('Die Versionsliste enthält einen Konflikt. Es wurde keine neue Version freigegeben.');
  const start = performance.now();
  const prepared = await prepareRelease(draft.partitions, draft.layout, nextGeneration());
  const interrupted = new Error('Simulierte Unterbrechung vor dem Freigabemarker');
  try {
    await publish(results, prepared, async () => { if (simulated) throw interrupted; });
  } catch (error) {
    if (error !== interrupted) throw error;
    scan = await scanReleases(results);
    op.log('Warnung', 'Veröffentlichung', 'Die Testfreigabe wurde vor dem letzten Schritt unterbrochen.', interrupted.message);
    return { message: 'Unterbrechung simuliert. Die letzte gültige Version bleibt verfügbar.' };
  }
  scan = await scanReleases(results);
  op.measure('Veröffentlichung', start, Object.values(prepared.partitions).reduce((sum, x) => sum + new TextEncoder().encode(x).length, 0));
  return { message: 'Version ' + prepared.manifest.generation + ' veröffentlicht.' };
}
bind('publish', 'Veröffentlichung', op => releaseDraft(false, op));
bind('simulate', 'Veröffentlichung', op => releaseDraft(true, op));

bind('manual', 'Veröffentlichung', async op => {
  const draft = currentDraft();
  const prepared = await prepareRelease(draft.partitions, draft.layout, nextGeneration());
  download('EWD-Ergebnisse-V' + prepared.manifest.generation + '-' + prepared.manifest.id.slice(0, 8) + '.json', viewerPackage(prepared));
  op.log('Info', 'Veröffentlichung', 'Manuelles Ergebnispaket vorbereitet.', 'Paketversion=' + prepared.manifest.generation);
  return { message: 'Geprüftes Ergebnispaket zum Herunterladen bereit.' };
});
bind('rollback', 'Veröffentlichung', async op => {
  if (!results) fail('Wählen Sie zuerst den Ergebnisordner aus.');
  const id = select('rollback-version').value;
  scan = await scanReleases(results);
  if (scan.conflicted) fail('Klären Sie zuerst den Versionskonflikt.');
  const old = scan.valid.find(item => item.manifest.id === id);
  if (!old || old === scan.valid[0]) fail('Wählen Sie eine frühere, intakte Version für den Rückfall.');
  const start = performance.now();
  const prepared = await prepareRelease(old.partitions, old.manifest.layout, nextGeneration(), old.manifest.id);
  await publish(results, prepared);
  scan = await scanReleases(results);
  op.measure('Veröffentlichung', start);
  op.log('Info', 'Veröffentlichung', 'Rückfall auf Version ' + old.manifest.generation + ' veröffentlicht.', 'Quelle=' + old.manifest.id);
  return { message: 'Rückfall als Version ' + prepared.manifest.generation + ' veröffentlicht.' };
});
bind('report', 'Organisation', () => {
  const events = data.events.slice(-40).map(entry => [
    new Date(entry.time).toLocaleString('de-DE'), entry.severity, entry.phase, entry.message,
  ].join(' · '));
  const measurements = data.metrics.slice(-25).map(metric => metric.phase + ' · ' + number(metric.ms) +
    ' ms · ' + metric.rows + ' Zeilen · ' + number(metric.bytes) + ' Byte');
  download('EWD-Pruefbericht-0.2.0.txt', '\ufeff' + [
    'EWD Dashboard 0.2.0 · Prüfbericht mit synthetischen Testdaten',
    'Erstellt: ' + new Date().toLocaleString('de-DE'),
    'Erfasste Vorgänge: ' + data.events.length,
    'Freigegebene Version im Ergebnisordner: ' + (scan?.conflicted ? 'Konflikt' : scan?.valid[0]?.manifest.generation ?? 'Keine geprüft'),
    'Fehler: ' + data.events.filter(entry => entry.severity === 'Fehler').length,
    'Warnungen: ' + data.events.filter(entry => entry.severity === 'Warnung').length,
    '', 'Letzte Meldungen', ...events, '', 'Letzte Messungen', ...measurements,
    '', 'Für die genaue Auswertung geben Sie das getrennte technische Protokoll weiter.',
  ].join('\r\n'), 'text/plain;charset=utf-8');
  return { message: 'Lesbarer Bericht zum Herunterladen bereit.', observe: false };
});
bind('log-export', 'Organisation', () => {
  download('EWD-Technisches-Protokoll-0.2.0.json', json({ format: 'ewd-operations-1', browser: navigator.userAgent,
    protocol: location.protocol, version: '0.2.0', events: data.events, measurements: data.metrics }));
  return { message: 'Technisches Protokoll zum Herunterladen bereit.', observe: false };
});

navigation();
render();
status('Bereit. Öffnen Sie einen privaten Arbeitsordner oder beginnen Sie im Import Center.');

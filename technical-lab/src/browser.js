'use strict';

const $ = id => document.getElementById(id);
const runPrefix = 'ewd-lab-';
const cacheName = 'ewd-offline-technical-lab-v1';
const environment = { browser: navigator.userAgent, protocol: location.protocol };
const records = [];
let active;
let busy = false;

function makeRecord(action, check, outcome, details) {
  return { at: new Date().toISOString(), action, check, outcome, details };
}

function technicalReport() {
  return { version: LAB_VERSION, environment: { ...environment, testPlace: $('test-place').value }, records };
}

function record(entry) {
  records.push(entry);
  $('status').textContent = entry.check + ' · ' + entry.outcome;
  $('report').textContent = JSON.stringify(technicalReport(), null, 2);
  $('guide-action').textContent = entryText(entry);
  renderGuide();
}

function bind(id, check, fn, event = 'click', action = id) {
  $(id).addEventListener(event, async () => {
    if (busy) return;
    busy = true;
    const controls = [...document.querySelectorAll('button, input, select')].filter(control => !control.disabled);
    for (const control of controls) control.disabled = true;
    $('status').textContent = check + ' läuft …';
    $('guide-action').textContent = 'Die Prüfung läuft. Bitte warten.';
    try {
      record(makeRecord(action, check, 'Pass', await fn()));
    } catch (error) {
      // Browser exceptions can contain full local paths.
      const message = error.constructor === Error ? error.message : error.name;
      record(makeRecord(action, check, 'Fail', message));
    } finally {
      busy = false;
      for (const control of controls) control.disabled = false;
    }
  });
}

function requirePass(condition, message) {
  if (!condition) throw new Error(message);
}

const newId = () => crypto.randomUUID().replaceAll('-', '');

function storeFor(folder, written) {
  return {
    async read(name) {
      const file = await (await folder.getFileHandle(name)).getFile();
      return new Uint8Array(await file.arrayBuffer());
    },
    async write(name, bytes) {
      requirePass(written, 'Schreibzugriff nur im neu erstellten eigenen Testlauf');
      if (!written.has(name)) {
        let exists = false;
        for await (const [entry] of folder.entries()) if (entry === name) exists = true;
        requirePass(!exists, 'Dateiname bereits belegt');
      } else {
        requirePass(await sha256(await this.read(name)) === written.get(name), 'Testdatei wurde verändert');
      }
      const hash = await sha256(bytes);
      const handle = await folder.getFileHandle(name, { create: true });
      const stream = await handle.createWritable();
      try {
        await stream.write(bytes);
        await stream.close();
      } catch (error) {
        await stream.abort().catch(() => {});
        throw error;
      }
      written.set(name, hash);
    },
    async list() {
      const names = [];
      for await (const [name, handle] of folder.entries()) {
        if (handle.kind === 'file') names.push(name);
      }
      return names;
    },
  };
}

function requirePicker() {
  requirePass(typeof showDirectoryPicker === 'function', 'Ordnerdialog fehlt. Manueller Pakettest bleibt verfügbar.');
}

function requireRun(write = false) {
  requirePass(active && (!write || active.written), write ? 'Zuerst einen eigenen Testlauf erstellen' : 'Zuerst einen Testlauf öffnen');
  return active;
}

async function releaseState(run) {
  const { current, valid, rejected, ambiguous } = await listReleases(run.store);
  return { runId: run.id, current: current?.generation ?? null, valid: valid.map(item => item.generation), rejected, ambiguous };
}

async function createRun(root) {
  const id = newId();
  const name = runPrefix + id;
  for await (const [entry] of root.entries()) requirePass(entry !== name, 'Laufordner existiert bereits');
  const folder = await root.getDirectoryHandle(name, { create: true });
  const written = new Map();
  const store = storeFor(folder, written);
  await store.write('lab-run.json', jsonBytes({ format: cacheName, id }));
  return { root, folder, written, store, id };
}

bind('new-run', 'Testordner erstellt', async () => {
  requirePicker();
  active = await createRun(await showDirectoryPicker({ mode: 'readwrite' }));
  $('run-id').value = active.id;
  return { runId: active.id };
});

bind('reopen', 'Testlauf lesend geöffnet', async () => {
  requirePicker();
  const id = $('run-id').value.trim();
  requirePass(releaseIds.test(id), '32-stellige Lauf-ID eingeben');
  const root = await showDirectoryPicker({ mode: 'read' });
  const folder = await root.getDirectoryHandle(runPrefix + id);
  const store = storeFor(folder);
  const identity = fromJson(await store.read('lab-run.json'));
  requirePass(identity.format === cacheName && identity.id === id, 'Laufkennung stimmt nicht überein');
  // Keep the initiating tab's ownership when opening a second copy of the same handle.
  if (!active?.written || active.id !== id || !await folder.isSameEntry(active.folder)) {
    active = { store, id };
  }
  return releaseState(active);
});

bind('initial', 'Version 1 veröffentlicht', async () => {
  const run = requireRun(true);
  requirePass((await releaseState(run)).valid.length === 0, 'Bereits eine gültige Version vorhanden');
  await publish(run.store, await makePackage(newId(), 1));
  const result = await releaseState(run);
  requirePass(result.current === 1, 'Version 1 fehlt');
  return result;
});

bind('interrupt', 'Unterbrechung vor Freigabe', async () => {
  const run = requireRun(true);
  requirePass((await releaseState(run)).current === 1 && !run.interrupted, 'Version 1 und ein frischer Unterbrechungstest erforderlich');
  const packet = await makePackage(newId(), 2);
  const release = await openPackage(packet);
  const stop = new Error('Simulierter Abbruch vor Integritätsmarker');
  try {
    await publish(run.store, packet, () => { throw stop; });
  } catch (error) {
    if (error !== stop) throw error;
  }
  requirePass((await run.store.list()).includes(releaseDataName(release.id)), 'Unvollständige Veröffentlichung fehlt');
  const result = await releaseState(run);
  requirePass(result.current === 1 && result.valid.length === 1, 'Version 1 wurde verdrängt');
  run.interrupted = true;
  return result;
});

bind('recover', 'Neue Version 2 veröffentlicht', async () => {
  const run = requireRun(true);
  requirePass(run.interrupted && (await releaseState(run)).current === 1, 'Zuerst Unterbrechung ausführen');
  await publish(run.store, await makePackage(newId(), 2));
  const result = await releaseState(run);
  requirePass(result.current === 2 && result.valid.includes(1), 'Wiederanlauf oder Rückfallversion fehlt');
  return result;
});

bind('inspect', 'Gültige Versionen geprüft', async () => {
  const result = await releaseState(requireRun());
  requirePass(result.current !== null, 'Keine eindeutige gültige Version');
  return result;
});

bind('reader-pass', 'Zweites Fenster laut Anwender geprüft', async () => {
  const run = requireRun(true);
  requirePass((await releaseState(run)).current === 1, 'Version 1 im eigenen Testlauf erforderlich');
  return { source: 'Anwenderbestätigung', observed: [1] };
}, 'click', 'reader-observation');
bind('reader-fail', 'Lesetest laut Anwender fehlgeschlagen', () => {
  throw new Error('Anwender meldet Fehler beim Lesen im zweiten Fenster');
}, 'click', 'reader-observation');

bind('release-pass', 'Versionsfolge laut Anwender geprüft', async () => {
  const run = requireRun(true);
  const state = await releaseState(run);
  requirePass(run.interrupted && state.current === 2 && state.valid.includes(1), 'Abbruch und beide gültigen Versionen erforderlich');
  return { source: 'Anwenderbestätigung', observed: [1, 2] };
}, 'click', 'release-observation');
bind('release-fail', 'Versionsfolge laut Anwender fehlgeschlagen', () => {
  throw new Error('Anwender meldet abweichende Versionsfolge im zweiten Fenster');
}, 'click', 'release-observation');

bind('cleanup', 'Eigene Testdateien gelöscht', async () => {
  const run = requireRun(true);
  const names = await run.store.list();
  for (const name of names) {
    if (!run.written.has(name)) continue;
    requirePass(await sha256(await run.store.read(name)) === run.written.get(name), 'Geänderte Testdatei bleibt erhalten');
  }
  let deleted = 0;
  // Remove markers first so readers cannot select a release being removed.
  names.sort((a, b) => Number(b.startsWith('commit-')) - Number(a.startsWith('commit-')));
  for (const name of names) {
    if (!run.written.has(name)) continue;
    await run.folder.removeEntry(name);
    run.written.delete(name);
    deleted += 1;
  }
  await run.root.removeEntry(runPrefix + run.id);
  active = undefined;
  return { deleted };
});

function wasmBytes() {
  return Uint8Array.from(atob(WASM_BASE64), char => char.charCodeAt(0));
}

let sqlRuntime;
function loadSql() {
  sqlRuntime ??= initSqlJs({ wasmBinary: wasmBytes() });
  return sqlRuntime;
}

bind('worker', 'Worker und SQLite/WASM', async () => {
  const workerSource = 'self.onmessage = async ({ data }) => { try { const SQL = await initSqlJs({ wasmBinary: data }); const db = new SQL.Database(); db.run("CREATE TABLE probe (n INTEGER); INSERT INTO probe VALUES (21), (21)"); const result = db.exec("SELECT sum(n) FROM probe")[0].values[0][0]; db.close(); self.postMessage({ result }); } catch (error) { self.postMessage({ error: error.name }); } };';
  const url = URL.createObjectURL(new Blob([SQL_JS_SOURCE, '\n', workerSource], { type: 'text/javascript' }));
  let worker;
  let timeout;
  try {
    worker = new Worker(url);
    const result = await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Worker-Zeitlimit überschritten')), 15000);
      worker.onmessage = event => resolve(event.data);
      worker.onerror = () => reject(new Error('Worker konnte nicht geladen werden'));
      const bytes = wasmBytes();
      worker.postMessage(bytes, [bytes.buffer]);
    });
    requirePass(result.result === 42, 'SQLite/WASM im Worker fehlgeschlagen: ' + (result.error ?? 'Referenzabweichung'));
    return result;
  } finally {
    clearTimeout(timeout);
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
});

async function cacheTransaction(mode, operation) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open(cacheName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('probe');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('probe', mode);
      const request = operation(transaction.objectStore('probe'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error('Cache-Transaktion abgebrochen'));
    });
  } finally {
    database.close();
  }
}

const checkpointKey = 'guide-checkpoint';
let resumedId;

bind('cache-write', 'Cache-Testwert gespeichert', async () => {
  const packet = await makePackage(newId(), 1);
  const details = { testId: (await openPackage(packet)).id };
  const entry = makeRecord('cache-write', 'Cache-Testwert gespeichert', 'Pass', details);
  await cacheTransaction('readwrite', store => {
    store.put(packet, 'synthetic');
    return store.put({ version: LAB_VERSION, testPlace: $('test-place').value, testId: details.testId, records: [...records, entry] }, checkpointKey);
  });
  resumedId = undefined;
  return details;
});

bind('resume-checks', 'Prüfstand nach Nutzer-Neustart wieder geöffnet', async () => {
  requirePass(!active && !records.some(entry => entry.outcome === 'Pass'), 'Wiederaufnahme erfordert ein frisches Fenster');
  const checkpoint = await cacheTransaction('readonly', store => store.get(checkpointKey));
  requirePass(checkpoint?.version === LAB_VERSION, 'Kein Prüfstand für diese Paketversion gespeichert');
  const packet = await cacheTransaction('readonly', store => store.get('synthetic'));
  requirePass((await openPackage(packet)).id === checkpoint.testId, 'Testwert und Prüfstand stimmen nicht überein');
  resumedId = checkpoint.testId;
  $('test-place').value = checkpoint.testPlace;
  records.unshift(...checkpoint.records);
  focusStep('cache');
  return { source: 'Neustart vom Anwender angegeben' };
});

bind('cache-read', 'Cache-Testwert gelesen', async () => {
  const packet = await cacheTransaction('readonly', store => store.get('synthetic'));
  requirePass(packet, 'Cache-Testwert fehlt');
  const { id } = await openPackage(packet);
  requirePass(!resumedId || resumedId === id, 'Gemerkter Testwert wurde durch einen anderen Lauf ersetzt');
  return { testId: id };
});

bind('cache-clear', 'Cache-Testwert gelöscht', async () => {
  await cacheTransaction('readwrite', store => {
    store.delete(checkpointKey);
    return store.delete('synthetic');
  });
  requirePass(!await cacheTransaction('readonly', store => store.get('synthetic')), 'Cache-Testwert ist weiterhin vorhanden');
  resumedId = undefined;
});

function summaryTable(samples) {
  const table = document.createElement('table');
  const metrics = [['encodeMs', 'Aufbereiten'], ['writeMs', 'Schreiben'], ['readMs', 'Lesen'], ['openMs', 'Öffnen'],
    ['queryMs', 'Erste Abfrage'], ['warmQueryMs', 'Warme Abfrage']];
  for (const [index, cells] of [
    ['Millisekunden', 'Dateien in Gruppen', 'Datenbankdatei'],
    ...metrics.map(([key, title]) => [title, ...['partitions', 'sqlite'].map(name => {
      const values = samples.map(sample => sample[name][key]);
      return [0.5, 0.95].map(f => percentile(values, f).toFixed(2)).join(' / ');
    })]),
  ].entries()) {
    const row = table.insertRow();
    for (const [column, text] of cells.entries()) {
      const cell = document.createElement(index === 0 || column === 0 ? 'th' : 'td');
      cell.textContent = text;
      row.append(cell);
    }
  }
  const caption = table.createCaption();
  caption.textContent = 'Mittlere Messung / Grenze für ungefähr 95 % der Werte';
  $('summary').replaceChildren(table);
}

async function runBenchmark(store, medium) {
  $('measure-progress').hidden = false;
  $('measure-bar').value = 0;
  $('progress-label').textContent = 'Messung wird vorbereitet …';
  $('summary').replaceChildren();
  try {
    await new Promise(resolve => setTimeout(resolve, 0));
    const start = performance.now();
    const SQL = await loadSql();
    const sqliteReadyMs = performance.now() - start;
    const rows = fixture(Number($('size').value));
    const samples = await benchmark(SQL, rows, store, 5, (finished, total) => {
      $('measure-bar').value = finished;
      $('progress-label').textContent = finished + ' von ' + total + ' Messrunden fertig';
      $('status').textContent = 'Benchmark · ' + finished + ' / ' + total;
    });
    summaryTable(samples);
    return { medium, rows: rows.length, sqliteReadyMs, samples };
  } catch (error) {
    $('progress-label').textContent = 'Messung konnte nicht abgeschlossen werden.';
    throw error;
  }
}

bind('benchmark-memory', 'Speicherbenchmark', () => runBenchmark(memoryStore(), 'Arbeitsspeicher'));
bind('benchmark-folder', 'Ordnerbenchmark', () => runBenchmark(requireRun(true).store, 'Ausgewählter Testordner'));

function download(name, value, type = 'application/json') {
  const bytes = type === 'application/json' ? JSON.stringify(value, null, 2) : value;
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

bind('package-export', 'Manuelles Paket erzeugt', async () => {
  const packet = await makePackage(newId(), 1);
  download('ewd-synthetisches-paket.json', packet);
  return { sha256: packet.sha256 };
});

bind('package-import', 'Manuelles Paket geprüft', async () => {
  const file = $('package-import').files[0];
  $('package-import').value = '';
  requirePass(file && file.size <= 4096, 'Synthetische JSON-Paketdatei bis 4096 Byte wählen');
  let packet;
  try {
    packet = JSON.parse(await file.text());
  } catch {
    throw new Error('Paket enthält ungültiges JSON');
  }
  return { ...await openPackage(packet), sha256: packet.sha256 };
}, 'change');

bind('save-report', 'Prüfprotokoll erzeugt', () => {
  download('EWD-Technisches-Protokoll-' + LAB_VERSION + '.json', technicalReport());
});

bind('save-user-report', 'Lesbarer Prüfbericht erzeugt', () => {
  download('EWD-Pruefbericht-' + LAB_VERSION + '.txt', '\ufeff' + readableReport(), 'text/plain;charset=utf-8');
});

$('next-step').addEventListener('click', () => {
  if (!$('test-place').value) {
    $('test-place').focus();
    return;
  }
  const next = suggestedStep(guideResults());
  if (next) focusStep(next.id);
  else $('save-user-report').focus();
});

$('test-place').addEventListener('change', renderGuide);
renderGuide();

'use strict';

const steps = [
  ['offline', 'Ohne Internet rechnen', ['worker'], 'Klicken Sie auf „Rechenfunktion prüfen“.'],
  ['folder', 'Testordner auswählen', ['new-run'], 'Klicken Sie auf „Testordner auswählen“ und wählen Sie den freigegebenen leeren Ordner.'],
  ['first', 'Erste Testversion speichern', ['initial'], 'Speichern Sie Version 1 in der ersten Seite.'],
  ['reader', 'In einem zweiten Fenster lesen', ['reader-observation'], 'Öffnen Sie denselben Test im zweiten Fenster und bestätigen Sie das Ergebnis in der ersten Seite.'],
  ['release', 'Abbruch und Wiederanlauf prüfen', ['interrupt', 'recover', 'release-observation'], 'Prüfen Sie den Abbruch und den Versionswechsel wie in Schritt 5 beschrieben.'],
  ['measure', 'Geschwindigkeit messen', ['benchmark-memory', 'benchmark-folder'], 'Führen Sie beide Messungen mit derselben Anzahl an Testzeilen aus.'],
  ['cleanup', 'Eigene Testdateien entfernen', ['cleanup'], 'Entfernen Sie die eigenen Testdateien auf der ersten Seite.'],
  ['cache', 'Nach dem Browser-Neustart weiterlesen', ['cache-write', 'resume-checks', 'cache-read', 'cache-clear'], 'Speichern Sie den Testwert oder setzen Sie die Prüfung nach dem Neustart fort.'],
  ['package', 'Heruntergeladene Testdatei wieder öffnen', ['package-export', 'package-import'], 'Laden Sie die Testdatei herunter und wählen Sie sie anschließend aus Ihrem Downloadordner aus.'],
];

const stepActions = {
  'worker': 'offline', 'new-run': 'folder', 'initial': 'first', 'reopen': 'reader',
  'reader-observation': 'reader', 'interrupt': 'release', 'recover': 'release',
  'inspect': 'release', 'release-observation': 'release',
  'benchmark-memory': 'measure', 'benchmark-folder': 'measure', 'cleanup': 'cleanup',
  'cache-write': 'cache', 'resume-checks': 'cache', 'cache-read': 'cache', 'cache-clear': 'cache',
  'package-export': 'package', 'package-import': 'package',
};

const browserNames = [['Edg/', 'Microsoft Edge'], ['Chrome/', 'Google Chrome / Chromium'], ['Firefox/', 'Firefox'], ['Safari/', 'Safari']];
const placeNames = { local: 'Auf diesem Rechner', network: 'Auf einem Netzlaufwerk', '': 'Nicht angegeben' };

function browserName() {
  const agent = navigator.userAgent;
  const brands = navigator.userAgentData?.brands ?? [];
  if (brands.some(item => item.brand === 'Google Chrome') && !agent.includes('Edg/')) return 'Google Chrome';
  return browserNames.find(([token]) => agent.includes(token))?.[1] ?? 'Anderer Browser';
}

function latestAction(action, entries = records) {
  return entries.findLast(entry => entry.action === action);
}

function guideResults() {
  const folderIndex = records.findLastIndex(entry => entry.action === 'new-run' && entry.outcome === 'Pass');
  const cacheIndex = records.findLastIndex(entry => entry.action === 'cache-write' && entry.outcome === 'Pass');
  return steps.map(([id, title, required, next]) => {
    const index = ['folder', 'first', 'reader', 'release', 'measure', 'cleanup'].includes(id) ? folderIndex :
      id === 'cache' ? cacheIndex : -1;
    const entries = records.slice(Math.max(index, 0));
    const checks = required.map(action => latestAction(action, entries));
    const failed = checks.some(entry => entry?.outcome === 'Fail') ||
      id === 'reader' && !checks[0] && latestAction('reopen', entries)?.outcome === 'Fail';
    let complete = checks.every(entry => entry?.outcome === 'Pass');
    if (complete && id === 'measure') complete = checks[0].details.rows === checks[1].details.rows;
    if (complete && id === 'cache') complete = checks[0].details.testId === checks[2].details.testId &&
      checks[2].at >= checks[1].at && checks[3].at >= checks[2].at;
    if (complete && id === 'package') complete = checks[0].details.sha256 === checks[1].details.sha256;
    const result = failed ? 'Fehlgeschlagen' : complete ? 'Bestanden' : 'Offen';
    const last = entries.findLast(entry => stepActions[entry.action] === id);
    return { id, title, next, result, last };
  });
}

function guideTotals(results) {
  const count = state => results.filter(item => item.result === state).length;
  return count('Bestanden') + ' bestanden · ' + count('Fehlgeschlagen') + ' fehlgeschlagen · ' + count('Offen') + ' offen';
}

function successText(entry) {
  const details = entry.details;
  switch (entry.action) {
    case 'worker': return 'Die Rechenfunktion liefert das erwartete Ergebnis ' + details.result + '.';
    case 'new-run': return 'Der eigene Testordner wurde angelegt. Die Prüfnummer steht oben.';
    case 'initial':
    case 'recover':
    case 'inspect':
    case 'reopen':
    case 'interrupt': return 'Aktuell gültig: Version ' + (details.current ?? 'noch nicht vorhanden') + '.';
    case 'reader-observation': return 'Sie haben Version 1 im zweiten Fenster bestätigt.';
    case 'release-observation': return 'Sie haben die erwartete Folge im zweiten Fenster bestätigt.';
    case 'benchmark-memory':
    case 'benchmark-folder': return 'Fünf Messrunden mit ' + details.rows.toLocaleString('de-DE') + ' Zeilen sind fertig.';
    case 'cleanup': return details.deleted + ' eigene Testdateien wurden entfernt.';
    case 'cache-write': return 'Der Testwert und der Prüfstand sind gespeichert. Schließen Sie nun alle Fenster dieses Browsers.';
    case 'resume-checks': return 'Der frühere Prüfstand ist wieder da. Lesen Sie jetzt den gespeicherten Testwert.';
    case 'cache-read': return 'Der Browser hat den Testwert gefunden. Entfernen Sie ihn jetzt.';
    case 'cache-clear': return 'Der Testwert wurde entfernt.';
    case 'package-export': return 'Die Testdatei wurde zum Herunterladen bereitgestellt.';
    case 'package-import': return 'Die Testdatei ist vollständig und kann gelesen werden.';
    default: return 'Der Bericht wurde zum Herunterladen bereitgestellt.';
  }
}

function failureText(entry) {
  if (entry.details === 'AbortError') return 'Die Auswahl wurde abgebrochen. Wählen Sie den Testordner erneut, wenn Sie weiterprüfen möchten.';
  if (entry.action === 'new-run' || entry.action === 'reopen') {
    return 'Der Testordner konnte nicht geöffnet werden. Prüfen Sie Freigabe, Verbindung und bei der Wiederöffnung die Prüfnummer. Bei gesperrtem Zugriff können Sie Schritt 9 ausführen.';
  }
  switch (entry.action) {
    case 'worker': return 'Die Rechenfunktion konnte nicht starten. Öffnen Sie die Datei erneut im vorgesehenen Browser. Bleibt der Fehler, speichern Sie die Berichte.';
    case 'initial':
    case 'interrupt':
    case 'recover':
    case 'inspect': return 'Die erwartete Testversion wurde nicht erkannt. Prüfen Sie die Reihenfolge und ob beide Seiten denselben Testordner verwenden.';
    case 'reader-observation':
    case 'release-observation': return 'Das erwartete Ergebnis im zweiten Fenster fehlt. Verwenden Sie dort den ursprünglichen Testordner und dieselbe Prüfnummer.';
    case 'benchmark-memory':
    case 'benchmark-folder': return 'Die Messung konnte nicht abgeschlossen werden. Versuchen Sie zuerst 1.200 Zeilen und prüfen Sie bei der Ordner-Messung, ob der Testordner noch erreichbar ist.';
    case 'cleanup': return 'Die Bereinigung ist unvollständig. Lassen Sie unbekannte oder veränderte Dateien im Ordner und geben Sie den Prüfbericht weiter.';
    case 'resume-checks': return 'Der Prüfstand konnte nicht übernommen werden. Öffnen Sie dieselbe Datei im gleichen Browserprofil. Bei einer laufenden Prüfung öffnen Sie für die Wiederaufnahme ein frisches Fenster.';
    case 'cache-write':
    case 'cache-read':
    case 'cache-clear': return 'Der Browser konnte den gemerkten Testwert nicht wie erwartet verwenden. Prüfen Sie den Dateistandort und das Browserprofil.';
    case 'package-import': return 'Die gewählte Datei ließ sich nicht bestätigen. Laden Sie die Testdatei in Schritt 9 erneut herunter und wählen Sie diese Datei aus.';
    default: return 'Die Aktion ist fehlgeschlagen. Prüfen Sie unten das technische Protokoll.';
  }
}

function entryText(entry) {
  return entry.outcome === 'Pass' ? successText(entry) : failureText(entry);
}

function suggestedStep(results) {
  return results.find(item => item.result !== 'Bestanden');
}

function nextInstruction(next) {
  const passed = action => latestAction(action)?.outcome === 'Pass';
  switch (next.id) {
    case 'release':
      if (!passed('interrupt')) return 'Klicken Sie auf „Speichern absichtlich abbrechen“. Prüfen Sie danach Version 1 im zweiten Fenster.';
      if (!passed('recover')) return 'Wenn im zweiten Fenster weiter Version 1 sichtbar ist, klicken Sie auf „Version 2 speichern“.';
      return 'Prüfen Sie im zweiten Fenster, ob Version 2 sichtbar ist. Bestätigen Sie den Befund in der ersten Seite.';
    case 'measure':
      if (!passed('benchmark-memory')) return 'Wählen Sie die Anzahl der Testzeilen und klicken Sie auf „Im Arbeitsspeicher messen“.';
      return 'Klicken Sie bei derselben Anzahl Testzeilen auf „Im Testordner messen“.';
    case 'cache': {
      const write = latestAction('cache-write');
      if (write?.outcome !== 'Pass') return 'Klicken Sie auf „Testwert und Prüfstand merken“.';
      const resume = latestAction('resume-checks');
      if (resume?.outcome !== 'Pass' || resume.at < write.at) {
        return 'Schließen Sie alle Fenster dieses Browsers. Öffnen Sie dieselbe Datei erneut und wählen Sie „Nach Browser-Neustart fortsetzen“.';
      }
      const read = latestAction('cache-read');
      return read?.outcome === 'Pass' && read.at >= resume.at ?
        'Klicken Sie auf „Testwert entfernen“.' : 'Klicken Sie auf „Testwert nach Neustart lesen“.';
    }
    case 'package':
      return passed('package-export') ?
        'Wählen Sie die heruntergeladene Testdatei aus Ihrem Downloadordner aus.' :
        'Klicken Sie auf „Testdatei herunterladen“.';
    default: return next.next;
  }
}

function renderGuide() {
  const results = guideResults();
  for (const item of results) {
    const panel = $('step-' + item.id);
    const badge = panel.querySelector('.step-state');
    badge.textContent = item.result;
    badge.dataset.state = item.result;
    panel.querySelector('.step-result').textContent = item.last ? entryText(item.last) : '';
  }
  $('guide-counts').textContent = guideTotals(results);
  const next = suggestedStep(results);
  const hasPlace = Boolean($('test-place').value);
  if (!hasPlace) {
    $('guide-next').textContent = 'Wählen Sie zuerst den Testort.';
  } else if (next) {
    $('guide-next').textContent = 'Als Nächstes: ' + nextInstruction(next);
  } else {
    $('guide-next').textContent = 'Alle neun Schritte sind in diesem Durchlauf abgeschlossen. Speichern Sie beide Berichte.';
  }
  $('next-step').textContent = next || !hasPlace ? 'Zum nächsten Schritt' : 'Zu den Berichten';
}

function focusStep(id) {
  const panel = $('step-' + id);
  panel.open = true;
  panel.querySelector('summary').focus();
}

function readableReport() {
  const results = guideResults();
  const lines = [
    'EWD-Systemprüfung · Testpaket ' + LAB_VERSION,
    'Browser: ' + browserName(),
    'Testort: ' + placeNames[$('test-place').value],
    'Bericht erstellt: ' + new Date().toLocaleString('de-DE'),
    guideTotals(results),
    '',
    'Bestanden = erwartetes Ergebnis. Fehlgeschlagen = unerwartetes Ergebnis oder blockierte Aktion.',
    'Offen = noch nicht vollständig geprüft.',
    '',
  ];
  for (const [index, item] of results.entries()) {
    lines.push((index + 1) + '. ' + item.title + ' – ' + item.result);
    if (item.last) lines.push('   ' + entryText(item.last));
  }
  const batches = new Map();
  for (const entry of records) {
    if (['benchmark-memory', 'benchmark-folder'].includes(entry.action) && entry.outcome === 'Pass') {
      const sample = entry.details;
      batches.set(sample.medium + '/' + sample.rows, sample);
    }
  }
  lines.push('', 'Messwerte (jeweils letzter fertiger Durchlauf pro Ort und Datenmenge)');
  if (!batches.size) lines.push('Es liegen noch keine fertigen Messungen vor.');
  for (const { medium, rows, samples } of batches.values()) {
    lines.push(medium + ' · ' + rows.toLocaleString('de-DE') + ' Testzeilen · ' + samples.length + ' Messrunden');
    for (const [name, title] of [['partitions', 'Dateien in Gruppen'], ['sqlite', 'Datenbankdatei']]) {
      const values = samples.map(sample => sample[name].openMs + sample[name].queryMs);
      const format = fraction => percentile(values, fraction).toLocaleString('de-DE', { maximumFractionDigits: 2 });
      lines.push('  ' + title + ': Öffnen und erstes Lesen, mittlere Messung ' + format(0.5) +
        ' ms; 95 % der Werte bis etwa ' + format(0.95) + ' ms.');
    }
  }
  lines.push('', 'Dieser Bericht beschreibt einen Durchlauf. Bestätigungen zum zweiten Fenster stammen von Ihnen.',
    'Die Einzelmessungen und technischen Angaben stehen im getrennten technischen Protokoll.');
  return lines.join('\r\n') + '\r\n';
}

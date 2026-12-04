import { deliveryText } from './delivery-view';
import { exportContracts, strategyLabels } from '../export-contract';
import { bytes, date, duration, number, time } from '../locale';
import { byId, element, options } from '../ui';
import { totals, type BatchEnd, type FileResult, type Item } from './batch';

type DisplayRow = { name: string; result: FileResult; index: number };

export function displayRows(items: Item[] | null, results: FileResult[]): DisplayRow[] {
  return results.map((result, index) => ({
    name: items?.[index]?.file.name ?? (result.kind ? result.kind + ' · ' + date(result.execution) : 'Nicht unterstützte CSV') +
      ' · Datei ' + number(index + 1), result, index,
  }));
}
const tone = (state: FileResult['state']) => {
  if (state.includes('übernommen') || state === 'Übernommen') return 'success';
  if (state === 'Fehler' || state === 'Speicherung prüfen') return 'danger';
  if (state === 'Konflikt' || state === 'Abgebrochen') return 'warning';
  if (state === 'Läuft') return 'working';
  return 'neutral';
};

export function fileTable(rows: DisplayRow[], sorting: string, query: string, filter: string, page: number) {
  const view = rows.filter(({ name, result }) => (!filter || result.state === filter) &&
    (!query || [name, result.kind, date(result.execution)].some(value => value?.toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE')))));
  if (sorting === 'duration') view.sort((a, b) => (b.result.ms ?? -1) - (a.result.ms ?? -1) || a.index - b.index);
  if (sorting === 'size') view.sort((a, b) => b.result.size - a.result.size || a.index - b.index);
  const size = 100;
  const start = view.length ? Math.min(Math.max(0, page), Math.ceil(view.length / size) - 1) * size : 0;
  byId<HTMLButtonElement>('file-prev').disabled = start === 0;
  byId<HTMLButtonElement>('file-next').disabled = start + size >= view.length;
  byId('file-page').textContent = view.length ? number(start + 1) + '–' + number(Math.min(start + size, view.length)) +
    ' von ' + number(view.length) : 'Keine Treffer';
  const target = byId('queue');
  if (!view.length) {
    target.replaceChildren(element('p', rows.length ? 'Für diese Filter wurden keine Dateien gefunden.' : 'Noch keine Dateien ausgewählt.', 'empty-state'));
    return;
  }
  const node = element('table', '', 'queue-table');
  const head = node.createTHead().insertRow();
  for (const label of ['Datei', 'Typ', 'Quell-/BASE-Stichtag', 'Dateigröße', 'Gelesen', 'Übernommen', 'Zeilendubletten',
    'Importzeitpunkt', 'Dauer', 'Ergebnis', 'Liefervertrag und Abdeckung']) {
    const th = element('th', label);
    th.scope = 'col';
    head.append(th);
  }
  const body = node.createTBody();
  for (const { name, result } of view.slice(start, start + size)) {
    const tr = body.insertRow();
    const label = tr.insertCell();
    label.append(element('strong', name, 'filename'));
    for (const value of [result.kind ?? '—', result.execution ? date(result.execution) : '—', bytes(result.size),
      result.readRows === null ? '—' : number(result.readRows), result.acceptedRows === null ? '—' : number(result.acceptedRows),
      result.duplicates === null ? '—' : number(result.duplicates), result.importedAt ? time(result.importedAt) : '—',
      result.ms === null ? '—' : duration(result.ms)]) tr.insertCell().textContent = value;
    const outcome = tr.insertCell();
    outcome.append(element('span', result.state, 'pill ' + tone(result.state)));
    if (result.detail) {
      const details = element('details', '', 'file-detail');
      const completion = result.completedAt ? ' · ' + time(result.completedAt) : '';
      const validated = result.validRows === null ? '' : ' Gültige eindeutige Zeilen ' + number(result.validRows) + '.';
      details.append(element('summary', 'Details'), element('p', result.detail + validated + (result.encoding ? ' · Kodierung ' + result.encoding : '') + completion));
      outcome.append(details);
    }
    const contract = tr.insertCell();
    contract.textContent = result.source ? deliveryText(result.source) : result.kind ?
      (result.filenameRole === 'BASE' ? 'BASE-Ausgangsstand · ' : 'Laufende/alte Lieferung · ') + strategyLabels[exportContracts[result.kind].mode] + ' · Schlüssel: ' + exportContracts[result.kind].keyColumns.join(', ') : 'Kein gültiger Exportvertrag';
  }
  target.replaceChildren(node);
}

export function importSummary(results: FileResult[], end: BatchEnd | null, elapsed: number | null, running: boolean, started: boolean) {
  const sum = totals(results);
  const count = (value: number | null) => value === null ? '—' : number(value);
  const tiles: [string, string, string][] = [
    ['Erkannt', count(sum.detected), count(sum.total) + ' CSV insgesamt'],
    ['Bearbeitet', count(sum.processed), count(sum.open) + ' offen'],
    ['Übernommen', count(sum.successful), count(sum.acceptedRows) + ' Zeilen gespeichert'],
    ['Übersprungen', count(sum.duplicate + sum.unsupported), count(sum.duplicate) + ' Dubletten'],
    ['Klärung nötig', count(sum.errors + sum.conflicts + sum.uncertain), count(sum.errors) + ' Fehler · ' + count(sum.conflicts) + ' Konflikte'],
  ];
  byId('batch-tiles').replaceChildren(...tiles.map(([label, amount, hint]) => {
    const item = element('div', '', 'metric');
    item.append(element('span', label, 'metric-label'), element('strong', amount), element('small', hint));
    return item;
  }));
  const partial = sum.successful > 0 && (sum.errors || sum.conflicts || sum.uncertain || sum.open || sum.aborted || sum.unsupported);
  const state = running ? 'Sammelimport läuft' : end?.state === 'Angehalten' ? 'Sicher angehalten · Datenordner erneut öffnen' :
    end?.state === 'Abgebrochen' ? (partial ? 'Teilweise übernommen · Abgebrochen' : 'Abgebrochen') :
    end ? partial ? 'Teilweise erfolgreich' : sum.errors || sum.conflicts ? 'Prüfung abgeschlossen · Klärung nötig' : 'Sammelimport abgeschlossen' :
    started ? 'Unterbrochener Lauf · Quelle erneut auswählen' : results.length ? 'Vorschau · Noch kein Import gestartet' : 'Bereit für eine Importquelle';
  byId('batch-state').textContent = state;
  byId('batch-volume').textContent = 'Dateigröße ' + bytes(sum.selectedBytes) + ' · Gelesene Zeilen ' + count(sum.readRows) +
    ' · Gelesen ' + bytes(sum.readBytes) + ' · Geschrieben ' + bytes(sum.writtenBytes);
  byId('batch-elapsed').textContent = duration(elapsed ?? end?.ms ?? null);
}
export function batchChoices(list: [string, string][], chosen?: string) {
  options(byId<HTMLSelectElement>('batch-history'), [['', 'Aktuelle Auswahl'], ...list], chosen);
}

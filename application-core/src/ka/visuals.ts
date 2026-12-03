import { date, exactCount, month, number } from '../locale';
import { element, table } from '../ui';
import type { PublicRow } from './publication';

export const series = [
  { id: 'KA_001', label: 'Rechnungsoutput', color: '#396f2a', dash: [] },
  { id: 'KA_003', label: 'Überfällige Aufträge', color: '#2b6fad', dash: [8, 4] },
  { id: 'KA_005', label: 'Forecast-Gruppen', color: '#876205', dash: [3, 5] },
  { id: 'KA_006', label: 'Nicht gebuchte Rechnungen', color: '#a43e2d', dash: [11, 4, 3, 4] },
] as const;

export function tiles(latest: PublicRow) {
  const block = element('div', '', 'metrics-strip viewer-metrics');
  for (const type of series) {
    const card = element('div', '', 'metric');
    card.append(element('span', type.label, 'metric-label'), element('strong', number(latest.totals[type.id])),
      element('small', type.id + ' · ' + date(latest.date)));
    block.append(card);
  }
  return block;
}

function trend(rows: PublicRow[], inspect: (iso: string) => void) {
  const canvas = element('canvas');
  canvas.width = 920;
  canvas.height = 270;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Vier Zeitreihen zu den Liefermengen. Fehlende Beobachtungen sind Lücken. Einzelwerte stehen unter Werte nachsehen.');
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  const left = 66, right = 878, top = 20, bottom = 219;
  const extent = Math.max(1, ...rows.flatMap(row => series.map(type => row.totals[type.id] ?? 0)));
  const step = Math.max(1, Math.ceil(extent / 4));
  const size = step * 4;
  const dates = rows.map(row => Date.parse(row.date));
  const span = dates.at(-1)! - dates[0];
  const x = (index: number) => span ? left + (dates[index] - dates[0]) / span * (right - left) : (right + left) / 2;
  const y = (value: number) => bottom - value / size * (bottom - top);
  context.font = '15px system-ui';
  context.fillStyle = '#4a6054';
  context.strokeStyle = '#dce5da';
  for (let tick = 0; tick <= 4; tick++) {
    const amount = tick * step;
    const ypos = y(amount);
    context.fillText(number(amount), 4, ypos + 5);
    context.beginPath();
    context.moveTo(left, ypos);
    context.lineTo(right, ypos);
    context.stroke();
  }
  for (const type of series) {
    context.strokeStyle = type.color;
    context.fillStyle = type.color;
    context.lineWidth = 3;
    context.setLineDash([...type.dash]);
    context.beginPath();
    let drawing = false;
    rows.forEach((row, i) => {
      const value = row.totals[type.id];
      if (value === null) { drawing = false; return; }
      if (dates[i] - dates[i - 1] > 7 * 86400000) drawing = false;
      if (drawing) context.lineTo(x(i), y(value));
      else context.moveTo(x(i), y(value));
      drawing = true;
    });
    context.stroke();
    context.setLineDash([]);
    rows.forEach((row, i) => {
      const value = row.totals[type.id];
      if (value === null) return;
      context.beginPath();
      context.arc(x(i), y(value), 3.8, 0, Math.PI * 2);
      context.fill();
    });
  }
  const stride = Math.max(1, Math.ceil((rows.length - 1) / 5));
  context.fillStyle = '#4a6054';
  rows.forEach((row, i) => {
    if (i !== rows.length - 1 && (i % stride || rows.length - 1 - i < stride)) return;
    context.textAlign = i === 0 ? 'left' : i === rows.length - 1 ? 'right' : 'center';
    context.fillText(date(row.date), x(i), 249);
  });
  canvas.addEventListener('pointermove', event => {
    const rect = canvas.getBoundingClientRect();
    const relative = (event.clientX - rect.left) / rect.width * canvas.width;
    const target = rows.reduce((nearest, row, i) => Math.abs(x(i) - relative) < Math.abs(x(nearest) - relative) ? i : nearest, 0);
    inspect(rows[target].date);
  });
  return canvas;
}

function disclosure(headers: string[], rows: (string | number)[][]) {
  const detail = element('details', '', 'data-disclosure');
  const body = element('div', '', 'table-scroll');
  body.setAttribute('tabindex', '0');
  body.setAttribute('role', 'region');
  body.setAttribute('aria-label', 'Werte der Visualisierung');
  table(body, headers, rows, 'Keine Testwerte vorhanden.');
  detail.append(element('summary', 'Werte nachsehen'), body);
  return detail;
}

export function overview(card: HTMLElement, rows: PublicRow[]) {
  const legend = element('div', '', 'chart-key');
  for (const type of series) {
    const name = element('span', type.id + ' · ' + type.label);
    name.style.setProperty('--line', type.color);
    legend.append(name);
  }
  const select = element('select');
  select.setAttribute('aria-label', 'Ausführungsdatum für Einzelwerte');
  select.append(...rows.map(row => {
    const option = element('option', date(row.date));
    option.value = row.date;
    return option;
  }));
  select.value = rows.at(-1)!.date;
  const readout = element('output', '', 'small');
  readout.setAttribute('aria-live', 'polite');
  const update = () => {
    const point = rows.find(row => row.date === select.value)!;
    readout.textContent = series.map(type => type.id + ' ' + number(point.totals[type.id])).join(' · ');
  };
  select.addEventListener('change', update);
  update();
  const controls = element('div', '', 'actions chart-controls');
  controls.append(select, readout);
  card.append(element('p', 'Testzeilen je Export und Ausführungsdatum. Lücken stehen für fehlende Daten.', 'small'),
    trend(rows, iso => { if (select.value !== iso) { select.value = iso; update(); } }), legend, controls,
    disclosure(['Ausgeführt am', ...series.map(type => type.id), 'Rechnungen im Stand'], rows.map(row =>
      [date(row.date), ...series.map(type => number(row.totals[type.id])), number(row.deltaStock)])));
}
export function quality(card: HTMLElement, rows: PublicRow[]) {
  const latest = rows.at(-1)!;
  const list = element('div', '', 'widget-quality');
  for (const [label, value] of [
    ['Aufträge mit Rechnungsoutput', latest.matched001],
    ['Aufträge mit nicht gebuchter Rechnung', latest.matched006],
    ['Aufträge mit Mehrfachtreffer', latest.multi],
    ['Abweichende Vertragszuordnung', latest.contractConflicts],
    ['Altersabweichungen', latest.ageChecks],
  ] as const) {
    const line = element('div', '', 'quality-line');
    line.append(element('span', label), element('strong', number(value)));
    list.append(line);
  }
  card.append(element('p', 'Letzter Stand ' + date(latest.date) + '. Zuordnungen zeigen Übereinstimmungen.', 'small'), list,
    disclosure(['Ausgeführt am', '003 → 001', '003 → 006', 'Mehrfache Rechnungen', 'Vertrag abweichend', 'Altersabweichungen'],
      rows.map(row => [date(row.date), number(row.matched001), number(row.matched006), number(row.multi),
        number(row.contractConflicts), number(row.ageChecks)])));
}
export function preview(card: HTMLElement, rows: PublicRow[], period: string) {
  const latest = rows.at(-1)!;
  const formatGroup = (forecast: PublicRow['forecast'], count: 'infinite' | 'open') => forecast ?
    number(forecast[count === 'infinite' ? 'infiniteRows' : 'openRows']) + ' / ' + exactCount(forecast[count]) : 'Keine Daten';
  card.append(element('p', month(period, true) + ' · Stand ' + date(latest.date) + ' · technische Vorschau', 'small'));
  const tiles = element('div', '', 'metrics-strip');
  for (const [label, value] of [
    ['Verträge gewichtet', exactCount(latest.forecast?.weight)],
    ['Vorschau', exactCount(latest.forecast?.regular)],
    ['Unendlich (Zeilen / Gewicht)', formatGroup(latest.forecast, 'infinite')],
    ['Offen (Zeilen / Gewicht)', formatGroup(latest.forecast, 'open')],
  ]) {
    const tile = element('div', '', 'metric');
    tile.append(element('span', label, 'metric-label'), element('strong', value));
    tiles.append(tile);
  }
  card.append(tiles, disclosure(['Ausgeführt am', 'Verträge gewichtet', 'Vorschau', 'Unendlich (Zeilen / Gewicht)', 'Offen (Zeilen / Gewicht)'],
    rows.map(row => [date(row.date), exactCount(row.forecast?.weight), exactCount(row.forecast?.regular),
      formatGroup(row.forecast, 'infinite'), formatGroup(row.forecast, 'open')])));
}

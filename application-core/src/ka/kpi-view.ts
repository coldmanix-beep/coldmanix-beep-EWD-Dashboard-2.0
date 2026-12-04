import { date, isoWeek, number } from '../locale';
import { download, element, table } from '../ui';
import { week, weekGaps } from './analysis';
import { kpis, pointsFor, type Point, type Report } from './kpi';
import type { Kpi } from './kpi-catalog';
import { availability, registry, title, type Placement } from './widget-config';

const palette = ['#42732b', '#2670aa', '#b25a0e', '#925244', '#554d8e', '#665a53'];
function displayValue(field: string, value: number | null | undefined) {
  if (field === 'retrospective' && value != null) return value ? 'Ja' : 'Nein';
  if (field === 'planVersion' && value != null) {
    const s = String(value).padStart(8, '0');
    return date(s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6));
  }
  return number(value);
}
function displayDate(point: Point, definition: Kpi) {
  if (definition.bucket === 'week') return isoWeek(point.date) + ' · ' + date(point.date);
  if (definition.bucket === 'year') return point.date.slice(0, 4);
  return date(point.date);
}
function tabular(points: Point[], definition: Kpi) {
  const weekly = definition.source === 'backlog' || definition.source === 'booking';
  return {
    headers: ['Datum', ...(weekly ? ['Abstand in Tagen'] : []), ...definition.fields.map(([, label]) => label)],
    rows: [...points].reverse().map(point => [displayDate(point, definition), ...(weekly ? [number(point.values.interval)] : []),
      ...definition.fields.map(([field]) => displayValue(field, point.values[field]))]),
  };
}
function valueTable(points: Point[], definition: Kpi) {
  const section = element('div', '', 'table-scroll');
  section.tabIndex = 0;
  section.setAttribute('role', 'region');
  section.setAttribute('aria-label', 'Tabellenwerte');
  const { headers, rows } = tabular(points, definition);
  table(section, headers, rows, 'Für diese Auswahl fehlen Daten.');
  return section;
}

function lines(points: Point[], definition: Kpi) {
  const canvas = element('canvas');
  canvas.width = 720;
  canvas.height = 205;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Zeitentwicklung. Einzelwerte und Datenlücken stehen in der Tabelle.');
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  const left = 60, right = 688, top = 14, bottom = 168;
  let min = 0, max = 1;
  for (const point of points) for (const [field] of definition.fields) {
    const value = point.values[field];
    if (value != null) { min = Math.min(min, value); max = Math.max(max, value); }
  }
  const stamps = points.map(point => Date.parse(point.date));
  const span = stamps.at(-1)! - stamps[0];
  const x = (index: number) => span ? left + (stamps[index] - stamps[0]) / span * (right - left) : (right + left) / 2;
  const y = (value: number) => bottom - (value - min) / (max - min) * (bottom - top);
  context.font = '14px system-ui';
  context.fillStyle = '#475c50';
  context.strokeStyle = '#dce5da';
  for (let index = 0; index < 5; index++) {
    const value = min + index * (max - min) / 4;
    context.fillText(number(value), 2, y(value) + 4, left - 8);
    context.beginPath();
    context.moveTo(left, y(value));
    context.lineTo(right, y(value));
    context.stroke();
  }
  definition.fields.forEach(([field], series) => {
    context.strokeStyle = context.fillStyle = palette[series % palette.length];
    context.lineWidth = 3;
    context.setLineDash(series === 0 ? [] : [2 + 2 * series, 3]);
    context.beginPath();
    let drawing = false;
    points.forEach((point, index) => {
      const value = point.values[field];
      if (value == null) { drawing = false; return; }
      const weekly = definition.source === 'backlog' || definition.source === 'booking';
      const absent = index && (weekly ? Date.parse(week(point.date)) - Date.parse(week(points[index - 1].date)) > 7 * 86400000 :
        stamps[index] - stamps[index - 1] > 32 * 86400000);
      if (absent) drawing = false;
      if (drawing) context.lineTo(x(index), y(value));
      else context.moveTo(x(index), y(value));
      drawing = true;
    });
    context.stroke();
    if (points.length <= 45) points.forEach((point, index) => {
      const value = point.values[field];
      if (value == null) return;
      context.beginPath();
      context.arc(x(index), y(value), 3, 0, Math.PI * 2);
      context.fill();
    });
  });
  context.fillStyle = '#475c50';
  context.textAlign = 'left';
  context.fillText(date(points[0].date), left, 194);
  if (points.length > 1) {
    context.textAlign = 'right';
    context.fillText(date(points.at(-1)!.date), right, 194);
  }
  return canvas;
}

function bars(points: Point[], definition: Kpi, mode: string) {
  const entries = points.length === 1 ? definition.fields.map(([field, label]) => ({
    label, values: [[label, points[0].values[field]]] as [string, number | null | undefined][],
  })) : points.slice(-15).map(point => ({
    label: displayDate(point, definition),
    values: definition.fields.map(([field, label]): [string, number | null | undefined] => [label, point.values[field]]),
  }));
  const stacked = mode === 'stackedBar' || mode === 'divergingStackedBar';
  if (mode === 'pareto') entries.sort((a, b) => (b.values[0][1] ?? -Infinity) - (a.values[0][1] ?? -Infinity));
  const size = Math.max(1, ...entries.map(entry => stacked ? entry.values.reduce((sum, [, value]) => sum + Math.abs(value ?? 0), 0) :
    Math.max(...entry.values.map(([, value]) => Math.abs(value ?? 0)))));
  const barList = element('ul', '', 'kpi-bars');
  for (const { label, values } of entries) {
    const row = element('li');
    const chart = element('div', '', stacked ? 'kpi-bar-track stacked' : 'kpi-bar-track');
    row.append(element('span', label), chart);
    for (const [index, [series, value]] of values.entries()) {
      if (value == null) continue;
      const mark = element('span', '', 'kpi-bar');
      mark.style.setProperty('--extent', Math.abs(value) / size * 100 + '%');
      mark.style.setProperty('--series', value < 0 ? '#a93728' : palette[index % palette.length]);
      mark.title = series + ' · ' + number(value);
      mark.setAttribute('aria-label', mark.title);
      mark.setAttribute('role', 'img');
      chart.append(mark);
    }
    barList.append(row);
  }
  return barList;
}
function matrix(points: Point[], definition: Kpi) {
  const rows = new Map<string, Map<string, number | null>>();
  const columns = new Set<string>();
  for (const [field, label] of definition.fields) {
    const [row, column = 'Wert'] = label.split(' → ');
    columns.add(column);
    const values = rows.get(row) ?? new Map();
    values.set(column, points.at(-1)?.values[field] ?? null);
    rows.set(row, values);
  }
  const container = element('div', '', 'table-scroll');
  table(container, ['Von / nach', ...columns], [...rows].map(([label, values]) =>
    [label, ...[...columns].map(column => number(values.get(column)))]), 'Keine Übergänge vorhanden.');
  return container;
}
const barsModes = new Set(['bar', 'groupedBar', 'stackedBar', 'divergingBar', 'divergingStackedBar', 'histogram', 'pareto', 'waterfall']);

export function renderWidget(id: string, report: Report, start = '', end = '') {
  const card = element('section', '', 'card kpi-card');
  card.dataset.kpi = id;
  card.append(element('h2', title(id)));
  const definition = kpis[id];
  const renderer = registry[id]?.renderer ?? '';
  const missing = availability(id);
  if (!definition) {
    card.append(element('p', missing?.reason ?? 'Noch keine Daten vorhanden.', 'small'));
    return card;
  }
  const points = pointsFor(report, definition, start, end);
  const latest = points.findLast(point => definition.fields.some(([field]) => point.values[field] != null));
  if (!latest) {
    card.append(element('p', 'Keine Daten für die gewählte Auswahl.', 'small'), element('p', definition.note, 'small'));
    return card;
  }
  card.append(element('p', (registry[id]?.sources.join(' · ') ?? 'KA_003') + ' · ' + definition.unit + ' · ' + date(latest.date), 'small'));
  if (definition.reducer !== 'series' && definition.fields.length === 1) {
    const strong = element('strong', number(latest.values[definition.measure]), 'kpi-value');
    card.append(strong);
  } else if (renderer === 'transitionMatrix') {
    card.append(matrix(points, definition));
  } else if (barsModes.has(renderer)) {
    if (points.length > 15) card.append(element('p', 'Diagramm mit den letzten 15 Zeitabschnitten. Alle Werte stehen in der Tabelle.', 'small'));
    card.append(bars(points, definition, renderer));
  } else if (definition.reducer === 'series' && definition.fields.length <= 8) {
    const exclude = new Set(['ratio', 'planVersion', 'retrospective', 'expectedSample', 'expectedBefore', 'minutes']);
    const chart = { ...definition, fields: definition.fields.filter(([field]) => !exclude.has(field)) };
    card.append(lines(points, chart));
    const key = element('div', '', 'chart-key');
    chart.fields.forEach(([, label], series) => {
      const labelNode = element('span', label);
      labelNode.style.setProperty('--line', palette[series % palette.length]);
      key.append(labelNode);
    });
    card.append(key);
  } else if (definition.reducer === 'latest' && definition.fields.length <= 16) {
    const breakdown = element('dl', '', 'kpi-breakdown');
    for (const [field, label] of definition.fields) {
      breakdown.append(element('dt', label), element('dd', displayValue(field, latest.values[field])));
    }
    card.append(breakdown);
  }
  const detail = element('details', '', 'data-disclosure');
  detail.append(element('summary', 'Werte und Berechnung'), element('p', definition.note, 'small'));
  if (missing) detail.append(element('p', missing.reason, 'small'));
  const weekly = definition.source === 'backlog' || definition.source === 'booking';
  if (definition.fields.some(([field]) => field === 'retrospective') && points.some(point => point.values.retrospective === 1)) {
    detail.append(element('p', 'Einzelne Planwerte stammen aus einer nach Monatsbeginn erfassten Version. Die Tabelle kennzeichnet sie als Rückrechnung.', 'small'));
  }
  const gaps = weekly && definition.reducer === 'series' ? weekGaps(points.map(point => point.date)) : [];
  if (gaps.length) detail.append(element('p', 'Fehlende Wochen: ' + gaps.map(isoWeek).join(', '), 'small'));
  const exportButton = element('button', 'Angezeigte Werte speichern');
  exportButton.type = 'button';
  exportButton.addEventListener('click', () => {
    const { headers, rows } = tabular(points, definition);
    const csv = [headers, ...rows].map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(';')).join('\n');
    download(id + '.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8');
  });
  detail.append(valueTable(points, definition), exportButton);
  card.append(detail);
  return card;
}

export function renderGrid(layout: Placement[], report: Report, start = '', end = '') {
  const grid = element('div', '', 'kpi-grid');
  for (const item of [...layout].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const card = renderWidget(item.widgetId, report, start, end);
    card.style.gridColumn = (item.x + 1) + ' / span ' + item.w;
    card.style.gridRow = (item.y + 1) + ' / span ' + item.h;
    grid.append(card);
  }
  return grid;
}

export function renderCatalog(target: HTMLElement) {
  const rows = Object.entries(registry).map(([id, widget]) => {
    const definition = kpis[id], missing = availability(id);
    return [id, title(id), widget.sources.join(', '), definition?.unit ?? '—', definition ? String(definition.version) : '—',
      missing?.type ?? 'Berechnet', [definition?.note, missing?.reason].filter(Boolean).join(' ')];
  });
  table(target, ['ID', 'Kennzahl', 'Quelle', 'Einheit', 'Version', 'Stand', 'Berechnung oder Grund'], rows, 'Der Katalog ist leer.');
}

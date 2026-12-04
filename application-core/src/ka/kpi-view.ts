import { date, isoWeek, number } from '../locale';
import { element, table } from '../ui';
import { weekGaps } from './analysis';
import { kpis, pointsFor, type Point, type Report } from './kpi';
import type { Kpi } from './kpi-catalog';
import { availability, registry, title, type Placement } from './widget-config';

const palette = ['#42732b', '#2670aa', '#b25a0e', '#925244', '#554d8e', '#665a53'];
function valueTable(points: Point[], definition: Kpi) {
  const section = element('div', '', 'table-scroll');
  section.tabIndex = 0;
  section.setAttribute('role', 'region');
  section.setAttribute('aria-label', 'Tabellenwerte');
  const weekly = definition.source === 'backlog' || definition.source === 'booking';
  table(section, ['Datum', ...(weekly ? ['Abstand in Tagen'] : []), ...definition.fields.map(([, label]) => label)],
    [...points].reverse().map(point => [date(point.date), ...(weekly ? [number(point.values.interval)] : []),
      ...definition.fields.map(([field]) => number(point.values[field]))]), 'Für diese Auswahl fehlen Daten.');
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
      const limit = definition.source === 'backlog' || definition.source === 'booking' ? 13 : 32;
      if (index && stamps[index] - stamps[index - 1] > limit * 86400000) drawing = false;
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

export function renderWidget(id: string, report: Report, start = '', end = '') {
  const card = element('section', '', 'card kpi-card');
  card.dataset.kpi = id;
  card.append(element('h2', title(id)));
  const definition = kpis[id];
  const missing = availability(id);
  if (!definition) {
    card.append(element('p', missing?.reason ?? 'Noch keine Daten vorhanden.', 'small'));
    return card;
  }
  const points = pointsFor(report, definition, start, end);
  const latest = points.at(-1);
  if (!latest || !points.some(point => definition.fields.some(([field]) => point.values[field] != null))) {
    card.append(element('p', 'Keine Daten für die gewählte Auswahl.', 'small'), element('p', definition.note, 'small'));
    return card;
  }
  card.append(element('p', (registry[id]?.sources.join(' · ') ?? 'KA_003') + ' · ' + definition.unit + ' · ' + date(latest.date), 'small'));
  if (definition.reducer !== 'series' && definition.fields.length === 1) {
    const strong = element('strong', number(latest.values[definition.measure]), 'kpi-value');
    card.append(strong);
  } else if (definition.reducer === 'series' && definition.fields.length <= 8) {
    card.append(lines(points, definition));
    const key = element('div', '', 'chart-key');
    definition.fields.forEach(([, label], series) => {
      const labelNode = element('span', label);
      labelNode.style.setProperty('--line', palette[series % palette.length]);
      key.append(labelNode);
    });
    card.append(key);
  } else if (definition.reducer === 'latest' && definition.fields.length <= 16) {
    const breakdown = element('dl', '', 'kpi-breakdown');
    for (const [field, label] of definition.fields) {
      breakdown.append(element('dt', label), element('dd', number(latest.values[field])));
    }
    card.append(breakdown);
  }
  const detail = element('details', '', 'data-disclosure');
  detail.append(element('summary', 'Werte und Berechnung'), element('p', definition.note, 'small'));
  if (missing) detail.append(element('p', missing.reason, 'small'));
  const weekly = definition.source === 'backlog' || definition.source === 'booking';
  const gaps = weekly && definition.reducer === 'series' ? weekGaps(points.map(point => point.date)) : [];
  if (gaps.length) detail.append(element('p', 'Fehlende Wochen: ' + gaps.map(isoWeek).join(', '), 'small'));
  detail.append(valueTable(points, definition));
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

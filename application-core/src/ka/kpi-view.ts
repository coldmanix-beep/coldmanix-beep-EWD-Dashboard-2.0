import { categoricalChart, trendChart, waterfallChart } from './charts';
import { date, isoWeek, number } from '../locale';
import { download, element, table } from '../ui';
import { week, weekGaps } from './analysis';
import { facetAvailable, kpis, pointsFor, type Point, type Report, type Facet } from './kpi';
import type { Kpi } from './kpi-catalog';
import { availability, registry, title, type Placement } from './widget-config';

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

function tileTrend(points: Point[], field: string, weekly: boolean) {
  const values = points.slice(-13);
  const known = values.flatMap(point => point.values[field] == null ? [] : [point.values[field]!]);
  if (known.length < 2) return null;
  const canvas = element('canvas', '', 'bi-sparkline');
  canvas.width = 190;
  canvas.height = 30;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.strokeStyle = '#548826';
    ctx.lineWidth = 2.5;
    const floor = Math.min(...known), extent = Math.max(1, Math.max(...known) - floor);
    ctx.beginPath();
    let live = false;
    values.forEach((point, index) => {
      const value = point.values[field];
      if (value == null) { live = false; return; }
      if (weekly && index && Date.parse(week(point.date)) - Date.parse(week(values[index - 1].date)) > 7 * 86400000) live = false;
      const x = 4 + index * 182 / (values.length - 1), y = 27 - (value - floor) * 23 / extent;
      if (live) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      live = true;
    });
    ctx.stroke();
  }
  return canvas;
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
export type Granularity = Kpi['bucket'];
const bucketLabel: Record<NonNullable<Granularity>, string> = { week: 'Kalenderwoche', month: 'Monat', quarter: 'Quartal', year: 'Jahr' };

export function renderWidget(id: string, report: Report, start = '', end = '', bucket?: Granularity, facet?: Facet, exportAllowed = true) {
  const card = element('section', '', 'card kpi-card');
  card.dataset.kpi = id;
  const heading = element('h2', title(id));
  card.append(heading);
  const base = kpis[id];
  const renderer = registry[id]?.renderer ?? '';
  const missing = availability(id);
  if (!base) {
    card.append(element('p', missing?.reason ?? 'Noch keine Daten vorhanden.', 'small'));
    return card;
  }
  const definition = bucket && base.source === 'output' && base.reducer === 'series' ? { ...base, bucket } : base;
  if (definition !== base && bucket) {
    heading.textContent = base.fields.length === 1 ? 'Rechnungsoutput nach ' + bucketLabel[bucket] :
      title(id) + ' · je ' + bucketLabel[bucket];
  }
  if (facet && !facetAvailable(report, definition, facet)) {
    card.append(element('p', 'Diese Kennzahl hat für die gewählte Gruppe keine freigegebene Filtergrundlage.', 'small'));
    return card;
  }
  const points = pointsFor(report, definition, start, end, undefined, facet);
  const latest = points.findLast(point => definition.fields.some(([field]) => point.values[field] != null));
  if (!latest) {
    card.append(element('p', 'Keine Daten für die gewählte Auswahl.', 'small'), element('p', definition.note, 'small'));
    return card;
  }
  const source = registry[id]?.sources.join(' · ') ?? ({
    created: 'KA_001', joins: 'KA_003 · KA_006', orderLinks: 'KA_003 · KA_006', bookingLinks: 'KA_006 · KA_001',
    invoiceStats: 'KA_001', backlog: 'KA_003',
  } as Partial<Record<Kpi['source'], string>>)[definition.source] ?? '';
  card.append(element('p', source + ' · ' + definition.unit + ' · ' + date(latest.date), 'small bi-source'));
  if (definition.reducer !== 'series' && definition.fields.length === 1) {
    card.classList.add('bi-tile');
    card.append(element('strong', number(latest.values[definition.measure]), 'kpi-value'));
    const aggregateTrend = definition.reducer === 'sum'
      ? { ...definition, reducer: 'series' as const, window: undefined, bucket: definition.window ?? 'week' as const }
      : { ...definition, reducer: 'series' as const };
    const trend = pointsFor(report, aggregateTrend, start, end, undefined, facet);
    const prior = definition.reducer === 'latest' && trend.filter(point => point.values[definition.measure] != null).at(-2);
    if (prior) {
      const difference = latest.values[definition.measure]! - prior.values[definition.measure]!;
      card.append(element('p', (difference > 0 ? '+' : '') + number(difference) + ' zum Stand ' + date(prior.date), 'bi-delta'));
    }
    const weekly = aggregateTrend.bucket === 'week' || ['backlog', 'booking'].includes(definition.source);
    const spark = tileTrend(trend, definition.measure, weekly);
    if (spark) {
      const caption = aggregateTrend.bucket ? 'Verlauf je ' + bucketLabel[aggregateTrend.bucket] : 'Verlauf je Beobachtung';
      card.append(element('span', caption, 'small'), spark);
    }
  } else if (renderer === 'transitionMatrix') {
    card.append(matrix(points, definition));
  } else if (renderer === 'waterfall' && (definition.source === 'backlog' || definition.source === 'booking')) {
    const plot = waterfallChart(latest, definition, source);
    if (plot) card.append(plot);
  } else if (definition.reducer === 'series' && definition.fields.length <= 8) {
    const exclude = new Set(['ratio', 'planVersion', 'retrospective', 'expectedSample', 'expectedBefore', 'minutes']);
    const chart = { ...definition, fields: definition.fields.filter(([field]) => !exclude.has(field)) };
    card.append(...trendChart(points, chart, renderer, source));
  } else if (definition.reducer === 'latest' && (barsModes.has(renderer) || renderer === 'heatmap')) {
    if (definition.fields.length <= 24) card.append(categoricalChart(latest, definition, renderer, source));
  } else if (definition.reducer === 'latest' && definition.fields.length <= 16) {
    const breakdown = element('dl', '', 'kpi-breakdown bi-breakdown');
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
  detail.addEventListener('toggle', () => {
    if (detail.open && !detail.querySelector('table')) detail.insertBefore(valueTable(points, definition),
      exportAllowed ? exportButton : null);
  });
  if (exportAllowed) detail.append(exportButton);
  card.append(detail);
  return card;
}

export function renderGrid(layout: Placement[], report: Report, start = '', end = '', bucket?: Granularity, facet?: Facet, exportAllowed = true) {
  const grid = element('div', '', 'kpi-grid');
  for (const item of [...layout].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const card = renderWidget(item.widgetId, report, start, end, bucket, facet, exportAllowed);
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

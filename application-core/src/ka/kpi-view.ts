import { invoiceColor } from './categories';
import { help } from './help';
import { groupCube, queryCube, type Query } from './cube';
import { cubeWidgetGroups, cubeScalarWidgets } from './widget-config';
import { facetField, targets } from './mappings';
import { groupChart, categoricalChart, trendChart, waterfallChart } from './charts';
import { date, euroCents, isoWeek, month, number } from '../locale';
import { download, element, table } from '../ui';
import { week, weekGaps } from './analysis';
import { facetAvailable, kpis, pointsFor, type Point, type Report, type Facet } from './kpi';
import type { Kpi } from './kpi-catalog';
import { availability, registry, sections, title, type Placement } from './widget-config';

function displayValue(field: string, value: number | null | undefined) {
  if (field.endsWith('Cents')) return euroCents(value);
  if (field === 'retrospective' && value != null) return value ? 'Ja' : 'Nein';
  if (['planVersion', 'topWeek', 'topMonth'].includes(field) && value != null) {
    const s = String(value).padStart(8, '0');
    const day = s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6);
    return field === 'topWeek' ? isoWeek(day) : field === 'topMonth' ? month(day.slice(0, 7), true) : date(day);
  }
  return number(value);
}
function displayDate(point: Point, definition: Kpi) {
  if (definition.bucket === 'week' || definition.source === 'outputWeek') return isoWeek(point.date) + ' · ' + date(point.date);
  if (definition.bucket === 'year') return point.date.slice(0, 4);
  return date(point.date);
}
function groupRows(point: Point, group: NonNullable<Kpi['group']>) {
  const rows = Object.entries(targets[group.dimension]).map(([code, label]) => ({
    label, values: group.metrics.map(([field]) => point.values[facetField(group.dimension, code, field)] ?? null),
  })).filter(group => group.values.some(value => value !== null));
  if (group.unknown && point.values[group.unknown] != null) rows.push({
    label: 'Ohne bestätigte Zuordnung', values: [point.values[group.unknown]!, ...group.metrics.slice(1).map(() => null)],
  });
  return rows;
}
function tabular(points: Point[], definition: Kpi) {
  if (definition.termCalendar) {
    const groups = new Map<string, number[]>();
    for (const point of points) {
      const label = point.date.slice(0, 7) + ' · ' + isoWeek(point.date);
      const row = groups.get(label) ?? definition.fields.map(() => 0);
      definition.fields.forEach(([field], i) => { row[i] += point.values[field] ?? 0; });
      groups.set(label, row);
    }
    return {
      headers: ['Monat', 'ISO-Woche', ...definition.fields.map(([, label]) => label)],
      rows: [...groups].map(([key, counts]) => [month(key.slice(0, 7), true), key.slice(10), ...counts.map(number)]),
    };
  }
  if (definition.matrix) {
    const { columns, rows } = definition.matrix;
    return {
      headers: ['Gruppe', ...columns],
      rows: points.length ? rows.map(row => [row.label, ...row.fields.map(field => displayValue(field, points.at(-1)?.values[field]))]) : [],
    };
  }
  if (definition.group) {
    const { metrics } = definition.group;
    return {
      headers: [{ company: 'Gesellschaft', version: 'Vertragsversion', invoice: 'Rechnungsart', sector: 'Sparte' }[definition.group.dimension],
        ...metrics.map(([, label]) => label)],
      rows: points.length ? groupRows(points.at(-1)!, definition.group).map(row => [row.label,
        ...row.values.map((value, i) => displayValue(metrics[i][0], value))]) : [],
    };
  }
  const weekly = definition.source === 'backlog' || definition.source === 'booking';
  return {
    headers: ['Datum', ...(weekly ? ['Abstand in Tagen'] : []), ...definition.fields.map(([, label]) => label)],
    rows: [...points].reverse().map(point => [displayDate(point, definition), ...(weekly ? [number(point.values.interval)] : []),
      ...definition.fields.map(([field]) => displayValue(field, point.values[field]))]),
  };
}
function planTable(point: Point, report: Report) {
  const planned = new Map((report.series.forecast ?? []).map(term => [term.date, term.values]));
  const cutoff = Number(point.date.replaceAll('-', ''));
  const groups = new Map<string, number>();
  const rows = Object.entries(point.values).filter(([field]) => /^plan_20\d{4}$/.test(field)).sort()
    .map(([field, value]) => {
      const year = field.slice(5, 9);
      const period = year + '-' + field.slice(9);
      groups.set(year, (groups.get(year) ?? 0) + (value ?? 0));
      const plan = planned.get(period + '-01');
      const comparable = plan?.planVersion != null && plan.planVersion <= cutoff;
      return [month(period, true), number(value), number(comparable ? plan.plan : null),
        comparable ? displayValue('planVersion', plan.planVersion) : 'Kein passender Plan'];
    });
  if (point.values.planMissing) rows.push(['Planmonat fehlt', number(point.values.planMissing), 'Keine Daten', 'Keine Daten']);
  if (point.values.planInvalid) rows.push(['Planmonat ungültig', number(point.values.planInvalid), 'Keine Daten', 'Keine Daten']);
  if (point.values.planUnknown && point.values.planMissing == null && point.values.planInvalid == null) {
    rows.push(['Ohne lesbaren Planmonat', number(point.values.planUnknown), 'Keine Daten', 'Keine Daten']);
  }
  const container = element('div', '', 'table-scroll');
  const summary = element('p', [...groups].map(([year, count]) => year + ' · ' + number(count) + ' Aufträge').join(' | '), 'small');
  const grid = element('div');
  table(grid, ['Planmonat', 'Überfällige Aufträge', 'Geplantes Gewicht', 'Planversion vom'], rows, 'Keine lesbaren Planmonate.');
  container.append(summary, grid);
  return container;
}
function valueTable(points: Point[], definition: Kpi) {
  const section = element('div', '', 'table-scroll');
  section.tabIndex = 0;
  section.setAttribute('role', 'region');
  section.setAttribute('aria-label', 'Tabellenwerte');
  const { headers, rows } = tabular(points, definition);
  table(section, headers, rows, 'Für diese Auswahl fehlen Daten.');
  if (definition.source === 'outputWeek' && points.length > 1) {
    const body = section.querySelector('tbody')!;
    const original = [...body.rows];
    const raw = [...points].reverse();
    let chosen = 0, ascending = false;
    const columns = [...section.querySelectorAll('th')];
    columns.forEach((column, index) => {
      const button = element('button', headers[index], 'table-sort');
      button.type = 'button';
      column.replaceChildren(button);
      button.addEventListener('click', () => {
        ascending = chosen === index ? !ascending : true;
        chosen = index;
        const field = index > 0 ? definition.fields[index - 1][0] : null;
        const sorted = original.map((row, i) => ({ row, point: raw[i] })).sort((a, b) => {
          if (!field) return (ascending ? 1 : -1) * a.point.date.localeCompare(b.point.date);
          const x = a.point.values[field], y = b.point.values[field];
          if (x == null || y == null) return Number(x == null) - Number(y == null);
          return (ascending ? 1 : -1) * (x - y);
        });
        body.append(...sorted.map(item => item.row));
        columns.forEach(heading => heading.removeAttribute('aria-sort'));
        column.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
      });
    });
    columns[0].setAttribute('aria-sort', 'descending');
  }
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
export type ChoosePeriod = (day: string, bucket?: Granularity) => void;
const bucketLabel: Record<NonNullable<Granularity>, string> = { week: 'Kalenderwoche', month: 'Monat', quarter: 'Quartal', year: 'Jahr' };

export function renderWidget(id: string, report: Report, start = '', end = '', bucket?: Granularity, facet?: Facet, exportAllowed = true, strictStart = false, choosePeriod?: ChoosePeriod) {
  const card = element('section', '', 'card kpi-card');
  card.dataset.kpi = id;
  const heading = element('h2', title(id));
  heading.dataset.helpReady = 'yes';
  const explanation = kpis[id];
  heading.append(help(title(id), explanation ? { source: explanation.source, ...(report.version === 1 && !report.periodBlocks && /Betrag|Volumen|Forderung|Guthaben/i.test(title(id)) ? { calculation: 'Unveränderte historische Finance-v1-Definition dieses gespeicherten Releases. Nicht mit der aktuellen Finance-v2-Regel umdeuten; Definitionen dieser alten Freigabe und deren damalige Werte sind maßgeblich.' } : { calculation: explanation.note }), object: explanation.unit } : undefined));
  card.append(heading);
  const scalar = cubeScalarWidgets[id];
  if (scalar && report.cube && report.cube.version >= scalar.minimumCube) {
    heading.replaceChildren(element('span',scalar.label),help(scalar.label,{source:scalar.source,calculation:scalar.note,object:scalar.unit}));
    const source=report.cube.sources[scalar.source],origin=source?.observed.at(-1);
    if(!source||!origin){card.append(element('p','Keine Planquelle verfügbar.'));return card;}
    if(facet&&!source.cells.some(cell=>Object.hasOwn(cell.dims,facet.dimension))){card.append(element('p','Dieser Gruppenfilter ist für die Quelle dieser Kennzahl nicht verfügbar.'));return card;}
    const query:Query={origin,from:start||origin,to:end||origin.slice(0,4)+'-12-31',...(facet?{filters:{[facet.dimension]:[targets[facet.dimension]?.[facet.code]??'Nicht zugeordnet']}}:{})};
    const values=queryCube(source,query),metric=(data:typeof values)=>(data as unknown as Record<string,number|null>)[scalar.measure]??null;
    card.append(element('p',scalar.label+' · gewichtet und separat · Planstichtag '+date(origin)),element('strong',number(metric(values)),'kpi-value'),element('p',scalar.note));
    const detail=element('div','','table-scroll');table(detail,['Gruppe',scalar.label+' · '+scalar.unit],groupCube(source,query,[scalar.group]).map(row=>[row.label,number(metric(row.values))]),'Keine passenden Gruppen im Zielzeitraum.');card.append(detail);return card;
  }
  const groupDefinition = report.version === 2 ? cubeWidgetGroups[id] : undefined;
  if (groupDefinition && report.cube) {
    const source = report.cube.sources[groupDefinition.source];
    if (!source) { card.append(element('p', 'Keine Quelle für diese Ansicht.')); return card; }
    const day = source.observed.findLast(day => (!end || day <= end) && (!strictStart || !start || day >= start));
    if (!day) { card.append(element('p', 'Kein beobachteter Stand in dieser Auswahl.')); return card; }
    const filters = facet ? { [facet.dimension]: [targets[facet.dimension]?.[facet.code] ?? 'Nicht zugeordnet'] } : {};
    const snapshot = groupDefinition.source === 'KA_003' || groupDefinition.source === 'KA_006';
    const query: Query = { from: snapshot ? day : start, to: snapshot ? day : end, filters,
      ...(groupDefinition.source === 'KA_005' ? { origin: source.observed.at(-1) } : {}) };
    const rows = groupDefinition.history ? source.observed.filter(day => (!start || day >= start) && (!end || day <= end)).flatMap(day =>
      groupCube(source, { ...query, from: day, to: day }, [groupDefinition.dimension]).map(row => ({ ...row, label: date(day) + ' · ' + row.label }))) :
      groupCube(source, query, [groupDefinition.dimension]);
    const names: Record<string, string> = { count: 'Anzahl', contracts: 'Verträge', volume: 'Rechnungsvolumen', receivable: 'Forderung', credit: 'Guthaben', mean: 'Ø Latenz · Tage', weight: 'Vertragsgewicht', errorStatus: 'Fehlerstatus', receivableCount: 'Forderungsrechnungen', creditCount: 'Guthabenrechnungen' };
    const fields = groupDefinition.fields.map(field => [field, names[field] ?? field] as const);
    const value = (row: typeof rows[number], field: string) => (row.values as unknown as Record<string, number | null>)[field] ?? null;
    card.append(element('p', groupDefinition.source + ' · Fachprofil 0.4.7 · ' + (snapshot ? date(day) : 'gewählter Berichtszeitraum'), 'small'));
    card.append(groupChart(rows.map(row => ({ label: row.label, values: fields.map(([field]) => value(row, field)) })), fields, groupDefinition.fields.every(field => ['volume', 'receivable', 'credit'].includes(field)) ? 'EUR' : '', undefined, groupDefinition.dimension==='invoice'?{dataColors:rows.map(row=>invoiceColor(row.dims.invoice))}:{}));
    if(groupDefinition.dimension==='invoice')card.append(element('p','Rechnungsarten: Turnusrechnung grün, Schlussrechnung orange, andere Werte neutral. Die Maßbezeichnung steht an jeder Serie.','small'));
    const detail = element('div', '', 'table-scroll');
    table(detail, ['Gruppe', ...fields.map(([, label]) => label)], rows.map(row => [row.label, ...fields.map(([field]) => ['volume', 'receivable', 'credit'].includes(field) ? euroCents(value(row, field)) : number(value(row, field)))]), 'Keine passenden Gruppen.');
    card.append(detail);
    if (exportAllowed) { const save = element('button', 'Angezeigte Werte speichern'); save.addEventListener('click', () => {
      const quote = (v: string) => '"' + (/^[=+@\-\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""') + '"';
      const data = [['Gruppe', ...fields.map(([, label]) => label)], ...rows.map(row => [row.label, ...fields.map(([field]) => ['volume', 'receivable', 'credit'].includes(field) ? euroCents(value(row, field)) : number(value(row, field)))])];
      download('EWD-KA-' + id + '.csv', '\uFEFF' + data.map(row => row.map(quote).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
    }); card.append(save); }
    return card;
  }
  let base = kpis[id];
  if (base && report.version === 1 && !report.periodBlocks && base.fields.some(([field]) => field.endsWith('Cents') || field === 'financeCount')) {
    base = { ...base, note: 'Historische Finanzdefinition v1: die damals lokal bestätigte gemeinsame Betragsbasis und Vorzeichenregel. Klassifizierte gültige Beträge bilden das Volumen und den Durchschnitt; keine RESTBETRAG-v2-Definition. Die Freigabe bleibt unverändert.',
      fields: base.fields.map(([field, label]) => [field, label.replace(/RESTBETRAG/g, 'damalige Betragsbasis').replace('Gültige Gesamtbeträge', 'Klassifizierte gültige Beträge')]) };
  }
  if (base && report.version === 2 && ['outputWeek', 'outputMonth', 'outputYear'].includes(base.source)) base = { ...base, fields: base.fields.map(([field, label]) => [field, label.replace('8–28', '8–30').replace('29–60', '31–60')]) };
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
  if (facet && (definition.planStock || !facetAvailable(report, definition, facet))) {
    card.append(element('p', 'Diese Kennzahl hat für die gewählte Gruppe keine freigegebene Filtergrundlage.', 'small'));
    return card;
  }
  const points = pointsFor(report, definition, start, end, undefined, facet, strictStart);
  const latest = points.findLast(point => definition.fields.some(([field]) => point.values[field] != null));
  if (!latest) {
    const missingFinance = definition.fields.some(([field]) => field.endsWith('Cents') || field === 'financeCount') &&
      !report.series[definition.source]?.some(point => Object.hasOwn(point.values, 'financeCount'));
    card.append(element('p', missingFinance ? 'Die veröffentlichte Betragsdefinition fehlt.' :
      ['joins', 'orderLinks', 'bookingLinks'].includes(definition.source) ?
        'Kein fachlich vergleichbarer Stand der benötigten Quellen für diese Auswahl.' : 'Keine Daten für die gewählte Auswahl.', 'small'), element('p', definition.note, 'small'));
    return card;
  }
  const source = registry[id]?.sources.join(' · ') ?? ({
    outputWeek: 'KA_001', outputMonth: 'KA_001', outputYear: 'KA_001', created: 'KA_001', joins: 'KA_003 · KA_006', orderLinks: 'KA_003 · KA_006', bookingLinks: 'KA_006 · KA_001',
    invoiceStats: 'KA_001', backlog: 'KA_003',
  } as Partial<Record<Kpi['source'], string>>)[definition.source] ?? '';
  card.append(element('p', source + ' · ' + definition.unit + ' · ' + date(latest.date), 'small bi-source'));
  if (definition.planStock) {
    card.append(planTable(latest, report));
  } else if (definition.reducer !== 'series' && definition.fields.length === 1) {
    card.classList.add('bi-tile');
    card.append(element('strong', displayValue(definition.measure, latest.values[definition.measure]), 'kpi-value'));
    const aggregateTrend = definition.reducer === 'sum'
      ? { ...definition, reducer: 'series' as const, window: undefined, bucket: definition.window ?? 'week' as const }
      : { ...definition, reducer: 'series' as const };
    const trend = pointsFor(report, aggregateTrend, start, end, undefined, facet, strictStart);
    const prior = definition.reducer === 'latest' && trend.filter(point => point.values[definition.measure] != null).at(-2);
    if (prior) {
      const difference = latest.values[definition.measure]! - prior.values[definition.measure]!;
      card.append(element('p', (difference > 0 ? '+' : '') + displayValue(definition.measure, difference) + ' zum Stand ' + date(prior.date), 'bi-delta'));
    }
    const weekly = aggregateTrend.bucket === 'week' || ['backlog', 'booking'].includes(definition.source);
    const spark = tileTrend(trend, definition.measure, weekly);
    if (spark) {
      const caption = aggregateTrend.bucket ? 'Verlauf je ' + bucketLabel[aggregateTrend.bucket] : 'Verlauf je Beobachtung';
      card.append(element('span', caption, 'small'), spark);
    }
  } else if (definition.group && renderer === 'groupedBar') {
    card.append(groupChart(groupRows(latest, definition.group), definition.group.metrics, definition.unit));
  } else if (definition.group) {
    // The grouped values are shown in the table below.
  } else if (renderer === 'transitionMatrix') {
    card.append(matrix(points, definition));
  } else if (renderer === 'waterfall' && (definition.source === 'backlog' || definition.source === 'booking')) {
    const plot = waterfallChart(latest, definition, source);
    if (plot) card.append(plot);
  } else if (definition.reducer === 'series' && definition.fields.length <= 9 && !definition.termCalendar) {
    const exclude = new Set(['ratio', 'planVersion', 'retrospective', 'expectedSample', 'expectedBefore', 'minutes']);
    const chart = { ...definition, fields: definition.fields.filter(([field]) => !exclude.has(field)) };
    const period = definition.source === 'outputWeek' ? 'week' : definition.bucket;
    card.append(...trendChart(points, chart, renderer, source, choosePeriod ? point => choosePeriod(point.date, period) : undefined));
  } else if (definition.reducer === 'latest' && (barsModes.has(renderer) || renderer === 'heatmap')) {
    if (definition.fields.length <= 24) card.append(categoricalChart(latest, definition, renderer, source));
  } else if (definition.reducer === 'latest' && definition.fields.length <= 16) {
    const breakdown = element('dl', '', 'kpi-breakdown bi-breakdown');
    for (const [field, label] of definition.fields) {
      breakdown.append(element('dt', label), element('dd', displayValue(field, latest.values[field])));
    }
    card.append(breakdown);
  }
  const hasTable = renderer === 'table';
  if (hasTable) card.append(valueTable(points, definition));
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
    if (!definition.planStock && !hasTable && detail.open && !detail.querySelector('table')) detail.insertBefore(valueTable(points, definition),
      exportAllowed ? exportButton : null);
  });
  if (exportAllowed && !definition.planStock) detail.append(exportButton);
  card.append(detail);
  return card;
}

export function renderGrid(layout: Placement[], report: Report, start = '', end = '', bucket?: Granularity, facet?: Facet, exportAllowed = true, strictStart = false, choosePeriod?: ChoosePeriod) {
  const grid = element('div', '', 'kpi-grid');
  for (const item of [...layout].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const card = renderWidget(item.widgetId, report, start, end, bucket, facet, exportAllowed, strictStart, choosePeriod);
    card.style.gridColumn = (item.x + 1) + ' / span ' + item.w;
    card.style.gridRow = (item.y + 1) + ' / span ' + item.h;
    grid.append(card);
  }
  return grid;
}

export function renderCatalog(target: HTMLElement, renderTable: typeof table = table) {
  const order=Object.keys(sections), rank=(section:string)=>{const index=order.indexOf(section);return index<0?order.length:index;};
  const items = Object.entries(registry).sort(([a,x],[b,y])=>rank(x.section)-rank(y.section)||a.localeCompare(b,'de',{numeric:true})).map(([id, widget]) => [id, widget.sources] as const);
  const rows = items.map(([id, sources]) => {
    const definition = kpis[id], missing = availability(id);
    return [id, cubeScalarWidgets[id]?.label ?? title(id), sources.join(', '), definition?.unit ?? '—', definition ? String(definition.version) : '—',
      missing?.type ?? 'Berechnet', [definition?.note, missing?.reason].filter(Boolean).join(' ')];
  });
  renderTable(target, ['ID', 'Kennzahl', 'Quelle', 'Einheit', 'Version', 'Stand', 'Berechnung oder Grund'], rows, 'Der Katalog ist leer.');
}

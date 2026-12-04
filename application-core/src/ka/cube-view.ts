import { publicCoverageText } from './delivery-view';
import { countsByDate, availableCube, groupCube, histogram, labels, lifecycleCube, movementCube, queryCube, type Query, type SourceCube } from './cube';
import type { Release } from './publication';
import { byId, element, options, table, download } from '../ui';
import { date, euroCents, isoWeek, month, number } from '../locale';
import { groupChart } from './charts';
import { projections } from './projection-view';
import { kpis } from './kpi';
import { renderWidget } from './kpi-view';
import { week } from './analysis';
import { plusDays, shiftMonth } from './planning';
import type { Kind } from './schema';

type Board = 'overview' | 'output' | 'backlog' | 'booking' | 'forecast' | 'projection';
const kinds = { output: 'KA_001', backlog: 'KA_003', booking: 'KA_006', forecast: 'KA_005' } as const;
const titles = { overview: 'KA-Übersicht', output: 'Rechnungsoutput', backlog: 'Überfällige Abrechnungsaufträge', booking: 'Buchungsdaten fehlerhaft', forecast: 'Abrechnungsforecast', projection: 'Bestandsprognose' };
type State = Query & { year: string; month: string; week: string; day: string; compare: string; search: string; group: string[]; grain: string };
let filtersOpen = false;
let allowExport = false;
const states: Partial<Record<Board, State>> = {};
const stateFor = (board: Board) => states[board] ??= { year: '', month: '', week: '', day: '', compare: '', search: '', filters: {}, group: [], grain: 'day' };
type Values = ReturnType<typeof queryCube>;
const val = (values: Values, field: string): number | null => (values as unknown as Record<string, number | null>)[field] ?? null;
const fieldTitles: Record<string, string> = { bookingOverlap: 'Überschneidung KA_003 / KA_006', invoiceEvidence: 'Passendes Buchungsindiz aus KA_001', sourceComparable: 'Zeitlich passende Vergleichsquelle', count: 'Anzahl', contracts: 'Eindeutige Verträge', volume: 'Rechnungsvolumen', average: 'Ø Rechnungsbetrag', receivable: 'Forderung · RESTBETRAG', credit: 'Guthaben · RESTBETRAG',
  mean: 'Ø Latenz · Tage', median: 'Median · Tage', p90: 'P90 · Tage', over30: 'Über 30 Tage', over60: 'Über 60 Tage', over90: 'Über 90 Tage',
  locked: 'Abrechnungssperren', overdue: 'Ø Fristüberschreitung · Tage', age: 'Ø Alter seit Anlage · Tage', errorStatus: 'Tatsächliche Fehlerstatus', weight: 'Vertragsgewicht mit Fälligkeit', annual: 'Jährliche Termine', monthly: 'Monatliche Termine', single: 'Einzeltermine',
  volumeCount: 'Gültige Gesamtbeträge', receivableCount: 'Forderungsrechnungen', creditCount: 'Guthabenrechnungen', receivableValid: 'Gültige Forderungsbeträge', creditValid: 'Gültige Guthabenbeträge', missingTotal: 'Gesamtbetrag fehlt / ungültig', missingRest: 'Restbetrag fehlt / ungültig', unexpectedSign: 'Unerwartetes Vorzeichen', invalidLag: 'BIS fehlt', negativeLag: 'Negative Latenz', unclassified: 'Ohne Betragsklasse', invalidRule: 'Ungültige Frist im Planstand · Gewicht', openRule: 'Offene Fristregel · Gewicht' };
const cash = new Set(['volume', 'average', 'receivable', 'credit']);
const format = (field: string, value: number | null) => cash.has(field) ? euroCents(value) : number(value);
function panel(title: string, text = '') { const node = element('section', '', 'card ka-analysis'); node.append(element('h2', title)); if (text) node.append(element('p', text, 'small')); return node; }
function link(board: Board, label: string) { const a = element('a', label, 'button-link'); a.href = '#' + board; return a; }
function sortable(container: HTMLElement, headers: string[], rows: (string | number | null)[][], moneyColumns: number[] = []) {
  const draw = (data: typeof rows) => {
    table(container, headers, data.map(row => row.map((value, i) => value === null ? 'Keine Daten' : typeof value === 'number' ? (moneyColumns.includes(i) ? euroCents(value) : number(value)) : value)), 'Keine passende Population in dieser Auswahl.');
    const ths = container.querySelectorAll('th');
    ths.forEach((th, i) => { const button = element('button', headers[i], 'table-sort'); th.replaceChildren(button);
      button.addEventListener('click', () => { const ascending = th.getAttribute('aria-sort') !== 'ascending';
        const sorted = [...rows].sort((a, b) => { const x = a[i], y = b[i]; return (x === null ? 1 : y === null ? -1 : typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'de', { numeric: true })) * (ascending ? 1 : -1); });
        draw(sorted); container.querySelectorAll('th')[i].setAttribute('aria-sort', ascending ? 'ascending' : 'descending'); }); });
  }; draw(rows);
}
function valuesTable(title: string, rows: { label: string; values: Values }[], fields: string[]) {
  const box = panel(title), scroll = element('div', '', 'table-scroll');
  sortable(scroll, ['Gruppe', ...fields.map(field => fieldTitles[field] ?? field)], rows.map(row => [row.label, ...fields.map(field => val(row.values, field))]), fields.flatMap((f, i) => cash.has(f) ? [i + 1] : []));
  box.append(scroll);
  if (allowExport) { const save = element('button', 'Angezeigte Werte speichern'); save.addEventListener('click', () => {
    const quote = (v: string) => '"' + (/^[=+@\-\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""') + '"';
    const data = [['Gruppe', ...fields.map(f => fieldTitles[f] ?? f)], ...rows.map(row => [row.label, ...fields.map(field => format(field, val(row.values, field)))])];
    download('EWD-KA-Auswahl-0.4.7.csv', '\uFEFF' + data.map(row => row.map(quote).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  }); box.append(save); }
  return box;
}
function chart(title: string, rows: { label: string; values: Values }[], fields: string[], choose?: (index: number) => void) {
  const card = panel(title);
  if (!rows.length) { card.append(element('p', 'Keine vergleichbaren Daten vorhanden.')); return card; }
  card.append(groupChart(rows.map(row => ({ label: row.label, values: fields.map(field => val(row.values, field)) })), fields.map(field => [field, fieldTitles[field] ?? field]), fields.every(f => cash.has(f)) ? 'EUR' : '', choose));
  return card;
}
function range(state: State): Query {
  const limits: [string, string][] = [];
  if (state.year) limits.push([state.year + '-01-01', state.year + '-12-31']);
  if (state.month) limits.push([state.month + '-01', plusDays(shiftMonth(state.month, 1) + '-01', -1)]);
  if (state.week) limits.push([state.week, plusDays(state.week, 6)]);
  if (state.day) limits.push([state.day, state.day]);
  return { origin: state.origin, filters: state.filters, from: limits.length ? limits.map(x => x[0]).sort().at(-1) : '', to: limits.length ? limits.map(x => x[1]).sort()[0] : '' };
}
const filterDays = (days: string[], state: State, except = '') => days.filter(day => (!state.year || except === 'year' || day.startsWith(state.year)) && (!state.month || except === 'month' || day.startsWith(state.month)) && (!state.week || except === 'week' || week(day) === state.week) && (!state.day || except === 'day' || day === state.day));
function controls(source: SourceCube, board: Board, state: State, redraw: () => void) {
  const box = panel('Auswahl', 'Mehrere Merkmale gelten gemeinsam. Innerhalb eines Merkmals können Sie mehrere Werte wählen. Alle Ansichten verwenden diese Auswahl.');
  const row = element('div', '', 'ka-filter-row');
  const select = (name: string, choices: [string, string][], value: string, set: (value: string) => void, id: string) => {
    const label = element('label', name), control = element('select'); control.id = id; options(control, choices, value);
    control.addEventListener('change', () => { set(control.value); redraw(); }); label.append(control); row.append(label); return control;
  };
  if (board === 'forecast') {
    if (!state.origin) { state.origin = source.observed.at(-1); state.year = state.origin?.slice(0, 4) ?? ''; }
    if (!source.observed.includes(state.origin!)) state.origin = source.observed.at(-1);
    select('Planstichtag', source.observed.map(day => [day, date(day)]), state.origin ?? '', v => { state.origin = v; state.year = state.month = state.week = state.day = ''; }, 'ka-plan');
  }
  const query = range(state);
  let days = board === 'backlog' || board === 'booking' ? source.observed : [...new Set(source.cells.filter(cell => (cell.sums.count ?? 0) > 0 && (!query.origin || cell.origin === query.origin) && Object.entries(state.filters ?? {}).every(([key, values]) => !values.length || values.includes(cell.dims[key]))).map(cell => cell.date))].sort();
  if ((board === 'backlog' || board === 'booking') && state.grain === 'week') days = [...new Map(days.map(day => [week(day), day])).values()];
  const fields = ['year', 'month', 'week', 'day'] as const;
  const names = ['Jahr', 'Monat', 'ISO-Kalenderwoche', board === 'backlog' || board === 'booking' ? 'Snapshot-Stichtag' : 'Tag'];
  fields.forEach((field, index) => {
    const choices = [...new Set(filterDays(days, state, field).map(day => field === 'year' ? day.slice(0, 4) : field === 'month' ? day.slice(0, 7) : field === 'week' ? week(day) : day))].sort();
    const bounds = state.origin ? source.horizons[state.origin] : undefined;
    if (board === 'forecast' && bounds && (field === 'year' || field === 'month')) {
      for (let m = bounds[0].slice(0, 7); m <= bounds[1].slice(0, 7); m = shiftMonth(m, 1)) {
        if (field === 'month' && state.year && !m.startsWith(state.year)) continue;
        const v = field === 'year' ? m.slice(0, 4) : m;
        if (!choices.includes(v)) choices.push(v);
      }
      choices.sort();
    }
    if (state[field] && !choices.includes(state[field])) { state[field] = ''; box.append(element('p', names[index] + ': Auswahl passt nicht mehr und wurde zurückgesetzt.', 'small')); }
    select(names[index], [['', 'Alle verfügbaren'], ...choices.map(v => [v, field === 'month' ? month(v, true) : field === 'week' ? isoWeek(v) : field === 'day' ? date(v) : v] as [string, string])], state[field], v => { state[field] = v; if (field !== 'day') state.day = ''; }, 'ka-' + field);
  });
  const currentDays = filterDays(days, state), current = currentDays.at(-1);
  if (board === 'backlog' || board === 'booking') {
    select('Bestandsfolge', [['day', 'Jeder beobachtete Stand'], ['week', 'Letzter Stand je ISO-Woche']], state.grain, v => { state.grain = v; state.compare = ''; }, 'ka-grain');
    const previous = (state.grain === 'week' ? [...new Map(source.observed.map(day => [week(day), day])).values()] : source.observed).filter(day => current && day < current);
    if (state.compare && !previous.includes(state.compare)) state.compare = '';
    select('Vergleichsstichtag', [['', 'Vorheriger verfügbarer Stand'], ...previous.map(day => [day, date(day)] as [string, string])], state.compare, v => { state.compare = v; }, 'ka-compare');
  }
  const searchLabel = element('label', 'Filterwerte suchen'), search = element('input'); search.type = 'search'; search.value = state.search; search.id = 'ka-search';
  searchLabel.append(search); row.append(searchLabel);
  const dims = Object.keys(source.cells[0]?.dims ?? {});
  const filters = element('div', '', 'ka-filter-row');
  for (const dimension of dims) {
    const optionQuery = board === 'backlog' || board === 'booking' ? { ...range(state), from: current, to: current } : range(state);
    const values = availableCube(source, optionQuery, dimension), selected = state.filters?.[dimension] ?? [];
    const valid = selected.filter(value => values.includes(value));
    if (valid.length !== selected.length) { state.filters![dimension] = valid; box.append(element('p', labels[dimension] + ': unpassende Werte wurden zurückgesetzt.', 'small')); }
    const label = element('label', labels[dimension]), control = element('select'); control.id = 'ka-filter-' + dimension; control.multiple = true; control.size = 3;
    control.setAttribute('aria-label', labels[dimension]);
    const shown = values.filter(v => !state.search || v.toLocaleLowerCase('de').includes(state.search.toLocaleLowerCase('de')) || valid.includes(v));
    options(control, shown.map(v => [v, v])); [...control.options].forEach(option => { option.selected = valid.includes(option.value); });
    control.addEventListener('change', () => { state.filters![dimension] = [...control.selectedOptions].map(option => option.value); redraw(); }); label.append(control); filters.append(label);
  }
  search.addEventListener('change', () => { state.search = search.value; redraw(); });
  const groupOptions: [string, string][] = [['', 'Keine zweite Gruppe'], ...dims.map(d => [d, labels[d]] as [string, string])];
  if (!state.group[0] || !dims.includes(state.group[0])) state.group = dims.length ? [dims.includes('company') ? 'company' : 'sector'] : [];
  if (state.group[1] && !dims.includes(state.group[1])) state.group = state.group.slice(0, 1);
  select('Gruppierung 1', groupOptions.slice(1), state.group[0] ?? '', v => { state.group[0] = v; if (state.group[1] === v) state.group = [v]; }, 'ka-group-1');
  select('Gruppierung 2', groupOptions.filter(([d]) => d !== state.group[0]), state.group[1] ?? '', v => { state.group = v ? [state.group[0], v] : state.group.slice(0, 1); }, 'ka-group-2');
  const reset = element('button', 'Filter zurücksetzen'); reset.id = 'ka-reset'; reset.addEventListener('click', () => { delete states[board]; redraw(); }); row.append(reset);
  const summary = Object.entries(state.filters ?? {}).filter(([, values]) => values.length).map(([d, values]) => labels[d] + ': ' + values.join(', '));
  box.append(row, filters, element('p', summary.length ? summary.join(' | ') : 'Alle verfügbaren fachlichen Gruppen.', 'ka-selection'));
  const disclosure = element('details', '', 'card ka-filter-disclosure'); disclosure.id = 'ka-filter-panel'; disclosure.open = filtersOpen; disclosure.addEventListener('toggle', () => { if (disclosure.isConnected) filtersOpen = disclosure.open; });
  disclosure.append(element('summary', 'Filter und Gruppierung · ' + (summary.length ? summary.join(' | ') : 'alle verfügbaren Gruppen')), box);
  return disclosure;
}
function timeGroups(source: SourceCube, query: Query, grain: string) {
  const dates = [...new Set(source.cells.filter(c => !query.origin || c.origin === query.origin).filter(c => (c.sums.count ?? 0) > 0).map(c => c.date))].sort();
  const buckets = [...new Set(dates.filter(d => (!query.from || d >= query.from) && (!query.to || d <= query.to)).map(day => grain === 'week' ? week(day) : grain === 'year' ? day.slice(0, 4) + '-01-01' : day.slice(0, 7) + '-01'))];
  if (grain === 'month' && query.origin && source.horizons[query.origin]) { const bounds = source.horizons[query.origin]; for (let m = (query.from || bounds[0]).slice(0, 7); m <= (query.to || bounds[1]).slice(0, 7); m = shiftMonth(m, 1)) if (!buckets.includes(m + '-01')) buckets.push(m + '-01'); buckets.sort(); }
  return buckets.map(from => { const to = grain === 'week' ? plusDays(from, 6) : grain === 'year' ? from.slice(0, 4) + '-12-31' : plusDays(shiftMonth(from.slice(0, 7), 1) + '-01', -1);
    return { from, to, label: grain === 'week' ? isoWeek(from) : grain === 'year' ? from.slice(0, 4) : month(from.slice(0, 7), true), values: queryCube(source, { ...query, from: query.from && query.from > from ? query.from : from, to: query.to && query.to < to ? query.to : to }) }; });
}
function tiles(values: Values, fields: string[]) {
  const grid = element('div', '', 'ka-metrics');
  for (const field of fields) { const card = element('article', '', 'ka-metric'); card.dataset.measure = field; card.append(element('span', fieldTitles[field] ?? field), element('strong', format(field, val(values, field)))); grid.append(card); }
  return grid;
}
function groupedAnalyses(source: SourceCube, query: Query, fields: string[], dimensions: string[], target: HTMLElement) {
  const details = element('details', '', 'card'); details.append(element('summary', 'Vertiefende Fachanalysen'));
  let mounted = false;
  details.addEventListener('toggle', () => { if (!details.open || mounted) return; mounted = true;
  for (const dimension of dimensions) if (source.cells.some(c => c.dims[dimension])) {
    const rows = groupCube(source, query, [dimension]);
    details.append(chart(labels[dimension], rows, fields.slice(0, 2)), valuesTable(labels[dimension] + ' · vollständige Tabelle', rows, fields));
  }
  });
  target.append(details);
}
export function renderCube(release: Release, requested: string, container: HTMLElement) {
  const cube = release.kpi?.cube; if (!cube) return false;
  allowExport = !release.pilot;
  document.body.classList.add('ka-population-view');
  const versions = document.querySelector('.version-tools');
  if (versions) { versions.append(byId('active'), byId('view-sources')); const summary = versions.querySelector('summary'); if (summary) summary.textContent = 'Datenversion ' + release.generation + ' · Versionen und Paketdatei'; }
  const board: Board = requested === 'ka' ? 'overview' : requested as Board;
  if (!Object.hasOwn(titles, board)) return false;
  byId('title').textContent = titles[board]; byId('filters').hidden = true;
  const redraw = () => { filtersOpen = (document.getElementById('ka-filter-panel') as HTMLDetailsElement | null)?.open ?? false; renderCube(release, requested, container); };
  container.replaceChildren();
  if (board === 'overview') {
    const grid = element('div', '', 'ka-overview-grid');
    for (const [area, kind] of Object.entries(kinds) as [keyof typeof kinds, Kind][]) {
      const source = cube.sources[kind], box = panel(titles[area]);
      if (!source) box.append(element('p', 'Noch keine Quelle verfügbar. Die anderen Bereiche bleiben nutzbar.'));
      else {
        const day = source.observed.at(-1)!;
        const query = area === 'backlog' || area === 'booking' ? { from: day, to: day } : area === 'forecast' ? { origin: day, from: day, to: day.slice(0, 4) + '-12-31' } : { from: day.slice(0, 4) + '-01-01', to: day };
        box.append(element('p', 'Quellstichtag ' + date(day) + (area === 'output' ? ' · laufendes Jahr bis Stichtag' : area === 'forecast' ? ' · verbleibendes Kalenderjahr' : ''), 'source-line'),
          tiles(queryCube(source, query), area === 'output' ? ['count', 'contracts', 'volume', 'receivable', 'credit', 'mean'] : area === 'backlog' ? ['count', 'contracts', 'overdue', 'locked'] : area === 'booking' ? ['count', 'errorStatus', 'contracts'] : ['count', 'weight']));
      }
      if (source?.coverage) { const info = element('details'); info.append(element('summary', 'Liefervertrag und tatsächliche Abdeckung'), element('p', publicCoverageText(source.coverage), 'small')); box.append(info); }
      box.append(link(area, titles[area] + ' öffnen')); grid.append(box);
    }
    container.append(element('p', 'Jede Quelle hat einen eigenen Datenstand. Bestände und Terminmengen werden nicht zusammengezählt.', 'source-line'), grid, link('projection', 'Bestandsprognose öffnen'));
    return true;
  }
  if (board === 'projection') {
    const report = release.kpi!;
    container.append(panel('Bestand weiterdenken', 'Beobachtungsbasierter Ein-Wochen-Ausblick und bewusst gespeicherte Szenarien. Diese Modelle gelten für den Gesamtbestand; es werden keine scheinbaren Gesellschaftsfilter angeboten.'));
    const models = ['KA-Q-FORECAST-RISK', 'KA-W069', 'KA-W074'];
    let shown = 0;
    for (const id of models) { const definition = kpis[id]; if (definition && report.series[definition.source]?.some(point => point.values[definition.measure] != null)) { container.append(renderWidget(id, report, '', '', undefined, undefined, !release.pilot)); shown++; } }
    if (!shown) container.append(element('p', 'Noch kein ausreichend beobachtetes oder gespeichertes Modell verfügbar. Die Bestandsansicht bleibt nutzbar.'));
    const assumptions = element('details', '', 'card'); assumptions.append(element('summary', 'Annahmen, historische Datenbasis und Modellparameter'), element('p', 'Das beobachtete Modell schätzt ausschließlich eine Woche. Manuelle Szenarien übernehmen gespeicherte Zu- und Abgänge sowie die begrenzende Kapazität. Ein mehrmonatiges empirisches Modell ist ein gesonderter Folgeauftrag.'));
    for (const id of ['KA-W075', 'KA-W076', 'KA-W066', 'KA-W067', 'KA-W068']) if (kpis[id]) assumptions.append(renderWidget(id, report, '', '', undefined, undefined, !release.pilot));
    container.append(assumptions);
    container.append(projections(release.frozen ?? [], report, '', '', false), link('backlog', 'Zum beobachteten Bestand'), link('forecast', 'Zur Terminplanung'));
    return true;
  }
  const kind = kinds[board], source = cube.sources[kind];
  if (!source) { container.append(panel(titles[board], 'Für diese Quelle liegt noch kein freigegebener Stand vor. Andere Fachboards sind unabhängig nutzbar.')); return true; }
  const state = stateFor(board); const filters = controls(source, board, state, redraw); container.append(filters);
  const query = range(state);
  if (query.from && query.to && query.from > query.to) { container.append(panel('Auswahl ohne gemeinsamen Zeitraum', 'Setzen Sie den Zeitfilter zurück.')); return true; }
  const snapshot = board === 'backlog' || board === 'booking';
  let selectedDates = source.observed.filter(d => (!query.from || d >= query.from) && (!query.to || d <= query.to));
  const weeklyDates = [...new Map(source.observed.map(day => [week(day), day])).values()];
  if (snapshot && state.grain === 'week') selectedDates = selectedDates.filter(day => weeklyDates.includes(day));
  const current = selectedDates.at(-1), before = state.compare || (state.grain === 'week' ? weeklyDates : source.observed).filter(d => current && d < current).at(-1);
  const population = snapshot ? { ...query, from: current ?? '9999-12-31', to: current ?? '9999-12-31' } : query;
  const values = queryCube(source, population);
  const evidenceSources = release.kpi!.cube!.sources;
  const pairedKind = board === 'backlog' ? 'KA_006' : 'KA_003';
  if (snapshot && !evidenceSources[pairedKind]?.observed.includes(current ?? '')) { Object.assign(values, { bookingOverlap: null, sourceComparable: null }); }
  const invoiceAsOf = evidenceSources.KA_001?.observed.findLast(day => !current || day <= current);
  if (snapshot && !invoiceAsOf) Object.assign(values, { invoiceEvidence: null });
  if (snapshot && !values.present) { container.append(panel('Kein beobachteter Stand', 'Für die Auswahl fehlt ein Snapshot. Es wird kein Nullbestand angenommen.')); return true; }
  const scope = snapshot ? 'Snapshot ' + date(current) + (before ? ' · Vergleich ' + date(before) : ' · kein früherer Vergleich') : 'Quellstichtag ' + date(source.observed.at(-1)) + (query.origin ? ' · Planstand ' + date(query.origin) : '') + ' · Zeitraum ' + (query.from ? date(query.from) : 'ab Beginn') + ' bis ' + (query.to ? date(query.to) : 'zum Ende der Berechnungsgrundlage');
  byId('board-context').textContent = kind + ' · ' + scope;
  const fields = board === 'output' ? ['count', 'contracts', 'volume', 'receivable', 'credit', 'average', 'mean', 'median'] : board === 'backlog' ? ['count', 'contracts', 'overdue', 'locked'] : board === 'booking' ? ['count', 'errorStatus', 'contracts'] : ['count', 'weight', 'invalidRule'];
  if (source.coverage) container.append(element('p', (source.coverage.baseDates.length || source.coverage.legacyBaseDates.length ? 'BASE-Stichtag: ' + [...source.coverage.baseDates, ...source.coverage.legacyBaseDates].sort().map(date).join(', ') : 'Kein bestätigter BASE-Stand') + ' · Umfang und Datumsbereiche unter Datenqualität. Keine unbelegte Vollständigkeitszusage.', 'small'));
  container.append(tiles(values, fields));
  const charts = element('div', '', 'ka-chart-grid'); container.append(charts);
  const groups = groupCube(source, population, state.group);
  const groupFields = board === 'output' ? ['count', 'contracts', 'volume', 'receivable', 'credit', 'mean', 'median', 'p90'] : board === 'forecast' ? ['count', 'weight', 'annual', 'monthly', 'single'] : board === 'backlog' ? ['count', 'contracts', 'overdue', 'age', 'locked'] : ['count', 'contracts', 'errorStatus', 'age'];
  if (board === 'output') {
    const weeks = timeGroups(source, query, 'week'), months = timeGroups(source, query, 'month');
    charts.append(chart('Rechnungsoutput je Kalenderwoche', weeks, ['count'], i => { state.week = weeks[i].from; state.year = state.month = state.day = ''; redraw(); }), chart('Rechnungsoutput je Monat', months, ['count'], i => { state.month = months[i].from.slice(0, 7); state.year = state.week = state.day = ''; redraw(); }), chart('Latenztrend je KW', weeks, ['mean', 'median', 'p90']));
    const hist = histogram(source, query, 'lag'), bins = [[0, 7], [8, 30], [31, 60], [61, 90], [91, Infinity]];
    const rows = bins.map(([lo, hi]) => ({ label: hi === Infinity ? 'Über 90 Tage' : lo + '–' + hi + ' Tage', values: { ...values, count: hist.reduce((n, [d, weight]) => n + (d >= lo && d <= hi ? weight : 0), 0) } }));
    charts.append(chart('Verteilung der Abrechnungslatenz', rows, ['count']));
    const companies = groupCube(source, population, ['company']);
    charts.append(chart('Forderung und Guthaben je Gesellschaft', companies, ['receivable', 'credit']), chart('Forderungs- und Guthabenrechnungen je Gesellschaft', companies, ['receivableCount', 'creditCount']));
    container.append(valuesTable('Wochen-Latenzen und Ausreißer', weeks, ['count', 'contracts', 'mean', 'median', 'p90', 'over30', 'over60', 'over90']), valuesTable('Gesellschaften', companies, groupFields), valuesTable('Vertragsversionen', groupCube(source, population, ['version']), groupFields));
    container.append(element('p', number(source.future) + ' vordatierte Rechnungen außerhalb der Output-Population.', 'small'));
    groupedAnalyses(source, population, groupFields, ['invoice', 'classification', 'sector'], container);
  } else if (snapshot) {
    const historyCounts = countsByDate(source, query);
    const series = selectedDates.map(day => ({ label: date(day), values: { ...values, count: historyCounts.get(day) ?? 0 } }));
    charts.append(chart('Beobachtete Bestandshistorie · Lücken sind keine Nullstände', series, ['count']));
    charts.append(chart(board === 'backlog' ? 'Auftragsalter' : 'Alter seit Anlage', groupCube(source, population, ['age']), ['count']));
    if (board === 'backlog') charts.append(chart('Tatsächliche Fristüberschreitung', groupCube(source, population, ['overdue']), ['count']));
    else charts.append(chart('Statuszusammensetzung · Prognose und Bearbeitung getrennt', groupCube(source, population, ['status']), ['count']));
    container.append(element('p', 'Vergleichsquelle ' + pairedKind + ': ' + (evidenceSources[pairedKind]?.observed.includes(current ?? '') ? date(current) : 'kein gemeinsamer Snapshot') + ' · KA_001-Buchungsindizien: ' + (invoiceAsOf ? 'bekannt bis ' + date(invoiceAsOf) : 'keine bis zu diesem Snapshot bekannte Quelle') + '. Fehlende Vergleichsquellen sind keine Nullstände.', 'small'));
    container.append(valuesTable('Quellenübergreifende Nachweise · ausgewählte Population', [{ label: 'Auswahl', values }], ['bookingOverlap', 'invoiceEvidence', 'sourceComparable']));
    if (current && before) {
      const moves = movementCube(source, query, before, current)!;
      const card = panel('Bestandsbewegungen', 'Entfallen bedeutet nicht erledigt. Ein Wechsel in eine Filtergruppe ist kein neuer Quellschlüssel.');
      const rows = Object.entries(moves).map(([key, n]) => [({ before: 'Vorbestand', after: 'Aktueller Bestand', incoming: 'Zugänge zur Auswahl', outgoing: 'Abgänge aus Auswahl', retained: 'Verblieben', newIds: 'Neue Quellschlüssel im Vergleich', reentry: 'Wiederkehrer', newOnly: 'Erstmals beobachtet', removedIds: 'Entfallene Quellschlüssel', filterIn: 'Wechsel in Filtergruppe', filterOut: 'Wechsel aus Filtergruppe', net: 'Nettoentwicklung', errorChanges: 'Fehlerwechsel', statusChanges: 'Statuswechsel' } as Record<string, string>)[key], n]);
      const scroll = element('div', '', 'table-scroll'); sortable(scroll, ['Bewegung', 'Anzahl'], rows); card.append(scroll); container.append(card);
      const error = panel('Fehlergründe · Vergleich und Bewegung'); const target = element('div', '', 'table-scroll');
      const errors = [...new Set([...groupCube(source, { ...query, from: before, to: before }, ['error']), ...groupCube(source, population, ['error'])].map(row => row.dims.error))];
      const data = errors.map(label => { const q = { ...query, filters: { ...query.filters, error: [label] } }; const m = movementCube(source, q, before, current)!; const v = queryCube(source, { ...q, from: current, to: current });
        return [label, m.before, m.after, m.incoming, m.outgoing, m.filterIn, m.filterOut, v.contracts, values.count ? 100 * v.count / values.count : null, v.age]; });
      sortable(target, ['Fehlergrund', 'Vorbestand', 'Bestand', 'Zugänge', 'Abgänge', 'Wechsel hinein', 'Wechsel hinaus', 'Verträge', 'Anteil %', 'Ø Liegetage'], data); error.append(target); container.append(error);
    } else container.append(panel('Bestandsbewegungen', 'Für einen Vergleich werden zwei tatsächlich beobachtete Stichtage benötigt.'));
    if (board === 'booking' && current && before) {
      const status = panel('Buchungsstatus · Änderungen derselben Rechnung'); const scroll = element('div', '', 'table-scroll');
      const statuses = [...new Set([...groupCube(source, { ...query, from: before, to: before }, ['status']), ...groupCube(source, population, ['status'])].map(row => row.dims.status))];
      sortable(scroll, ['Status', 'Vorbestand', 'Bestand', 'Neu', 'Entfallen', 'Wechsel hinein', 'Wechsel hinaus'], statuses.map(label => { const m = movementCube(source, { ...query, filters: { ...query.filters, status: [label] } }, before, current)!; return [label, m.before, m.after, m.newIds, m.removedIds, m.filterIn, m.filterOut]; }));
      status.append(scroll); container.append(status);
    }
    if (board === 'backlog' && current) {
      const life = panel('Lifecycle KA_003 → KA_001', 'Historisch beobachtete Aufträge, zeitlich passende Rechnung und ungeklärter Wegfall. Ein Buchungsindiz ist keine pauschale Erledigungsaussage. Gruppen sind nicht additiv.');
      const tableBox = element('div', '', 'table-scroll');
      const months = groupCube(source, { ...query, from: '', to: current }, ['plan']);
      const rows = months.map(row => { const result = lifecycleCube(source, { ...query, filters: { ...query.filters, plan: [row.dims.plan] } }, current)!; return [row.label, result.ever, result.open, invoiceAsOf ? result.withEvidence : null, result.disappearedUnknown, invoiceAsOf ? result.openWithEvidence : null]; });
      sortable(tableBox, ['Planmonat', 'Historisch beobachtet', 'Noch offen', 'Buchungsindiz', 'Ungeklärt entfallen', 'Offen und Rechnung'], rows); life.append(tableBox); container.append(life);
      const plan = release.kpi!.cube!.sources.KA_005;
      const origin = plan?.observed.findLast(day => day <= current);
      const compare = panel('Vertragliche Planung und ausgewählter Bestand', 'KA_005 enthält gewichtete Vertragsgruppen, KA_003 einzelne Aufträge. Der Vergleich ist ein Planhinweis, keine Erledigungsquote und keine ID-Verknüpfung.');
      const compatible = !Object.entries(query.filters ?? {}).some(([dim, values]) => values.length && !['sector', 'version', 'plan'].includes(dim));
      if (!plan || !origin || !compatible) compare.append(element('p', !compatible ? 'Die aktuelle Auswahl enthält Merkmale, die im gewichteten Plan nicht vorhanden sind. Für diesen Vergleich sind nur Sparte, Vertragsversion und Planmonat gemeinsam nutzbar.' : 'Kein passender historischer Planstand verfügbar.'));
      else {
        const scroll = element('div', '', 'table-scroll');
        sortable(scroll, ['Planmonat', 'Planstichtag', 'Termin-Gewicht', 'Offene Aufträge'], groupCube(source, population, ['plan']).map(row => {
          const period = row.dims.plan, from = /^\d{4}-\d{2}$/.test(period) ? period + '-01' : '';
          const to = from ? plusDays(shiftMonth(period, 1) + '-01', -1) : '';
          const filters = Object.fromEntries(Object.entries(query.filters ?? {}).filter(([d]) => ['sector', 'version'].includes(d)));
          const known = from && plan.horizons[origin] && from >= plan.horizons[origin][0] && to <= plan.horizons[origin][1];
          return [month(period, true), date(origin), known ? queryCube(plan, { from, to, origin, filters }).count : null, row.values.count];
        })); compare.append(scroll);
      }
      container.append(compare);
    }
    groupedAnalyses(source, population, groupFields, board === 'backlog' ? ['overdue', 'age', 'error', 'company', 'sector', 'version', 'invoice', 'planYear', 'plan', 'lock'] : ['status', 'error', 'age', 'company', 'sector', 'version', 'invoice'], container);
  } else {
    const months = timeGroups(source, query, 'month'), weeks = timeGroups(source, query, 'week');
    const next = source.cells.filter(c => c.origin === state.origin && c.date > state.origin! && c.sums.count && Object.entries(query.filters ?? {}).every(([d, v]) => !v.length || v.includes(c.dims[d]))).map(c => c.date).sort().find(d => (!query.from || d >= query.from) && (!query.to || d <= query.to));
    const peak = (rows: typeof months) => [...rows].sort((a, b) => b.values.count - a.values.count)[0];
    container.insertBefore(element('p', 'Nächste tatsächliche Fälligkeit nach Planstichtag: ' + date(next) + ' · Peak-Monat ' + (peak(months)?.label ?? 'Keine Daten') + ' · Peak-KW ' + (peak(weeks)?.label ?? 'Keine Daten'), 'source-line'), charts);
    charts.append(chart('Termine nach Monat · jährliche und monatliche Fristen', months, ['annual', 'monthly', 'single']));
    container.append(valuesTable('Monatsplanung', months, groupFields), valuesTable('Wochenplanung · ISO-Wochenjahr', weeks, groupFields), link('projection', 'Bestandsprognose öffnen'));
    groupedAnalyses(source, query, groupFields, ['sector', 'version', 'meter', 'flavor', 'frequency', 'rule'], container);
  }
  charts.append(chart('Gewählte Gruppierung · Balken zur Auswahl anklicken', groups, [board === 'output' ? 'volume' : 'count'], i => { state.filters = { ...state.filters, ...Object.fromEntries(Object.entries(groups[i].dims).map(([d, v]) => [d, [v]])) }; redraw(); }));
  container.append(valuesTable('Gruppierung: ' + state.group.map(d => labels[d]).join(' und '), groups, groupFields));
  const quality = element('details', '', 'card ka-quality'); quality.append(element('summary', 'Datenqualität und Berechnungsdefinitionen'));
  if (source.coverage) quality.append(element('p', publicCoverageText(source.coverage)));
  quality.append(element('p', 'Fachprofil ' + cube.profile + '. Eindeutige Verträge werden über gezählte Mitgliedschaftsmuster ermittelt. Median und P90 entstehen aus der gemeinsamen Latenzverteilung, nicht durch Addition von Teilwerten. Fehlende Beobachtungen sind keine Nullstände.'));
  if (board === 'output') quality.append(element('p', 'Rechnungsvolumen = SUMME GESAMTRECHNUNG; Durchschnitt über gültige Gesamtbeträge einschließlich Null. Forderung = −SUMME RESTBETRAG bei Forderung; Guthaben = SUMME RESTBETRAG bei Guthaben. Unerwartete Vorzeichen bleiben signiert enthalten. Kein aktueller Inkassobestand.'), valuesTable('Betragsabdeckung und Qualität', [{ label: 'Auswahl', values }], ['volumeCount', 'receivableCount', 'creditCount', 'receivableValid', 'creditValid', 'missingTotal', 'missingRest', 'unexpectedSign', 'unclassified', 'invalidLag', 'negativeLag']));
  if (board === 'forecast') quality.append(element('p', 'Planstichtag und Zieltermine sind getrennt. 31.12.4999 ist ein offenes Ende im endlichen Horizont. Unendlich ist ungültig. FIX und SA folgen derselben Datumsregel; Monatsende ist monatlich. Keine Schlussrechnung wird aus Vertragsende erfunden.'), valuesTable('Fristqualität', groupCube(source, { origin: state.origin, filters: query.filters }, ['rule']), ['invalidRule', 'openRule', 'count', 'weight']));
  quality.append(element('p', 'Quellenübergreifende Nachweise und gespeicherte Modelle behalten ihre eigenen Zeitbezüge. Original-IDs und nicht freigegebene Fehlertexte bleiben im privaten Administrationsbereich.'));
  container.append(quality);
  const registry = element('a', 'Gespeichertes Widget-Layout und Modellnachweise', 'button-link'); registry.href = '#registry-' + board; container.append(registry);
  return true;
}

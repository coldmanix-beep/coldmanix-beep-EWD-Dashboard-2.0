declare const __KA_VERSION__: string;
import { errorCatalogVersion } from './error-catalog';
import { invoicePeriods, completedPeriod, periodEnd, latencyClasses, dimensionComparison, deltaColor, forecastFilter } from './operational';
import { helpContext } from './help';
import { comparisonDay, outputComparison, planComparison, snapshotComparison, percentChange, type ComparisonMode } from './comparisons';
import { multiSelect } from './multi-select';
import { invoiceColor, categoryLabel, categoryCompare } from './categories';
import { freezeProjection } from './freeze';
import { waterfallChart } from './charts';
import { publicCoverageText } from './delivery-view';
import { countsByDateDimension, countsByDate, availableCube, groupCube, histogram, labels, lifecycleCube, movementCube, queryCube, type Query, type SourceCube } from './cube';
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
const kinds = { output: 'KA_001', booking: 'KA_006', backlog: 'KA_003', forecast: 'KA_005' } as const;
const titles = { overview: 'KA-Übersicht', output: 'Rechnungsoutput', backlog: 'Überfällige Abrechnungsaufträge', booking: 'Buchungsdaten fehlerhaft', forecast: 'Abrechnungsforecast', projection: 'Bestandsprognose' };
type State = Query & { year: string; month: string; week: string; day: string; compare: string; search: string; group: string[]; grain: string; compareMode: ComparisonMode; metric: string; outputPeriod?:string; outputBefore?:string; partial?:boolean; dimensionMode?:'pair'|'delta' };
let filtersOpen = false;
let allowExport = false;let activeRelease:Release|undefined,activeBoard:string|undefined,activeContainer:HTMLElement|undefined;
const states: Partial<Record<Board, State>> = {};
const stateFor = (board: Board) => states[board] ??= { year: '', month: '', week: '', day: '', compare: '', search: '', filters: {}, group: [], grain: 'day', compareMode: 'previous', metric: 'count' };
type Values = ReturnType<typeof queryCube>;
const val = (values: Values, field: string): number | null => (values as unknown as Record<string, number | null>)[field] ?? null;
const fieldTitles: Record<string, string> = { termination: 'Schlussrechnungspotenzial · Vertragsenden', activeWeight: 'Aktive Verträge am Planstichtag · Gewicht', validLag: 'Gültige Latenzen', before: 'Vorbestand', after: 'Aktueller Bestand', incoming: 'Zugänge zur Auswahl', outgoing: 'Abgänge aus Auswahl', net: 'Nettoentwicklung', percent: 'Veränderung %', rawTextChanges: 'Rohtextänderungen · kein Codewechselbeweis', errorChanges: 'Fehlerwechsel', statusChanges: 'Statuswechsel', newIds: 'Neu beobachtete IDs', updatedIds: 'Tatsächlich aktualisierte IDs', unchangedIds: 'Unverändert erneut beobachtete IDs', bookingOverlap: 'Überschneidung KA_003 / KA_006', invoiceEvidence: 'Passendes Buchungsindiz aus KA_001', sourceComparable: 'Zeitlich passende Vergleichsquelle', count: 'Anzahl', contracts: 'Eindeutige Verträge', volume: 'Rechnungsvolumen', average: 'Ø Rechnungsbetrag', receivable: 'Forderung · RESTBETRAG', credit: 'Guthaben · RESTBETRAG',
  mean: 'Ø Latenz · Tage', median: 'Median · Tage', p90: 'P90 · Tage', over30: 'Über 30 Tage', over60: 'Über 60 Tage', over90: 'Über 90 Tage',
  locked: 'Abrechnungssperren', overdue: 'Ø Fristüberschreitung · Tage', age: 'Ø Alter seit Anlage · Tage', errorStatus: 'Tatsächliche Fehlerstatus', weight: 'Vertragsgewicht mit Fälligkeit', annual: 'Jährliche Termine', monthly: 'Monatliche Termine', single: 'Einzeltermine',
  volumeCount: 'Gültige Gesamtbeträge', receivableCount: 'Forderungsrechnungen', creditCount: 'Guthabenrechnungen', receivableValid: 'Gültige Forderungsbeträge', creditValid: 'Gültige Guthabenbeträge', missingTotal: 'Gesamtbetrag fehlt / ungültig', missingRest: 'Restbetrag fehlt / ungültig', unexpectedSign: 'Unerwartetes Vorzeichen', invalidLag: 'BIS fehlt', negativeLag: 'Negative Latenz', unclassified: 'Ohne Betragsklasse', invalidRule: 'Ungültige Frist im Planstand · Gewicht', openRule: 'Offene Fristregel · Gewicht' };
const cash = new Set(['volume', 'average', 'receivable', 'credit']);
const format = (field: string, value: number | null) => cash.has(field) ? euroCents(value) : number(value);
function panel(title: string, text = '') { const node = element('section', '', 'card ka-analysis'); node.append(element('h2', title)); if (text) node.append(element('p', text, 'small')); return node; }
function link(board: Board, label: string) { const a = element('a', label, 'button-link'); a.href = '#' + board; return a; }
function sortable(container: HTMLElement, headers: string[], rows: (string | number | null)[][], moneyColumns: number[] = [], groupCompare?: (a:(string|number|null)[], b:(string|number|null)[])=>number) {
  const draw = (data: typeof rows) => {
    table(container, headers, data.map(row => row.map((value, i) => value === null ? 'Keine Daten' : typeof value === 'number' ? (moneyColumns.includes(i) ? euroCents(value) : number(value)) : value)), 'Keine passende Population in dieser Auswahl.');
    const ths = container.querySelectorAll('th');
    ths.forEach((th, i) => { const button = element('button', headers[i], 'table-sort'); th.replaceChildren(button);
      button.addEventListener('click', () => { const ascending = th.getAttribute('aria-sort') !== 'ascending';
        const sorted = [...rows].sort((a, b) => { if(i===0&&groupCompare)return groupCompare(a,b)*(ascending?1:-1); const x = a[i], y = b[i]; return (x === null ? 1 : y === null ? -1 : typeof x === 'number' && typeof y === 'number' ? x - y : categoryCompare('auto', String(x), String(y))) * (ascending ? 1 : -1); });
        draw(sorted); container.querySelectorAll('th')[i].setAttribute('aria-sort', ascending ? 'ascending' : 'descending'); }); });
  }; draw(rows);
}
function valuesTable(title: string, rows: { label: string; values: Values; dims?:Record<string,string> }[], fields: string[]) {
  const box = panel(title), scroll = element('div', '', 'table-scroll');
  const data = rows.map(row => [row.label, ...fields.map(field => val(row.values, field))]);
  const dimensions = new Map(data.map((row,i)=>[row,rows[i].dims]));
  sortable(scroll, ['Gruppe', ...fields.map(field => fieldTitles[field] ?? field)], data, fields.flatMap((f, i) => cash.has(f) ? [i + 1] : []), (a,b)=>{const left=dimensions.get(a),right=dimensions.get(b);if(left&&right){for(const key of Object.keys(left)){const result=categoryCompare(key,left[key],right[key]);if(result)return result;}return 0;}return categoryCompare('auto',String(a[0]),String(b[0]));});
  box.append(scroll);
  if (allowExport) { const save = element('button', 'Angezeigte Werte speichern'); save.addEventListener('click', () => {
    const quote = (v: string) => '"' + (/^[=+@\-\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""') + '"';
    const data = [['Gruppe', ...fields.map(f => fieldTitles[f] ?? f)], ...rows.map(row => [row.label, ...fields.map(field => format(field, val(row.values, field)))])];
    download('EWD-KA-Auswahl-'+__KA_VERSION__+'.csv', '\uFEFF' + data.map(row => row.map(quote).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  }); box.append(save); }
  return box;
}
function chart(title: string, rows: { label: string; values: Values; from?: string }[], fields: string[], choose?: (index: number) => void, invoiceSeries = false) {
  const card = panel(title);
  if (!rows.length) { card.append(element('p', 'Keine vergleichbaren Daten vorhanden.')); return card; }
  const timeline = rows.some(row => row.from) || /Historie/.test(title), lines = /Latenztrend/.test(title);
  const annotation = (row: typeof rows[number]) => lines ? 'Gültige Latenzen: ' + number(row.values.validLag) + ' · >30 / >60 / >90 Tage: ' + number(val(row.values,'over30')) + ' / ' + number(val(row.values,'over60')) + ' / ' + number(val(row.values,'over90')) + ' · Fehlendes BIS / negative Latenz: ' + number(val(row.values,'invalidLag')) + ' / ' + number(val(row.values,'negativeLag')) : '';
  const plotted = rows.flatMap((row, i) => lines && i && row.from && rows[i - 1].from && Date.parse(row.from) - Date.parse(rows[i - 1].from!) > 7 * 86400000 ? [{ label: 'Unbeobachtete Wochen', values: fields.map(() => null), annotation: 'Kein beobachteter Wochenwert' }, { label: row.label, values: fields.map(field => val(row.values, field)), annotation: annotation(row) }] : [{ label: row.label, values: fields.map(field => val(row.values, field)), annotation: annotation(row) }]);
  card.append(groupChart(plotted, fields.map(field => [field, fieldTitles[field] ?? field]), fields.every(f => cash.has(f)) ? 'EUR' : lines ? 'Tage' : '', choose,
    { timeline, lines, annotations: plotted.map(row => row.annotation), ...(invoiceSeries ? { stacked: true, colors: fields.map(invoiceColor) } : {}) }));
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
  let days = board === 'backlog' || board === 'booking' ? source.observed : [...new Set(source.cells.filter(cell => ((cell.sums.count ?? 0) > 0 || (cell.sums.termination ?? 0) > 0) && (!query.origin || cell.origin === query.origin) && Object.entries(state.filters ?? {}).every(([key, values]) => !values.length || values.includes(cell.dims[key]))).map(cell => cell.date))].sort();
  if ((board === 'backlog' || board === 'booking') && state.grain !== 'day') days = [...new Map(days.map(day => [state.grain === 'week' ? week(day) : day.slice(0, 7), day])).values()];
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
    select('Bestandsfolge', [['day', 'Jeder beobachtete Stand'], ['week', 'Letzter Stand je ISO-Woche'], ['month', 'Letzter Stand je Monat']], state.grain, v => { state.grain = v; state.compare = ''; }, 'ka-grain');
    const previous = (state.grain === 'week' ? [...new Map(source.observed.map(day => [week(day), day])).values()] : source.observed).filter(day => current && day < current);
    if (state.compare && !previous.includes(state.compare)) state.compare = '';
    select('Vergleichsstichtag', [['', 'Vorheriger verfügbarer Stand'], ...previous.map(day => [day, date(day)] as [string, string])], state.compare, v => { state.compare = v; state.compareMode = v ? 'custom' : 'previous'; }, 'ka-compare');
  }
  if (board === 'output' && state.compareMode === 'previous') state.compareMode = 'week';
  select('Vergleichsart', (board === 'output' ? [['week','Abgeschlossene Kalenderwochen'],['month','Abgeschlossene Monate']] as [string,string][] : [['previous','Vorheriger tatsächlicher Stand'],['week','Vorwoche'],['month','Vormonat'],['custom','Früheren Stichtag wählen']] as [string,string][]), state.compareMode, v => { state.compareMode = v as ComparisonMode;state.outputPeriod=state.outputBefore=''; }, 'ka-compare-mode');

  if (board === 'forecast') select('Vergleichs-Planstand', [['', 'Vorheriger tatsächlicher Plan'], ...source.observed.filter(day => day < (state.origin ?? '')).map(day => [day, date(day)] as [string,string])], state.compare, v => { state.compare = v; state.compareMode = v ? 'custom' : 'previous'; }, 'ka-plan-compare');
  const dims = Object.keys(source.cells[0]?.dims ?? {});
  const filters = element('div', '', 'ka-multi-filters');
  for (const dimension of dims) {
    const optionQuery = board === 'backlog' || board === 'booking' ? { ...range(state), from: current, to: current } : range(state);
    const values = availableCube(source, optionQuery, dimension), selected = state.filters?.[dimension] ?? [];
    const valid = selected.filter(value => values.includes(value));
    if (valid.length !== selected.length) { state.filters![dimension] = valid; box.append(element('p', labels[dimension] + ': unpassende Werte wurden zurückgesetzt.', 'small')); }
    filters.append(multiSelect(dimension, labels[dimension], values, valid, values => { state.filters![dimension] = values; redraw(); }));
  }
  const metrics = board === 'output' ? ['count','contracts','volume','average','receivable','credit','mean','median','p90'] : board === 'forecast' ? ['count','weight','annual','monthly','single','termination'] : ['count','contracts','age',...(board === 'backlog' ? ['overdue','locked'] : ['errorStatus'])];
  if (!metrics.includes(state.metric)) state.metric = metrics[0];
  select('Messgröße der Gruppierung', metrics.map(field => [field, fieldTitles[field] ?? field]), state.metric, value => { state.metric = value; }, 'ka-measure');
  const groupOptions: [string, string][] = [['', 'Keine zweite Gruppe'], ...dims.map(d => [d, labels[d]] as [string, string])];
  if (!state.group[0] || !dims.includes(state.group[0])) state.group = dims.length ? [dims.includes('company') ? 'company' : 'sector'] : [];
  if (state.group[1] && !dims.includes(state.group[1])) state.group = state.group.slice(0, 1);
  select('Gruppierung 1', groupOptions.slice(1), state.group[0] ?? '', v => { state.group[0] = v; if (state.group[1] === v) state.group = [v]; }, 'ka-group-1');
  select('Gruppierung 2', groupOptions.filter(([d]) => d !== state.group[0]), state.group[1] ?? '', v => { state.group = v ? [state.group[0], v] : state.group.slice(0, 1); }, 'ka-group-2');
  const reset = element('button', 'Filter zurücksetzen'); reset.id = 'ka-reset'; reset.addEventListener('click', () => { delete states[board]; redraw(); }); row.append(reset);
  const summary = Object.entries(state.filters ?? {}).filter(([, values]) => values.length).map(([d, values]) => labels[d] + ': ' + values.map(v => categoryLabel(d, v)).join(', '));
  box.append(row, filters, element('p', summary.length ? summary.join(' | ') : 'Alle verfügbaren fachlichen Gruppen.', 'ka-selection'));
  const disclosure = element('details', '', 'card ka-filter-disclosure'); disclosure.id = 'ka-filter-panel'; disclosure.open = filtersOpen; disclosure.addEventListener('toggle', () => { if (disclosure.isConnected) filtersOpen = disclosure.open; });
  const active = Object.entries(state.filters??{}).filter(([,values])=>values.length);
  disclosure.append(element('summary', 'Filter und Gruppierung · ' + (active.length ? active.length + ' Merkmale / ' + active.reduce((sum,[,values])=>sum+values.length,0) + ' Werte ausgewählt' : 'alle verfügbaren Gruppen')), box);
  const wrapper = element('div', '', 'ka-filter-shell'), chips = element('div', '', 'selection-chips');
  for(const [dimension,values] of active) for(const value of values){const chip=element('span','','selection-chip'), remove=element('button','Entfernen');remove.type='button';remove.setAttribute('aria-label',labels[dimension]+': '+categoryLabel(dimension,value)+' entfernen');remove.addEventListener('click',()=>{state.filters![dimension]=values.filter(v=>v!==value);redraw();});chip.append(element('span',labels[dimension]+': '+categoryLabel(dimension,value)),remove);chips.append(chip);}
  const toolbar=element('div','','comparison-toolbar');for(const id of ['ka-compare-mode','ka-compare','ka-output-compare','ka-plan-compare']){const field=box.querySelector('#'+id);if(field?.parentElement)toolbar.append(field.parentElement);}wrapper.append(toolbar,disclosure,chips);return wrapper;
}
function timeGroups(source: SourceCube, query: Query, grain: string) {
  const dates = [...new Set(source.cells.filter(c => !query.origin || c.origin === query.origin).filter(c => ((c.sums.count ?? 0) > 0 || (c.sums.termination ?? 0) > 0)).map(c => c.date))].sort();
  const buckets = [...new Set(dates.filter(d => (!query.from || d >= query.from) && (!query.to || d <= query.to)).map(day => grain === 'week' ? week(day) : grain === 'year' ? day.slice(0, 4) + '-01-01' : day.slice(0, 7) + '-01'))];
  if (grain === 'month' && query.origin && source.horizons[query.origin]) { const bounds = source.horizons[query.origin]; for (let m = (query.from || bounds[0]).slice(0, 7); m <= (query.to || bounds[1]).slice(0, 7); m = shiftMonth(m, 1)) if (!buckets.includes(m + '-01')) buckets.push(m + '-01'); buckets.sort(); }
  return buckets.map(from => { const to = grain === 'week' ? plusDays(from, 6) : grain === 'year' ? from.slice(0, 4) + '-12-31' : plusDays(shiftMonth(from.slice(0, 7), 1) + '-01', -1);
    return { from, to, label: grain === 'week' ? isoWeek(from) : grain === 'year' ? from.slice(0, 4) : month(from.slice(0, 7), true), values: queryCube(source, { ...query, from: query.from && query.from > from ? query.from : from, to: query.to && query.to < to ? query.to : to }) }; });
}
function tiles(values: Values, fields: string[]) {
  const grid = element('div', '', 'ka-metrics');
  for (const field of fields) { const card = element('article', '', 'ka-metric'); card.dataset.measure = field;if(['net','percent'].includes(field))card.classList.add('neutral'); if (field === 'incoming') card.classList.add('adverse'); if (field === 'outgoing') card.classList.add('favorable'); card.append(element('span', fieldTitles[field] ?? field), element('strong', format(field, val(values, field)))); grid.append(card); }
  return grid;
}
function groupedAnalyses(source: SourceCube, query: Query, fields: string[], dimensions: string[], target: HTMLElement, before?:string,current?:string,mode:'pair'|'delta'='pair') {
  const details = element('details', '', 'card'); details.append(element('summary', 'Vertiefende Fachanalysen'));
  let mounted = false;
  details.addEventListener('toggle', () => { if (!details.open || mounted) return; mounted = true;
  for (const dimension of dimensions) if (source.cells.some(c => c.dims[dimension])) {
    const rows = groupCube(source, query, [dimension]);
    if(current){details.append(snapshotDimension(source,query,dimension,before,current,mode),valuesTable(labels[dimension]+' · aktueller Bestand',rows,fields));continue;}
    details.append(chart(fields.slice(0,2).map(field=>fieldTitles[field]??field).join(' und ') + ' nach ' + labels[dimension], rows, fields.slice(0, 2)), valuesTable(labels[dimension] + ' · vollständige Tabelle', rows, fields));
  }
  });
  target.append(details);
}
export function renderCube(release: Release, requested: string, container: HTMLElement) {
  activeRelease=release;activeBoard=requested;activeContainer=container;
  const cube = release.kpi?.cube; if (!cube) return false;
  allowExport = !release.pilot;
  document.body.classList.add('ka-population-view');
  const versions = document.querySelector('.version-tools');
  if (versions) { versions.append(byId('active'), byId('view-sources')); const summary = versions.querySelector('summary'); if (summary) summary.textContent = 'Datenversion ' + release.generation + ' · Versionen und Paketdatei'; }
  const board: Board = requested === 'ka' ? 'overview' : requested as Board;
  if (!Object.hasOwn(titles, board)) return false;
  helpContext('Freigabe ' + release.generation + ' · ' + (board in kinds ? kinds[board as keyof typeof kinds] : 'KA') + ' · ' + titles[board], release.kpi?.version === 1, cube.version < 4 || Object.values(cube.sources).some(s=>s.catalog&&s.catalog!==errorCatalogVersion));
  byId('title').textContent = titles[board]; byId('filters').hidden = true;
  const redraw = () => { const focus = (document.activeElement as HTMLElement | null)?.id; const open = [...document.querySelectorAll<HTMLDetailsElement>('.multi-filter[open]')].map(node => node.dataset.dimension); filtersOpen = (document.getElementById('ka-filter-panel') as HTMLDetailsElement | null)?.open ?? false; renderCube(release, requested, container); for (const node of container.querySelectorAll<HTMLDetailsElement>('.multi-filter')) node.open = open.includes(node.dataset.dimension); if (focus) document.getElementById(focus)?.focus({ preventScroll: true }); };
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
      if (source) box.append(operationalComparison(source, area, stateFor(area), area === 'forecast' ? { origin: source.observed.at(-1), from: source.observed.at(-1), to: source.observed.at(-1)!.slice(0,4) + '-12-31' } : {}, source.observed.at(-1)));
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
    container.append(frozenComparison(release), projections(release.frozen ?? [], report, '', '', false), link('backlog', 'Zum beobachteten Bestand'), link('forecast', 'Zur Terminplanung'));
    return true;
  }
  const kind = kinds[board], source = cube.sources[kind];
  if (!source) { container.append(panel(titles[board], 'Für diese Quelle liegt noch kein freigegebener Stand vor. Andere Fachboards sind unabhängig nutzbar.')); return true; }
  const state = stateFor(board); const filters = controls(source, board, state, redraw); container.append(filters);
  const query = range(state);
  if (query.from && query.to && query.from > query.to) { container.append(panel('Auswahl ohne gemeinsamen Zeitraum', 'Setzen Sie den Zeitfilter zurück.')); return true; }
  const snapshot = board === 'backlog' || board === 'booking';
  let selectedDates = source.observed.filter(d => (!query.from || d >= query.from) && (!query.to || d <= query.to));
  const weeklyDates = [...new Map(source.observed.map(day => [state.grain === 'month' ? day.slice(0, 7) : week(day), day])).values()];
  if (snapshot && state.grain !== 'day') selectedDates = selectedDates.filter(day => weeklyDates.includes(day));
  const unknownDates=new Set<string>();
  if(board==='backlog' && source.cells[0]?.dims.turnus){
    for(const c of source.cells)if(c.dims.turnus==='Altbestand ohne Turnus')unknownDates.add(c.date);
  }
  const restrict=!!query.filters?.turnus?.some(t=>!['Schlussrechnung','Altbestand ohne Turnus','Andere Rechnungsart'].includes(t));
  if(restrict)selectedDates=selectedDates.filter(day=>!unknownDates.has(day));
  const current = selectedDates.at(-1), originalBefore = current ? comparisonDay(source.observed, current, state.compareMode, state.compare) ?? undefined : undefined;
  const before=restrict&&originalBefore&&unknownDates.has(originalBefore)?undefined:originalBefore;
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
  const fields = board === 'output' ? ['count', 'contracts', 'volume', 'receivable', 'credit', 'average', 'mean', 'median'] : board === 'backlog' ? ['count', 'contracts', 'overdue', 'locked'] : board === 'booking' ? ['count', 'errorStatus', 'contracts'] : ['count', 'weight', 'activeWeight', 'termination', 'invalidRule'];
  if (source.coverage) container.append(element('p', (source.coverage.baseDates.length || source.coverage.legacyBaseDates.length ? 'BASE-Stichtag: ' + [...source.coverage.baseDates, ...source.coverage.legacyBaseDates].sort().map(date).join(', ') : 'Kein bestätigter BASE-Stand') + ' · Umfang und Datumsbereiche unter Datenqualität. Keine unbelegte Vollständigkeitszusage.', 'small'));
  const mainTiles=tiles(values,fields);const countTitle=mainTiles.querySelector('[data-measure=count] span');if(countTitle)countTitle.textContent=board==='output'?'Gebuchte Rechnungen':board==='backlog'?'Überfällige Abrechnungsaufträge':board==='booking'?'Nicht gebuchte Rechnungen':'Reguläre Abrechnungstermine';container.append(mainTiles);
  if(board==='backlog'){
    if(source.cells[0]?.dims.turnus){
      const parts=groupCube(source,population,['turnus']);
      const grid=element('div','','ka-metrics');
      for(const part of parts){
        const card=element('article','','ka-metric');
        card.append(element('span',part.dims.turnus),element('strong',format('count',val(part.values,'count'))),element('small',format('contracts',val(part.values,'contracts'))+(part.values.contracts===1?' Vertrag':' Verträge')));
        grid.append(card);
      }
      container.append(element('h2','Aufträge nach Abrechnungsturnus'),grid,element('p','Vertraglicher Turnus laut Export. Verträge können in mehreren Gruppen vorkommen. Altbestand ohne Turnus bleibt offen.','small'));
    }else container.append(element('p','Diese ältere Freigabe enthält keine Turnusaufteilung.'));
  }
  if(restrict&&originalBefore&&!before)container.append(panel('Kein Turnusvergleich','Der frühere Stand hat keine Turnusspalte. Er bleibt aus der gefilterten Historie ausgeschlossen.'));
  else container.append(operationalComparison(source, board, state, query, current));
  const charts = element('div', '', 'ka-chart-grid'); container.append(charts);
  const groups = groupCube(source, population, state.group);
  const groupFields = board === 'output' ? ['count', 'contracts', 'volume', 'receivable', 'credit', 'mean', 'median', 'p90'] : board === 'forecast' ? ['count', 'weight', 'annual', 'monthly', 'single', 'termination'] : board === 'backlog' ? ['count', 'contracts', 'overdue', 'age', 'locked'] : ['count', 'contracts', 'errorStatus', 'age'];
  if (board === 'output') {
    const weeks = timeGroups(source, query, 'week'), months = timeGroups(source, query, 'month');
    charts.append(chart('Rechnungsoutput je Kalenderwoche', weeks, ['count'], i => { state.week = weeks[i].from; state.year = state.month = state.day = ''; redraw(); }), chart('Rechnungsoutput je Monat', months, ['count'], i => { state.month = months[i].from.slice(0, 7); state.year = state.week = state.day = ''; redraw(); }), chart('Latenztrend je KW', weeks, ['mean', 'median', 'p90']));
    const rows = latencyClasses(source,query).map(row=>({label:row.label,values:{...values,count:row.count}}));
    charts.append(chart('Verteilung der Abrechnungslatenz', rows, ['count']));
    const companies = groupCube(source, population, ['company']);
    charts.append(chart('Forderungs- und Guthabenvolumen je Gesellschaft (€)', companies, ['receivable', 'credit']), chart('Anzahl Forderungs- und Guthabenrechnungen je Gesellschaft', companies, ['receivableCount', 'creditCount']));
    container.append(latencyAnalysis(source,query,state.grain==='month'?'month':'week',()=>{state.grain=state.grain==='month'?'week':'month';redraw();}),valuesTable('Kumulative Ausreißer · überlappende Detailwerte', weeks, ['count', 'validLag', 'mean', 'median', 'p90', 'over30', 'over60', 'over90', 'invalidLag', 'negativeLag']), valuesTable('Gesellschaften', companies, groupFields), valuesTable('Vertragsversionen', groupCube(source, population, ['version']), groupFields));
    container.append(element('p', number(source.future) + ' vordatierte Rechnungen außerhalb der Output-Population.', 'small'));
    groupedAnalyses(source, population, groupFields, ['invoice', 'classification', 'sector'], container);
  } else if (snapshot) {
    const historyCounts = countsByDate(source, query);
    const series = selectedDates.map(day => ({ from: day, label: date(day), values: { ...values, count: historyCounts.get(day) ?? 0 } }));
    charts.append(chart('Beobachtete Bestandshistorie · Lücken sind keine Nullstände', series, ['count']));
    if (board === 'backlog') {
      if(source.cells[0]?.dims.turnus)charts.append(chart('Aufträge nach Turnus · aktueller Stand',groupCube(source,population,['turnus']),['count']));
      for (const dim of ['age','overdue','plan']) charts.append(invoiceBreakdown(source,population,dim,before,current,state.dimensionMode??'pair'));
      const kinds = query.filters?.invoice?.length ? query.filters.invoice : availableCube(source, { ...query, from: '', to: current }, 'invoice');
      const historyTypes = countsByDateDimension(source, query, 'invoice');
      const typed = selectedDates.map(day => ({ label: date(day), values: { ...values, ...Object.fromEntries(kinds.map(kind => [kind, historyTypes.get(kind)?.get(day) ?? 0])) }, from: day }));
      charts.append(chart('Bestandsentwicklung nach Rechnungsart', typed, kinds, undefined, true));
    }
    if(board==='booking') charts.append(snapshotDimension(source,query,'status',before,current!,state.dimensionMode??'pair'),snapshotDimension(source,query,'age',before,current!,state.dimensionMode??'pair'));
    const mode=element('button',(state.dimensionMode==='delta'?'Vorbestand und aktuellen Bestand':'Nettoveränderung')+' in Dimensionsdiagrammen anzeigen');mode.id='ka-dimension-mode';mode.addEventListener('click',()=>{state.dimensionMode=state.dimensionMode==='delta'?'pair':'delta';redraw();});container.append(mode);
    for(const dim of ['company','sector','version','invoice',...(board==='backlog'?['lock']:[])])charts.append(snapshotDimension(source,query,dim,before,current!,state.dimensionMode??'pair'));
    container.append(errorRanking(source, population, before, current, board));
    container.append(element('p', 'Vergleichsquelle ' + pairedKind + ': ' + (evidenceSources[pairedKind]?.observed.includes(current ?? '') ? date(current) : 'kein gemeinsamer Snapshot') + ' · KA_001-Buchungsindizien: ' + (invoiceAsOf ? 'bekannt bis ' + date(invoiceAsOf) : 'keine bis zu diesem Snapshot bekannte Quelle') + '. Fehlende Vergleichsquellen sind keine Nullstände.', 'small'));
    if(board==='booking'){const evidence=panel('Abrechnungsfortschritt und Bearbeitungsbedarf','Die Indikatoren können sich überschneiden. Fehlender Nachweis bedeutet nicht, dass keine Rechnung existiert.');evidence.append(valuesTable('Quellenübergreifende Indikatoren · nicht addieren',[{label:'Ausgewählte Population',values}],['bookingOverlap','invoiceEvidence','sourceComparable']),link('backlog','Zu Aufträgen und historischer Entwicklung'));container.append(evidence);}
    if (current && before) {
      const moves = movementCube(source, query, before, current)!;
      const p = percentChange(moves.before, moves.after);
      const highlights = tiles({ ...values, ...moves, percent: p } as Values, ['before','after','incoming','outgoing','net','percent','errorChanges','statusChanges']);
      highlights.classList.add('movement-highlights'); highlights.querySelector('[data-measure=net]')?.classList.add(moves.net > 0 ? 'adverse' : moves.net < 0 ? 'favorable' : 'neutral');
      const forecastQuery=forecastFilter(source,query);const mixedForecast=Boolean(forecastQuery&&(queryCube(source,{...forecastQuery,from:before,to:before}).count||queryCube(source,{...forecastQuery,from:current,to:current}).count));
      // One prominent balance; technical changes are available deliberately below.
      const compact=tiles({...values,...moves,percent:p} as Values,['before','incoming','outgoing','after','net','percent']);compact.querySelector('[data-measure=net]')?.classList.remove('neutral');compact.querySelector('[data-measure=net]')?.classList.add(moves.net>0?'adverse':moves.net<0?'favorable':'neutral');if(mixedForecast){compact.querySelectorAll('.adverse,.favorable').forEach(n=>{n.classList.remove('adverse','favorable');n.classList.add('neutral');});compact.append(element('p','Gesamtbestand einschließlich Prognoserechnungen: neutral. Operativen Rückstand nach Buchungsstatus bewerten.','small'));}container.append(compact);
      if (board === 'backlog') {
        const invoiceKinds = query.filters?.invoice?.length ? query.filters.invoice : availableCube(source, { ...query, from: '', to: current }, 'invoice');
        const changes = invoiceKinds.map(kind => ({ kind, movement: movementCube(source, { ...query, filters: { ...query.filters, invoice: [kind] } }, before, current)! }));
        charts.append(chart('Zu- und Abgänge nach Rechnungsart · Vorzeichen zeigt Richtung', ['Zugänge zur Auswahl','Abgänge aus Auswahl'].map((label,i)=>({label,values:{...values,...Object.fromEntries(changes.map(item=>[item.kind,i ? -item.movement.outgoing : item.movement.incoming]))}})),invoiceKinds,undefined,true));
        container.append(element('p','In Rechnungsartdiagrammen bedeutet Grün Turnusrechnung und Orange Schlussrechnung. In der getrennten Bestandsbewertung bedeutet Rot Zunahme und Grün Rückgang; Abgänge sind kein Erledigungsbeweis.','small'));
      }
      const bridge = panel('Bestandsbilanz · Vorbestand + Zugänge − Abgänge = Bestand'); bridge.append(waterfallChart({ date: current, values: { retained: moves.retained, outgoing: moves.outgoing, incoming: moves.incoming, stock: moves.after } }, { source: board === 'backlog' ? 'backlog' : 'booking', version: 1, unit: 'Objekte', period: 'stock', measure: 'stock', reducer: 'latest', fields: [['stock','Bestand']], note: 'Keine Erledigungsbehauptung' }, kind,mixedForecast)!); container.append(bridge);
      const card = panel('Bestandsbewegungen', 'Entfallen bedeutet nicht erledigt. Ein Wechsel in eine Filtergruppe ist kein neuer Quellschlüssel.');
      const rows = ['incoming','outgoing','retained'].map(key=>[({'incoming':'Neu im Bestand · einschließlich Wechsel in Auswahl','outgoing':'Aus Bestand entfallen · einschließlich Wechsel aus Auswahl','retained':'Weiterhin im Bestand'} as Record<string,string>)[key],moves[key as keyof typeof moves]]);
      const technicalRows = Object.entries(moves).map(([key, n]) => [({ before: 'Vorbestand', after: 'Aktueller Bestand', incoming: 'Zugänge zur Auswahl', outgoing: 'Abgänge aus Auswahl', retained: 'Verblieben', newIds: 'Neue Quellschlüssel im Vergleich', reentry: 'Wiederkehrer', newOnly: 'Erstmals beobachtet', removedIds: 'Entfallene Quellschlüssel', filterIn: 'Wechsel in Filtergruppe', filterOut: 'Wechsel aus Filtergruppe', net: 'Nettoentwicklung', rawTextChanges: 'Rohtextänderungen · kein Codewechselbeweis', errorChanges: 'Fehlerwechsel', statusChanges: 'Statuswechsel' } as Record<string, string>)[key], n]);
      const scroll = element('div', '', 'table-scroll'); sortable(scroll, ['Bewegung', 'Anzahl'], rows); card.append(scroll);const details=element('details');details.append(element('summary','Erstbeobachtung, Wiederkehr, Quell- und Gruppenwechsel'));const detailTable=element('div','','table-scroll');sortable(detailTable,['Detailanalyse · nicht addieren','Anzahl'],technicalRows);details.append(detailTable);card.append(details);container.append(card);
    } else container.append(panel('Bestandsbewegungen', 'Für einen Vergleich werden zwei tatsächlich beobachtete Stichtage benötigt.'));
    if (board === 'booking' && current && before) {
      const status = panel('Buchungsstatus · Änderungen derselben Rechnung'); const scroll = element('div', '', 'table-scroll');
      const statuses = [...new Set([...groupCube(source, { ...query, from: before, to: before }, ['status']), ...groupCube(source, population, ['status'])].map(row => row.dims.status))];
      sortable(scroll, ['Status','Vorbestand','Aktueller Bestand','Saldo','Veränderung %','Neu hinzugekommen','Entfallen','Wechsel hinein','Wechsel hinaus'],statuses.map(label=>{const m=movementCube(source,{...query,filters:{...query.filters,status:[label]}},before,current)!;return[label,m.before,m.after,m.net,percentChange(m.before,m.after),m.newIds,m.removedIds,m.filterIn,m.filterOut];}));colorDeltaTable(scroll,3);
      status.append(scroll); container.append(status);
    }
    if (board === 'backlog' && current) {
      const life = panel('Abrechnungsfortschritt und Bearbeitungsbedarf', 'Historisch beobachtete Aufträge, zeitlich passende Rechnung und ungeklärter Wegfall. Ein Buchungsindiz ist keine pauschale Erledigungsaussage. Gruppen sind nicht additiv.');
      const tableBox = element('div', '', 'table-scroll');
      const months = groupCube(source, { ...query, from: '', to: current }, ['plan']);
      const rows = months.map(row => { const result = lifecycleCube(source, { ...query, filters: { ...query.filters, plan: [row.dims.plan] } }, current)!; return [row.label, result.ever, result.open, invoiceAsOf ? result.withEvidence : null, result.disappearedUnknown, invoiceAsOf ? result.openWithEvidence : null]; });
      sortable(tableBox, ['Planmonat', 'Historisch beobachtet', 'Noch offen', 'Buchungsindiz', 'Ungeklärt entfallen', 'Offen und Rechnung'], rows); life.append(tableBox,valuesTable('Aktuelle quellenübergreifende Indikatoren · überlappend',[{label:'Offene Aufträge',values}],['bookingOverlap','invoiceEvidence','sourceComparable'])); container.append(life);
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
    groupedAnalyses(source, population, groupFields, board === 'backlog' ? ['overdue', 'age', 'error', 'company', 'sector', 'version', 'invoice', 'planYear', 'plan', 'lock'] : ['status', 'error', 'age', 'company', 'sector', 'version', 'invoice'], container,before,current,state.dimensionMode??'pair');
  } else {
    const months = timeGroups(source, query, 'month'), weeks = timeGroups(source, query, 'week');
    const next = source.cells.filter(c => c.origin === state.origin && c.date > state.origin! && c.sums.count && Object.entries(query.filters ?? {}).every(([d, v]) => !v.length || v.includes(c.dims[d]))).map(c => c.date).sort().find(d => (!query.from || d >= query.from) && (!query.to || d <= query.to));
    const peak = (rows: typeof months) => [...rows].sort((a, b) => b.values.count - a.values.count)[0];
    container.insertBefore(element('p', 'Nächste tatsächliche Fälligkeit nach Planstichtag: ' + date(next) + ' · Peak-Monat ' + (peak(months)?.label ?? 'Keine Daten') + ' · Peak-KW ' + (peak(weeks)?.label ?? 'Keine Daten'), 'source-line'), charts);
    charts.append(chart('Termine nach Monat · jährliche und monatliche Fristen', months, ['annual', 'monthly', 'single']), chart('Schlussrechnungspotenzial nach Monat · separat', months, ['termination']), chart('Schlussrechnungspotenzial nach ISO-Woche', weeks, ['termination']));
    container.append(valuesTable('Geplante Vertragsenden / Schlussrechnungspotenzial', months, ['termination']));
    container.append(valuesTable('Monatsplanung', months, groupFields), valuesTable('Wochenplanung · ISO-Wochenjahr', weeks, groupFields), link('projection', 'Bestandsprognose öffnen'));
    groupedAnalyses(source, query, groupFields, ['sector', 'version', 'meter', 'flavor', 'frequency', 'rule'], container);
  }
  const measureTitle = state.metric === 'count' ? ({ output:'Rechnungsanzahl', backlog:'Überfällige Abrechnungsaufträge', booking:'Nicht gebuchte Rechnungen', forecast:'Reguläre Abrechnungstermine' } as Record<string,string>)[board] : fieldTitles[state.metric] ?? state.metric;
  if(snapshot&&current&&state.metric==='count') {
    const earlier=before?groupCube(source,{...query,from:before,to:before},state.group):[];
    const merged=[...new Map([...groups,...earlier].map(g=>[JSON.stringify(g.dims),g])).values()].sort((a,b)=>{for(const d of state.group){const n=categoryCompare(d,a.dims[d],b.dims[d]);if(n)return n;}return 0;});
    const mode=state.dimensionMode??'pair',fq=forecastFilter(source,query),forecast=Object.hasOwn(source.cells[0]?.dims??{},'status');
    const projectedBefore=fq&&before?groupCube(source,{...fq,from:before,to:before},state.group):[],projectedNow=fq?groupCube(source,{...fq,from:current,to:current},state.group):[];
    const box=panel(measureTitle+' nach '+state.group.map(d=>labels[d]).join(' und '),date(before)+' → '+date(current));
    const rows=merged.map(g=>{const key=JSON.stringify(g.dims),a=before?earlier.find(x=>JSON.stringify(x.dims)===key)?.values.count??0:null,b=groups.find(x=>JSON.stringify(x.dims)===key)?.values.count??0,p=(projectedNow.find(x=>JSON.stringify(x.dims)===key)?.values.count??0)-(projectedBefore.find(x=>JSON.stringify(x.dims)===key)?.values.count??0),op=a===null?null:b-a-p;return{label:g.label,values:mode==='delta'?[op===null?null:Math.max(0,op),op===null?null:Math.min(0,op),...(forecast?[before?p:null]:[])]:[a,b]};});
    const fields:[string,string][]=mode==='delta'?[['increase','Operativer Zuwachs'],['decrease','Operativer Rückgang'],...(forecast?[['forecast','Prognoserechnungen · neutral'] as [string,string]]:[])]:[['before','Vorbestand'],['current','Aktueller Bestand']];
    if(mode==='delta'&&!before)box.append(element('p','Kein beobachteter Vergleichsstand. Keine Nullveränderung unterstellt.'));else box.append(groupChart(rows,fields,'Anzahl',i=>{state.filters={...state.filters,...Object.fromEntries(Object.entries(merged[i].dims).map(([d,v])=>[d,[v]]))};redraw();},mode==='delta'?{stacked:true,colors:['#bb3526','#44751b',...(forecast?['#80756f']:[])]}:{colors:['#b9c1bc','#68776f']}));charts.append(box);
  } else charts.append(chart(measureTitle + ' nach ' + state.group.map(dim => labels[dim]).join(' und '), groups, [state.metric], i => { state.filters = { ...state.filters, ...Object.fromEntries(Object.entries(groups[i].dims).map(([d, v]) => [d, [v]])) }; redraw(); }));
  container.append(valuesTable('Gruppierung: ' + state.group.map(d => labels[d]).join(' und '), groups, groupFields));
  const quality = element('details', '', 'card ka-quality'); quality.append(element('summary', 'Datenqualität und Berechnungsdefinitionen'));
  if (source.coverage) quality.append(element('p', publicCoverageText(source.coverage)));
  quality.append(element('p', 'Fachprofil ' + cube.profile + '. Eindeutige Verträge werden über gezählte Mitgliedschaftsmuster ermittelt. Median und P90 entstehen aus der gemeinsamen Latenzverteilung, nicht durch Addition von Teilwerten. Fehlende Beobachtungen sind keine Nullstände.'));
  if (board === 'output') quality.append(element('p', 'Rechnungsvolumen = SUMME GESAMTRECHNUNG; Durchschnitt über gültige Gesamtbeträge einschließlich Null. Forderung = −SUMME RESTBETRAG bei Forderung; Guthaben = SUMME RESTBETRAG bei Guthaben. Unerwartete Vorzeichen bleiben signiert enthalten. Kein aktueller Inkassobestand.'), valuesTable('Betragsabdeckung und Qualität', [{ label: 'Auswahl', values }], ['volumeCount', 'receivableCount', 'creditCount', 'receivableValid', 'creditValid', 'missingTotal', 'missingRest', 'unexpectedSign', 'unclassified', 'invalidLag', 'negativeLag']));
  if (board === 'forecast' && source.planning !== 1) quality.append(element('p','Diese historische Freigabe enthält noch keine getrennten aktiven Gewichte oder Schlussrechnungspotenziale. Fehlende neue Maße werden als Keine Daten angezeigt, nicht als Null. Eine ausdrückliche Neuberechnung mit 0.4.9 erstellt einen neuen Datenstand; die alte Freigabe bleibt unverändert.'));
  if (board === 'forecast') quality.append(element('p', 'Planstichtag und Zieltermine sind getrennt. 31.12.4999 ist ein offenes Ende im endlichen Horizont. Unendlich ist ungültig. FIX und SA folgen derselben Datumsregel; Monatsende ist monatlich. Schlussrechnungspotenzial aus endlichen Enden wird separat und ohne Ersetzungsregel ausgewiesen.'), valuesTable('Fristqualität', groupCube(source, { origin: state.origin, filters: query.filters }, ['rule']), ['invalidRule', 'openRule', 'count', 'weight']));
  quality.append(element('p', 'Quellenübergreifende Nachweise und gespeicherte Modelle behalten ihre eigenen Zeitbezüge. Original-IDs und nicht freigegebene Fehlertexte bleiben im privaten Administrationsbereich.'));
  container.append(quality);
  const registry = element('a', 'Gespeichertes Widget-Layout und Modellnachweise', 'button-link'); registry.href = '#registry-' + board; container.append(registry);
  return true;
}

export function resetCubeState() { for (const board of Object.keys(states) as Board[]) delete states[board]; filtersOpen = false; }

function operationalComparison(source: SourceCube, board: Board, state: State, query: Query, current?: string) {
  const box = panel('Operativer Vergleich', 'Verglichen werden tatsächliche Beobachtungen bzw. gleiche Kalender-/Zielzeiträume. Fehlende Stände sind keine Nullwerte.');
  if (board === 'backlog' || board === 'booking') {
    if (!current) { box.append(element('p', 'Keine Beobachtung in der Auswahl.')); return box; }
    const result = snapshotComparison(source, query, current, state.compareMode, state.compare);
    if (!result.movement) box.append(element('p', 'Für ' + (state.compareMode === 'week' ? 'die Vorwoche' : state.compareMode === 'month' ? 'den Vormonat' : 'den gewählten Vergleich') + ' fehlt ein tatsächlich beobachteter Stand. Wählen Sie ausdrücklich einen verfügbaren früheren Stand.'));
    else { const m = result.movement; box.append(element('p', date(result.before) + ' → ' + date(current) + ' · Abstand ' + number((Date.parse(current) - Date.parse(result.before!)) / 86400000) + ' Tage'), tiles({ ...queryCube(source, query), ...m, percent: result.percent } as Values, ['before','after','net','percent'])); }
    box.append(element('p', 'Bestandsabgang ist kein Erledigungsbeweis. Fehlende oder beschränkte BASE-Abdeckung bleibt im Quellnachweis sichtbar.', 'small')); return box;
  }
  if (board === 'output') {
    const grain=state.compareMode==='month'?'month':'week',cutoff=source.observed.at(-1)!;box.querySelector('h2')!.textContent='Rechnungsleistung im Periodenvergleich';
    const toolbar=element('div','','comparison-toolbar');const selectPeriod=(name:string,selected:string,set:(v:string)=>void,id:string,previous=false)=>{const label=element('label',name),control=element('select');control.id=id;const starts=[...new Set(source.cells.map(c=>grain==='week'?week(c.date):c.date.slice(0,7)+'-01'))].filter(from=>periodEnd(from,grain)<=cutoff||state.partial).sort().reverse();const standard=completedPeriod(cutoff,grain);if(!starts.includes(standard))starts.unshift(standard);options(control,[['',previous?'Direkt vorherige Kalenderperiode':'Letzte abgeschlossene Kalenderperiode'],...starts.map(d=>[d,(grain==='week'?isoWeek(d):month(d.slice(0,7),true))+' · '+date(d)+'–'+date(periodEnd(d,grain))] as [string,string])],selected);control.addEventListener('change',()=>{set(control.value);renderCube(activeRelease!,activeBoard!,activeContainer!);});label.append(control);toolbar.append(label);};
    selectPeriod('Berichtsperiode',state.outputPeriod??'',v=>state.outputPeriod=v,'output-period');selectPeriod('Vergleichsperiode',state.outputBefore??'',v=>state.outputBefore=v,'output-before',true);const partialLabel=element('label','Teilperioden ausdrücklich zulassen'),partial=element('input');partial.type='checkbox';partial.id='output-partial';partial.checked=Boolean(state.partial);partial.addEventListener('change',()=>{state.partial=partial.checked;renderCube(activeRelease!,activeBoard!,activeContainer!);});partialLabel.append(partial);toolbar.append(partialLabel);box.append(toolbar,element('p','Die Kalenderperioden hier ersetzen für diesen Vergleich die Zeitfilter oben. Alle fachlichen Merkmale gelten unverändert für beide Perioden.','small'));
    const result=invoicePeriods(source,query,grain,state.outputPeriod,state.outputBefore,state.partial);
    if(!result){box.append(element('p','Keine gültige abgeschlossene Vergleichsperiode. Teilperioden nur ausdrücklich zulassen; der Vergleich muss vor der Berichtsperiode liegen.'));return box;}
    box.append(element('p',date(result.from)+'–'+date(result.to)+' gegenüber '+date(result.beforeFrom)+'–'+date(result.beforeTo)+' · aktuell bekannt bis '+date(result.cutoff)+' · '+(result.partial?'ausdrücklich gewählte Teilperiode':'abgeschlossene Kalenderperioden')),element('p',result.coverage,'small'),valuesTable('Rechnungsleistung · gelieferte bekannte Rechnungen',[{label:'Vorperiode',values:result.previous},{label:'Berichtsperiode',values:result.current}],['count','contracts','volume','average','mean','median','p90']));
    const changes=element('div','','table-scroll');sortable(changes,['Kennzahl','Absolute Veränderung','Veränderung %'],result.changes.map(r=>[fieldTitles[r.field]??r.field,r.net===null?null:cash.has(r.field)?euroCents(r.net):r.net,r.percent]));box.append(changes,chart('Gebuchte Rechnungen im Kalendervergleich',[{label:'Vorperiode',values:result.previous},{label:'Berichtsperiode',values:result.current}],['count']),chart('Rechnungsvolumen im Kalendervergleich',[{label:'Vorperiode',values:result.previous},{label:'Berichtsperiode',values:result.current}],['volume']));return box;
  }
  if (board === 'forecast') {
    const origin = query.origin ?? source.observed.at(-1)!; const result = planComparison(source, query, origin, state.compareMode, state.compare);
    if (!result) box.append(element('p', 'Kein gültiger früherer Planstand mit gemeinsamem Zielzeitraum vorhanden.'));
    else { box.append(element('p', 'Planstände ' + date(result.before) + ' / ' + date(result.current) + ' · gleicher Zielzeitraum ' + date(result.from) + '–' + date(result.to)), valuesTable('Planstandsvergleich · gewichtete Aggregate', [{ label: 'Vorheriger Plan', values: result.previous }, { label: 'Aktueller Plan', values: result.now }], ['count','weight','annual','monthly','single','termination']), tiles({ ...result.now, net: result.now.count - result.previous.count, percent: result.percent } as Values, ['net','percent']));
      const scroll = element('div','','table-scroll'); sortable(scroll, ['Gewichtetes Maß','Zuwachs in Terminzellen','Rückgang in Terminzellen','Netto'], result.changes.map(row=>[fieldTitles[row.metric]??row.metric,row.increase,row.decrease,row.net])); box.append(scroll);
    }
    box.append(element('p', 'Gewichtete Gruppen und Termine, keine individuellen Vertragszugänge/-abgänge. Schlussrechnungspotenzial bleibt separat. Keine Addition von Planständen. Prozent bei Vorwert 0 ist nicht definiert.', 'small')); return box;
  }
  return box;
}
function colorDeltaTable(container:HTMLElement,column:number){for(const row of container.querySelectorAll('tbody tr')){const cell=row.children[column] as HTMLElement|undefined;if(cell){const value=Number((cell.textContent??'').replace(/\./g,'').replace(',','.'));cell.style.color=deltaColor(Number.isFinite(value)?value:null,row.children[0]?.textContent??'');}}}
function snapshotDimension(source:SourceCube,query:Query,dimension:string,before:string|undefined,current:string,mode:'pair'|'delta') {
 const rows=dimensionComparison(source,query,dimension,before,current).sort((a,b)=>categoryCompare(dimension,a.label,b.label));const box=panel((mode==='delta'?'Veränderung':'Vorbestand und aktueller Bestand')+' nach '+labels[dimension],date(before)+' → '+date(current));
 if(mode==='delta'&&!before){box.append(element('p','Kein beobachteter Vergleichsstand.'));return box;}
 const forecast=Object.hasOwn(source.cells[0]?.dims??{},'status');
 const deltaFields:[string,string][]=[['increase','Operativer Zuwachs'],['decrease','Operativer Rückgang'],...(forecast?[['forecast','Prognoserechnungen · neutral'] as [string,string]]:[])];
 const colors=['#bb3526','#44751b',...(forecast?['#80756f']:[])];
 box.append(groupChart(rows.map(r=>({label:categoryLabel(dimension,r.label),values:mode==='delta'?[Math.max(0,r.operationalNet??0),Math.min(0,r.operationalNet??0),...(forecast?[r.forecastNet]:[])]:[r.before,r.current]})),mode==='delta'?deltaFields:[['before','Vorbestand'],['current','Aktueller Bestand']],'Anzahl',undefined,mode==='delta'?{stacked:true,colors}:{colors:['#b9c1bc','#68776f']}));
 const tableBox=element('div','','table-scroll');sortable(tableBox,[labels[dimension],'Vorbestand','Aktueller Bestand','Saldo',...(forecast?['Operativer Saldo','Prognosesaldo · neutral']:[])],rows.map(r=>[categoryLabel(dimension,r.label),r.before,r.current,r.net,...(forecast?[r.operationalNet,r.forecastNet]:[])]));colorDeltaTable(tableBox,3);tableBox.querySelectorAll('tbody tr').forEach((row,i)=>{if(rows[i].forecastNet)(row.children[3] as HTMLElement).style.color=deltaColor(0);});box.append(tableBox);return box;
}
function invoiceBreakdown(source:SourceCube,query:Query,dimension:string,before?:string,current?:string,mode:'pair'|'delta'='pair') {
 const categories=query.filters?.invoice?.length?query.filters.invoice:availableCube(source,{...query,from:'',to:current},'invoice');
 const previous=before?groupCube(source,{...query,from:before,to:before},[dimension]):[],now=groupCube(source,query,[dimension]);
 const keys=[...new Set([...now,...previous].map(r=>r.dims[dimension]))].sort((a,b)=>dimension==='plan'?(a==='Unbekannt'?1:b==='Unbekannt'?-1:-categoryCompare(dimension,a,b)):categoryCompare(dimension,a,b));
 const fields=before&&mode==='pair'?categories.flatMap(kind=>[kind+' · vorher',kind+' · aktuell']):categories;
 const rows=keys.map(value=>{const count=(kind:string,day?:string)=>day?queryCube(source,{...query,from:day,to:day,filters:{...query.filters,[dimension]:[value],invoice:[kind]}}).count:null;const values=fields.map((_,i)=>before&&mode==='pair'?count(categories[Math.floor(i/2)],i%2?current:before):mode==='delta'?(count(categories[i],current)??0)-(count(categories[i],before)??0):count(categories[i],current));return {label:categoryLabel(dimension,value),values};});
 const title=dimension==='age'?'Alter seit Abrechnungsdatum nach Rechnungsart':dimension==='overdue'?'Tage seit Fristüberschreitung nach Rechnungsart':'Planmonat nach Rechnungsart · neuester zuerst';
 const box=panel(title,dimension==='age'?'Snapshot-Stichtag minus Abrechnungsdatum.':dimension==='overdue'?'Snapshot-Stichtag minus Überfällig Am; keine feste Differenz zum Auftragsalter.':'Unbekannte Werte separat am Ende.');box.append(groupChart(rows,fields.map(f=>[f,mode==='delta'?f+' · Saldo':f]),'Anzahl',undefined,{stacked:!before||mode!=='pair',colors:fields.map((f,i)=>invoiceColor(f.split(' · ')[0])+(before&&mode==='pair'&&i%2===0?'88':'')),...(mode==='delta'?{valueColors:rows.map(r=>r.values.map((v,i)=>deltaColor(v,categories[i])))}:{})}));const scroll=element('div','','table-scroll');sortable(scroll,[labels[dimension],...fields],rows.map(r=>[r.label,...r.values]));box.append(scroll);return box;
}
function latencyAnalysis(source:SourceCube,query:Query,grain:'week'|'month',toggle:()=>void){
 const box=panel('Latenzklassen · disjunkte Wochen-/Monatsübersicht','Jede gültige Latenz gehört genau einer Klasse an. Anteile beziehen sich auf alle gültigen Latenzen. Fehlend und negativ separat.'),button=element('button',grain==='week'?'Monate anzeigen':'Kalenderwochen anzeigen');button.addEventListener('click',toggle);box.append(button);
 const periods=timeGroups(source,query,grain),rows=periods.map(p=>({p,classes:latencyClasses(source,{...query,from:p.from,to:p.to})}));box.append(groupChart(rows.map(r=>({label:r.p.label,values:r.classes.map(c=>c.count)})),['0–30 Tage','31–60 Tage','61–90 Tage','Über 90 Tage'].map(f=>[f,f]),'Anzahl',undefined,{timeline:true,stacked:true}));
 const scroll=element('div','','table-scroll');sortable(scroll,['Zeitraum','Klasse','Anzahl','Anteil % an gültigen','Gesamt','Gültig','BIS fehlt','Negative Latenz','Ø Tage','Median Tage','P90 Tage'],rows.flatMap(r=>r.classes.map(c=>[r.p.label,c.label,c.count,c.share,r.p.values.count,r.p.values.validLag,val(r.p.values,'invalidLag'),val(r.p.values,'negativeLag'),r.p.values.mean,r.p.values.median,r.p.values.p90])));box.append(scroll);return box;
}
function errorRanking(source:SourceCube,query:Query,before:string|undefined,current:string|undefined,board:Board) {
 const box=panel('Fehlergruppen · Bestand und Bewegung','Fehlergruppen überlappen. Gesamtbestand und betroffene Verträge sind Vereinigungsmengen, keine Gruppensummen.');if(!current)return box;
 const rows=dimensionComparison(source,query,'error',before,current).sort((a,b)=>b.current-a.current),scroll=element('div','','table-scroll');
 const details=element('div');const open=(label:string)=>{details.replaceChildren();const head=element('h3','Detailanalyse: '+label),close=element('button','Detailanalyse schließen');close.addEventListener('click',()=>details.replaceChildren());details.append(head,close);for(const dim of ['company','sector','version'])details.append(snapshotDimension(source,{...query,filters:{...query.filters,error:[label]}},dim,before,current,'pair'));};
 table(scroll,['Fehlergruppe','Vorbestand','Aktueller Bestand','Saldo','Zugänge','Abgänge','Betroffene Verträge',board==='backlog'?'Ø Fristüberschreitung · Tage':'Ø Alter seit Anlage · Tage'],rows.map(row=>{const q={...query,filters:{...query.filters,error:[row.label]}},v=queryCube(source,q),m=before?movementCube(source,q,before,current):null;return[row.label,number(row.before),number(row.current),number(row.net),number(m?.incoming??null),number(m?.outgoing??null),number(v.contracts),number(board==='backlog'?v.overdue:v.age)];}),'Keine Fehlergruppen.');
 scroll.querySelectorAll('tbody tr').forEach((row,i)=>{const cell=row.children[0];if(cell){const button=element('button',rows[i].label,'table-sort');button.addEventListener('click',()=>open(rows[i].label));cell.replaceChildren(button);}});colorDeltaTable(scroll,3);scroll.querySelectorAll('tbody tr').forEach((row,i)=>{if(rows[i].forecastNet)(row.children[3] as HTMLElement).style.color=deltaColor(0);});box.append(scroll,details);
 const stock=panel('Aktueller Bestand nach Fehlergruppe');stock.append(groupChart(rows.map(r=>({label:r.label,values:[r.current]})),[['count','Aktueller Bestand']],'Anzahl',i=>open(rows[i].label),{colors:['#4084c5']}));box.append(stock);
 if(before){const change=panel('Veränderung der Fehlergruppen zum Vergleichsstichtag','Operativer Saldo und Prognoserechnungen getrennt. Gemischter Gesamtsaldo in der Tabelle neutral; Gruppen nicht addieren.');const forecasting=board==='booking';change.append(groupChart(rows.map(r=>({label:r.label,values:[Math.max(0,r.operationalNet??0),Math.min(0,r.operationalNet??0),...(forecasting?[r.forecastNet]:[])]})),[['increase','Operativer Zuwachs'],['decrease','Operativer Rückgang'],...(forecasting?[['forecast','Prognoserechnungen · neutral'] as [string,string]]:[])],'Anzahl',i=>open(rows[i].label),{stacked:true,colors:['#bb3526','#44751b',...(forecasting?['#80756f']:[])]}));box.append(change);}return box;
}

function frozenComparison(release: Release) {
 const box=panel('Gespeicherte Prognosen vergleichen','Nur gleiche Zielwoche und gleicher Modelltyp; abweichende Zu-/Abgangsannahmen werden ausdrücklich als nicht kompatibel zurückgestellt. Fehlendes Ist ist kein Nullwert.');
 const items=release.frozen??[], before=items.at(-1);
 let current: typeof before;
 try { const asOf = release.weekly?.cutoff ?? release.rows.at(-1)!.date; current = release.kpi ? freezeProjection(release.kpi,asOf) : undefined; } catch { current=undefined; }
 if(!current||!before){box.append(element('p','Eine gespeicherte Vorprognose und ein aktuell berechenbares kompatibles Modell werden benötigt.'));return box;}
 const currentSteps=[...current.scenario.map(row=>({...row,kind:'Manuelles Szenario'})), ...(current.empirical?[{...current.empirical,kind:'Beobachteter Ein-Wochen-Ausblick'}]:[])], previousSteps=[...before.scenario.map(row=>({...row,kind:'Manuelles Szenario'})), ...(before.empirical?[{...before.empirical,kind:'Beobachteter Ein-Wochen-Ausblick'}]:[])];
 const rows=currentSteps.flatMap(now=>{const old=previousSteps.find(r=>r.day===now.day&&r.kind===now.kind);if(!old)return[];const compatible=before.model===current.model&&old.arrivals===now.arrivals&&old.departures===now.departures;
 const source=release.kpi?.cube?.sources.KA_003, observed=source?.observed.filter(day=>week(day)===now.day).at(-1), actual=source&&observed?queryCube(source,{from:observed,to:observed}).count:null;
 return [[now.kind+' · '+isoWeek(now.day),date(before.asOf),date(current.asOf),compatible?old.stock:null,compatible?now.stock:null,compatible?now.stock-old.stock:null,actual,compatible&&actual!==null?actual-now.stock:null,compatible?'Gleiche gespeicherte Annahmen':'Geänderte Annahmen · kein direkter Vergleich']];});
 const scroll=element('div','','table-scroll');sortable(scroll,['Zielwoche','Voriger Modellstand','Aktueller Modellstand','Vorige Prognose','Aktuelle Prognose','Prognoseänderung','Erfasstes Ist','Ist minus Prognose','Vergleichbarkeit'],rows);box.append(scroll);return box;
}

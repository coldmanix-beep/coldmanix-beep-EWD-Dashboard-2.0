import { renderGrid, renderWidget } from './kpi-view';
import { sections, standardLayouts, type Section } from './widget-config';
import { fail, type FileReader } from '../contracts';
import { asReader, directoryPicker, readText, roleFile, roleText } from '../files';
import { byId, element, options, status, userError } from '../ui';
import { boards, widgets } from './boards';
import { openPackage, releases, type Release } from './publication';
import { date, time } from '../locale';
import { dateField } from './date-field';
import { overview, preview, quality, tiles } from './visuals';

let reader: FileReader | undefined;
let current: Release | undefined;
let busy = false;
const select = byId<HTMLSelectElement>('versions');
const from = dateField('from', 'date'), to = dateField('to', 'date');

for (const item of boards) {
  const link = element('a', item.label);
  link.href = '#' + item.id;
  byId('boards').append(link);
}
function render() {
  const code = location.hash.slice(1);
  const reportSection = current?.kpi && Object.hasOwn(sections, code) ? code as Section : undefined;
  const board = boards.find(item => '#' + item.id === location.hash) ?? boards[0];
  for (const link of byId('boards').querySelectorAll('a')) {
    if (link.hash === (reportSection ? '#' + reportSection : '#' + board.id)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('title').textContent = reportSection ? sections[reportSection] : board.label;
  const container = byId('board');
  byId('filters').hidden = !current || !board.widgets.length;
  if (!board.widgets.length) { container.replaceChildren(element('p', 'Dieses Fachboard ist für eine spätere Ausbaustufe vorgesehen.', 'card')); return; }
  if (!current) { container.replaceChildren(element('p', 'Nach dem Öffnen einer Freigabe erscheinen hier die geprüften Testwerte.', 'card')); return; }
  const start = from.value(), end = to.value();
  if (start === null || end === null || start && end && start > end) {
    byId('filter-note').textContent = 'Geben Sie einen gültigen Zeitraum im Format TT.MM.JJJJ ein.';
    container.replaceChildren(element('p', 'Die Ansicht wartet auf einen gültigen Zeitraum.', 'card'));
    return;
  }
  if (current.kpi && reportSection) {
    byId('filter-note').textContent = 'Der Zeitraum gilt für die Zeitachse der Kennzahl. Bestandskacheln zeigen den letzten Stand bis zum Enddatum. ' +
      'Gruppenfilter sind in der privaten KA_003-Vorschau verfügbar.';
    const grid = renderGrid(current.design?.boards[reportSection] ?? standardLayouts[reportSection], current.kpi, start, end);
    const supplementary = { overview: 'KA-Q-JOIN', forecast: 'KA-Q-LAG', backlog: 'KA-Q-ALTER' };
    const quality = reportSection in supplementary ? supplementary[reportSection as keyof typeof supplementary] : undefined;
    container.replaceChildren(grid, ...(quality ? [renderWidget(quality, current.kpi, start, end)] : []));
    return;
  }
  const visible = current.rows.filter(row => (!start || row.date >= start) && (!end || row.date <= end));
  byId('filter-note').textContent = start || end ? 'Zeitraum ' + (start ? date(start) : 'ab Beginn') + ' bis ' + (end ? date(end) : 'zuletzt') :
    'Alle freigegebenen Ausführungsdaten.';
  if (!visible.length) { container.replaceChildren(element('p', 'Für diesen Zeitraum liegen keine erfassten Stände vor.', 'card')); return; }
  const grid = element('div', '', 'grid columns-12');
  for (const widget of board.widgets) {
    const span = widget === 'overview' ? current.layout === 'wide' ? 'span-12' : 'span-8' :
      widget === 'preview' ? 'span-12' : current.layout === 'wide' ? 'span-12' : 'span-4';
    const card = element('section', '', 'card widget ' + span);
    card.dataset.widget = widget;
    card.append(element('h2', widgets[widget]));
    if (widget === 'overview') overview(card, visible);
    if (widget === 'quality') quality(card, visible);
    if (widget === 'preview') preview(card, visible, current.month);
    grid.append(card);
  }
  container.replaceChildren(tiles(visible.at(-1)!), grid);
}

function show(release: Release) {
  current = release;
  byId('boards').querySelectorAll('[data-report-section]').forEach(node => node.remove());
  if (release.kpi) for (const [id, label] of Object.entries(sections)) {
    const link = element('a', label);
    link.href = '#' + id;
    link.dataset.reportSection = id;
    byId('boards').append(link);
  }
  byId('active').textContent = 'Geöffnet: Version ' + release.generation + ' · Daten bis ' + date(release.rows.at(-1)!.date) +
    ' · Freigegeben ' + time(release.at) + (release.design ? ' · Layout ' + release.design.revision : '') + (release.rollbackOf ? ' · Rückfall auf einen früheren Stand' : '');
  render();
}

function fill(result: Awaited<ReturnType<typeof releases>>) {
  options(select, result.versions.map(release => [release.id, 'Version ' + release.generation]), current?.id ?? '');
}
function notices(scan: Awaited<ReturnType<typeof releases>>) {
  return (scan.rejected ? ' Beschädigte Versionen wurden übersprungen.' : '') +
    (scan.conflict ? ' Die Versionsnummern sind widersprüchlich.' : '');
}
function bind(id: string, operation: () => Promise<string>, event = 'click') {
  byId(id).addEventListener(event, async () => {
    if (busy) return;
    busy = true;
    const controls = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('button,input,select')];
    controls.forEach(control => { control.disabled = true; });
    status('Freigaben werden geprüft …');
    try { status(await operation()); }
    catch (error) { status(userError(error) + (current ? ' Die geöffnete Version bleibt sichtbar.' : ''), true); }
    finally {
      controls.forEach(control => { control.disabled = false; });
      byId<HTMLButtonElement>('refresh').disabled = !reader;
      select.disabled = !reader || !select.options.length;
      byId<HTMLButtonElement>('switch').disabled = select.disabled;
      busy = false;
    }
  });
}
bind('folder', async () => {
  const folder = asReader(await directoryPicker('read'), 8 * 1024 * 1024);
  if (!(await folder.names()).includes(roleFile) || await folder.read(roleFile) !== roleText('results')) {
    return fail('Wählen Sie den freigegebenen Ergebnisordner. Der private Datenordner darf nicht geöffnet werden.');
  }
  const scan = await releases(folder);
  reader = folder;
  if (!current && !scan.conflict && scan.versions[0]) show(scan.versions[0]);
  fill(scan);
  return (scan.versions.length ? 'Freigaben geprüft.' : 'Noch keine gültige KA-Freigabe gefunden.') + notices(scan);
});
bind('refresh', async () => {
  const scan = await releases(reader!);
  fill(scan);
  return 'Versionsliste aktualisiert. Die geöffnete Version bleibt sichtbar.' + notices(scan);
});
bind('switch', async () => {
  const id = select.value;
  const scan = await releases(reader!);
  const chosen = scan.versions.find(release => release.id === id);
  fill(scan);
  if (!chosen || scan.conflict) return fail('Die gewählte Version ist nicht eindeutig verfügbar.' + notices(scan));
  show(chosen);
  return 'Gewählte Version angezeigt.';
});
bind('package', async () => {
  const input = byId<HTMLInputElement>('package');
  const file = input.files?.[0];
  input.value = '';
  if (!file) return 'Keine Datei ausgewählt.';
  show(await openPackage(await readText(file, 8 * 1024 * 1024)));
  return 'Geprüftes Ergebnispaket geöffnet.';
}, 'change');

window.addEventListener('hashchange', render);
function renderDates() {
  const values = [byId<HTMLInputElement>('from').value, byId<HTMLInputElement>('to').value].join('/');
  if (values === renderedDates) return;
  renderedDates = values;
  render();
}
let renderedDates = '/';
for (const id of ['from', 'to']) {
  byId(id).addEventListener('input', renderDates);
  byId(id).addEventListener('change', renderDates);
}
byId('reset-filters').addEventListener('click', () => { from.set(''); to.set(''); renderDates(); });
render();

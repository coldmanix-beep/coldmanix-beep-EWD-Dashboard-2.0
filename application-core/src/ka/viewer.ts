import { fail, type FileReader } from '../contracts';
import { asReader, directoryPicker, readText, roleFile, roleText } from '../files';
import { byId, element, number, options, status, table, userError } from '../ui';
import { boards, widgets } from './boards';
import { openPackage, releases, type Release, type PublicRow } from './publication';

let reader: FileReader | undefined;
let current: Release | undefined;
let busy = false;
const select = byId<HTMLSelectElement>('versions');
const from = byId<HTMLInputElement>('from'), to = byId<HTMLInputElement>('to');
const types = ['KA_001', 'KA_003', 'KA_005', 'KA_006'] as const;

for (const item of boards) {
  const link = element('a', item.label);
  link.href = '#' + item.id;
  byId('boards').append(link);
}
const fmt = (value: string | null | undefined) => value ?? 'Keine Daten';

function charts(rows: PublicRow[]) {
  const group = element('div', '', 'grid');
  for (const kind of types) {
    const card = element('div', '', 'card');
    card.append(element('h3', kind));
    const max = Math.max(1, ...rows.map(row => row.totals[kind] ?? 0));
    for (const row of rows.slice(-8)) {
      const value = row.totals[kind];
      const label = element('p', row.date + ' · ' + number(value), 'small');
      if (value !== null) {
        const bar = element('span', '', 'bar');
        bar.style.width = (value / max * 100) + '%';
        bar.setAttribute('aria-hidden', 'true');
        label.append(bar);
      }
      card.append(label);
    }
    group.append(card);
  }
  return group;
}

function render() {
  const board = boards.find(item => '#' + item.id === location.hash) ?? boards[0];
  for (const link of byId('boards').querySelectorAll('a')) {
    if (link.hash === '#' + board.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('title').textContent = board.label;
  const container = byId('board');
  byId('filters').hidden = !current || !board.widgets.length;
  if (!board.widgets.length) { container.replaceChildren(element('p', 'Dieses Fachboard ist für eine spätere Ausbaustufe vorgesehen.', 'card')); return; }
  if (!current) { container.replaceChildren(element('p', 'Nach dem Öffnen einer Freigabe erscheinen hier die geprüften Testwerte.', 'card')); return; }
  const visible = current.rows.filter(row => (!from.value || row.date >= from.value) && (!to.value || row.date <= to.value));
  if (!visible.length) { container.replaceChildren(element('p', 'Für diesen Zeitraum liegen keine erfassten Stände vor.', 'card')); return; }
  const grid = element('div', '', 'grid' + (current.layout === 'wide' ? ' wide' : ''));
  for (const widget of board.widgets) {
    const card = element('section', '', 'card' + (widget === 'overview' ? ' wide-card' : ''));
    card.dataset.widget = widget;
    card.append(element('h2', widgets[widget]));
    const scroll = element('div', '', 'table-scroll');
    if (widget === 'overview') {
      card.append(element('p', 'Die Balken zeigen bis zu acht der jüngsten gefilterten Stände. Die Tabelle enthält alle Stände des Zeitraums.', 'small'));
      card.append(charts(visible));
      table(scroll, ['Ausgeführt am', ...types, 'Rechnungen im Stand'], visible.map(row =>
        [row.date, ...types.map(kind => number(row.totals[kind])), number(row.deltaStock)]), '');
    } else if (widget === 'quality') {
      card.append(element('p', 'Zuordnungen zeigen Übereinstimmungen. Ein fehlender Auftrag ist kein Erfolgsnachweis.', 'small'));
      table(scroll, ['Ausgeführt am', '003 → 001', '003 → 006', 'Mehrfache Rechnungen', 'Vertrag abweichend', 'Altersabweichungen'],
        visible.map(row => [row.date, number(row.matched001), number(row.matched006), number(row.multi),
          number(row.contractConflicts), number(row.ageChecks)]), '');
    } else {
      card.append(element('p', 'Vorschau für ' + current.month + ' · Fachliche Randfälle bleiben separat.', 'small'));
      table(scroll, ['Ausgeführt am', 'Verträge gewichtet', 'Vorschau', 'Unendlich (Zeilen / Gewicht)', 'Offen (Zeilen / Gewicht)'],
        visible.map(row => [row.date, fmt(row.forecast?.weight), fmt(row.forecast?.regular),
          row.forecast ? row.forecast.infiniteRows + ' / ' + row.forecast.infinite : 'Keine Daten',
          row.forecast ? row.forecast.openRows + ' / ' + row.forecast.open : 'Keine Daten']), '');
    }
    card.append(scroll);
    grid.append(card);
  }
  container.replaceChildren(grid);
}

function show(release: Release) {
  current = release;
  byId('active').textContent = 'Geöffnet: Version ' + release.generation + ' · Daten bis ' + release.rows.at(-1)!.date +
    (release.rollbackOf ? ' · Rückfall auf einen früheren Stand' : '');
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
from.addEventListener('change', render);
to.addEventListener('change', render);
render();

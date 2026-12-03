import { date as displayDate, time } from './locale';
import { boards, widgets } from './boards';
import { companies, sectors, fail, type FileReader, type Filter, type VerifiedRelease } from './contracts';
import { readResultsFolder, readText } from './files';
import { filteredSeries } from './kpi';
import { openPackage, scanReleases } from './release';
import { renderWidgets } from './charts';
import { byId, element, options, status, userError } from './ui';

let folder: FileReader | undefined;
let current: VerifiedRelease | undefined;
let busy = false;
const getSelect = (id: string) => byId<HTMLSelectElement>(id);
const getButton = (id: string) => byId<HTMLButtonElement>(id);
const filterIds = ['from', 'to', 'company', 'sector'] as const;
const filterState = (): Filter => Object.fromEntries(filterIds.map(id => [id, getSelect(id).value])) as Filter;

for (const board of boards) {
  const link = element('a', board.title);
  link.href = '#' + board.id;
  byId('boards').append(link);
}
const all: [string, string] = ['', 'Alle'];
options(getSelect('company'), [all, ...companies.map((x): [string, string] => [x, x])]);
options(getSelect('sector'), [all, ...sectors.map((x): [string, string] => [x, x])]);

function render() {
  const board = boards.find(item => '#' + item.id === location.hash) ?? boards[0];
  for (const link of byId('boards').querySelectorAll('a')) link.toggleAttribute('aria-current', link.hash === '#' + board.id);
  byId('board-title').textContent = board.title;
  byId('filters').hidden = !current || !board.widgets.length;
  if (!board.widgets.length) {
    byId('board').replaceChildren(element('p', 'Für dieses Fachboard sind noch keine Anzeigen vorgesehen.', 'card'));
  } else if (!current) {
    byId('board').replaceChildren(element('p', 'Nach dem Öffnen einer freigegebenen Version erscheinen hier die Testkennzahlen.', 'card'));
  } else {
    const series = filteredSeries(current.partitions, filterState());
    if (!series.length || series.every(point => point.stock === null)) {
      byId('board').replaceChildren(element('p', 'Für diese Auswahl liegen keine Testdaten vor. Ändern Sie den Zeitraum oder die übrigen Filter.', 'card'));
      return;
    }
    renderWidgets(byId('board'), board.widgets.map(id => widgets.find(widget => widget.id === id)!), series, current.manifest.layout);
  }
}

function show(release: VerifiedRelease) {
  current = release;
  const dates: [string, string][] = [all, ...release.partitions.map(({ date }): [string, string] => [date, displayDate(date)])];
  options(getSelect('from'), dates);
  options(getSelect('to'), dates);
  const last = release.partitions.at(-1)!.date;
  const { manifest } = release;
  byId('data-state').textContent = 'Geöffnet: Version ' + manifest.generation + ' · Daten bis ' + displayDate(last) +
    (manifest.rollbackOf ? ' · Rückfall auf einen früheren Datenstand' : '');
  render();
}

function warnings(scan: Awaited<ReturnType<typeof scanReleases>>) {
  return (scan.rejected ? ' ' + scan.rejected + ' beschädigte Version(en) wurden ausgelassen.' : '') +
    (scan.staged ? ' ' + scan.staged + ' unvollständige Freigabe(n) wurden ausgelassen.' : '') +
    (scan.conflicted ? ' Es gibt widersprüchliche Versionsnummern. Melden Sie dies der Administration.' : '');
}
function fillVersions(scan: Awaited<ReturnType<typeof scanReleases>>) {
  options(getSelect('version'), scan.valid.map(({ manifest }): [string, string] => [manifest.id,
    'Version ' + manifest.generation + ' · ' + time(manifest.created) + ' · ' + manifest.id.slice(0, 6)]),
  current?.manifest.id);
}

function bind(id: string, operation: () => Promise<void>, event = 'click') {
  byId(id).addEventListener(event, async () => {
    if (busy) return;
    busy = true;
    const controls = [...document.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>('button,input,select')];
    for (const control of controls) control.disabled = true;
    status('Freigaben werden geprüft …');
    try { await operation(); }
    catch (error) { status(userError(error) + (current ? ' Die geöffnete Version bleibt sichtbar.' : ''), true); }
    finally {
      busy = false;
      for (const control of controls) control.disabled = false;
      getButton('refresh-results').disabled = !folder;
      getSelect('version').disabled = !folder || !getSelect('version').options.length;
      getButton('switch-version').disabled = getSelect('version').disabled;
    }
  });
}

bind('open-results', async () => {
  const selected = await readResultsFolder();
  const scan = await scanReleases(selected);
  folder = selected;
  fillVersions(scan);
  if (!current && !scan.conflicted && scan.valid[0]) show(scan.valid[0]);
  status((current ? 'Freigaben geprüft. Zum Wechsel wählen Sie eine Version.' :
    'Es wurde keine eindeutige Freigabe geöffnet.') + warnings(scan), scan.conflicted || !scan.valid.length);
});
bind('refresh-results', async () => {
  const scan = await scanReleases(folder!);
  fillVersions(scan);
  status('Versionsliste aktualisiert. Die geöffnete Ansicht wurde nicht gewechselt.' + warnings(scan), scan.conflicted);
});
bind('switch-version', async () => {
  const id = getSelect('version').value;
  const scan = await scanReleases(folder!);
  const chosen = scan.valid.find(item => item.manifest.id === id);
  fillVersions(scan);
  if (!chosen) fail('Die gewählte Version ist nicht intakt oder fehlt.' + warnings(scan));
  if (scan.valid.filter(item => item.manifest.generation === chosen.manifest.generation).length > 1) {
    fail('Die gewählte Versionsnummer ist nicht eindeutig.' + warnings(scan));
  }
  show(chosen);
  status('Gewählte Version ist geöffnet.' + warnings(scan));
});
bind('open-package', async () => {
  const input = byId<HTMLInputElement>('open-package');
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  show(await openPackage(await readText(file, 8 * 1024 * 1024)));
  status('Das geprüfte Ergebnispaket ist geöffnet.');
}, 'change');

for (const id of filterIds) getSelect(id).addEventListener('change', render);
window.addEventListener('hashchange', render);
render();

import { fail, type FileReader } from '../contracts';
import { date, number, time } from '../locale';
import { element, options, smartTable as table } from '../ui';
import { multiSelect } from '../ka/multi-select';
import { comparisonDay, dimensionValues, group, movements, population, registerPeriods, type Query } from './query';
import { compatibleDimensions, type Source } from './model';
import { lwBoards, lwKpis, lwWidgets, overviewBindings } from './registry';
import { readSlices, type SlicedSource } from './sliced-history';

const labels: Record<string, string> = {
  sector: 'Sparte', status: 'Prozessstatus', processGroup: 'Prozessgruppe', process: 'Prozess',
  outcome: 'Fachliches Ergebnis', format: 'Prüfident', communication: 'Kommunikation', step: 'Prozessschritt',
  category: 'Kategorie', reason: 'Transaktionsgrund', reply: 'Antwortstatus', sender: 'Absender',
  recipient: 'Empfänger', senderRole: 'Absenderrolle', recipientRole: 'Empfängerrolle', weekday: 'Wochentag',
  day: 'Tag', week: 'Woche', month: 'Monat', workGroup: 'Arbeitsgruppe',
};

const groupLimit = 20_000;
const countPopulation = (source: Source, q: Query) => population(source, 'LW_003', q)
  .reduce((sum, item) => sum + item.count, 0);

type Period = ReturnType<typeof registerPeriods>;
function mergePeriod(prior: Period, piece: Period): Period {
  if (!prior || !piece) return prior ?? piece;
  const before = prior.before + piece.before, current = prior.current + piece.current;
  return { ...prior, before, current, net: current - before, percent: before ? (current - before) / before * 100 : null };
}

async function summarize(folder: FileReader, index: SlicedSource, q: Query, detailed: boolean,
    dimensions: string[], alive: () => boolean) {
  const values = new Map<string, Set<string>>();
  const groups = new Map<string, Map<string, { before: number; now: number }>>();
  const dimensionsForGroups = detailed ? [...new Set([...dimensions, 'week', 'month'])] : [];
  let count = 0, prior = 0, statusChanges = 0, priorStatusChanges = 0, compared = false, comparedPrior = false;
  let classified = false;
  let period: ReturnType<typeof registerPeriods> = null, previousWeek: ReturnType<typeof registerPeriods> = null;
  for await (const source of readSlices(folder, index)) {
    if (!alive()) return;
    const before = q.before ? { ...q, asOf: q.before, before: undefined } : undefined;
    const current = population(source, 'LW_003', q);
    count += current.reduce((sum, item) => sum + item.count, 0);
    if (!classified) classified = current.some(item => item.state.dims.outcome?.some(value => value !== 'ungeklärt'));
    if (before) prior += countPopulation(source, before);
    const changes = movements(source, 'LW_003', q);
    if (changes) { compared = true; statusChanges += changes.status; }
    const earlierChanges = before && movements(source, 'LW_003', before);
    if (earlierChanges) { comparedPrior = true; priorStatusChanges += earlierChanges.status; }
    period = mergePeriod(period, registerPeriods(source, 'LW_003', q, 'week'));
    if (before) previousWeek = mergePeriod(previousWeek, registerPeriods(source, 'LW_003', before, 'week'));
    if (detailed) for (const { state } of population(source, 'LW_003', { asOf: q.asOf })) {
      for (const dimension of dimensions) {
        let options = values.get(dimension);
        if (!options) { options = new Set(); values.set(dimension, options); }
        for (const option of dimensionValues(state, dimension)) options.add(option);
        if (options.size > groupLimit) fail('Ein Fachfilter überschreitet das Anzeige-Budget. Grenzen Sie den Quellstand fachlich ein.');
      }
    }
    for (const dimension of dimensionsForGroups) {
      let buckets = groups.get(dimension);
      if (!buckets) { buckets = new Map(); groups.set(dimension, buckets); }
      const totals = (filter: Query, column: 'now' | 'before') => {
        for (const item of group(source, 'LW_003', filter, dimension)) {
          const key = item.labels[0];
          let amount = buckets.get(key);
          if (!amount) { amount = { now: 0, before: 0 }; buckets.set(key, amount); }
          amount[column] += item.count;
          if (buckets.size > groupLimit) fail('Eine Gruppierung überschreitet das Anzeige-Budget. Grenzen Sie die Auswahl ein.');
        }
      };
      totals(q, 'now');
      if (before) totals(before, 'before');
    }
    // Yield to navigation even when the file reader resolves immediately.
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
  return { count, prior, statusChanges: compared ? statusChanges : null, priorStatusChanges: comparedPrior ? priorStatusChanges : null,
    classified, period, previousWeek, groups, values };
}

export function renderSlicedLw(folder: FileReader, index: SlicedSource, host: HTMLElement, overview: boolean) {
  if (index.source !== 'LW_003') return;
  const source = index.metadata;
  const latest = source.observed.at(-1)!;
  const query: Query = { asOf: latest, before: comparisonDay(source as Source, latest), filters: {} };
  const fullDimensions = compatibleDimensions('LW_003').filter(dimension => labels[dimension] !== undefined);
  const primaryDimensions = lwKpis.filter(kpi => kpi.source === 'LW_003' && kpi.method.startsWith('group:'))
    .map(kpi => kpi.method.slice(6));
  const controls = element('div', '', 'filters');
  const status = element('p');
  status.setAttribute('role', 'status');
  const output = element('div');
  host.replaceChildren(element('h2', lwBoards.find(board => board.source === 'LW_003')!.label),
    element('p', 'Letzter belegter Kenntnisstand: ' + time(source.provenance?.knownAt) + ' · Quelle ' +
      date(source.provenance?.nominalDates.at(-1)) + ' · Vollständigkeit des Registers nicht bestätigt.'),
    controls, status, output);

  let generation = 0;
  async function draw() {
    const currentGeneration = ++generation;
    const alive = () => currentGeneration === generation && host.isConnected;
    status.textContent = 'Geprüfte Ergebnisabschnitte auswerten …';
    output.replaceChildren();
    try {
      const result = await summarize(folder, index, { ...query, filters: { ...query.filters } }, !overview, fullDimensions, alive);
      if (!result || !alive()) return;
      status.textContent = '';
      if (!overview) {
        const dates = element('label', 'Quellstand');
        const pick = element('select');
        options(pick, source.observed.map(day => [day, date(day)]), query.asOf);
        pick.addEventListener('change', () => {
          query.asOf = pick.value;
          query.before = comparisonDay(source as Source, pick.value);
          void draw();
        });
        dates.append(pick);
        const comparison = element('label', 'Vergleichsstand'), previous = element('select');
        options(previous, [['', 'Kein Vergleich'], ...source.observed.filter(day => day < query.asOf!).map(day => [day, date(day)] as [string,string])], query.before);
        previous.addEventListener('change', () => { query.before = previous.value || undefined; void draw(); });
        comparison.append(previous);
        controls.replaceChildren(dates, comparison);
        for (const bound of ['from', 'to'] as const) {
          const label = element('label', bound === 'from' ? 'Ereignis ab' : 'Ereignis bis');
          const input = element('input');
          input.type = 'date';
          input.value = query[bound] ?? '';
          input.addEventListener('change', () => { query[bound] = input.value || undefined; void draw(); });
          label.append(input);
          controls.append(label);
        }
        const filter = element('details');
        filter.append(element('summary', 'Fachfilter öffnen'));
        for (const dimension of fullDimensions) {
          filter.append(multiSelect('lw-slice-' + dimension, labels[dimension], [...result.values.get(dimension) ?? []].sort(),
            query.filters?.[dimension] ?? [], selected => { query.filters = { ...query.filters, [dimension]: selected }; void draw(); }));
        }
        controls.append(filter);
      }

      const definitions = lwKpis.filter(kpi => kpi.source === 'LW_003' && (!overview || overviewBindings.LW_003.includes(kpi.id)));
      for (const kpi of definitions) {
        const box = element('section', '', 'card');
        box.dataset.widget = lwWidgets.find(widget => widget.kpi === kpi.id)!.id;
        box.dataset.binding = kpi.id;
        box.dataset.source = kpi.source;
        box.append(element('h3', kpi.label), element('p', kpi.definition));
        const method = kpi.method;
        if (method === 'unavailable' || method === 'group:outcome' && !result.classified) {
          box.append(element('p', 'Nicht verfügbar · ' + (method === 'unavailable' ? 'Kapazitätsrechnung zurückgestellt' : 'Fachliche Zuordnung nicht bestätigt')));
        } else if (method.startsWith('group:')) {
          const dimension = method.slice(6);
          const data = [...result.groups.get(dimension) ?? []].sort(([a],[b]) => a.localeCompare(b, 'de', { numeric: true }));
          const rows = data.map(([label, amount]) => [label, query.before ? number(amount.before) : '—', number(amount.now)]);
          table(box, [labels[dimension], 'Vorher', 'Aktuell'], rows, 'Keine passenden Vorgänge.');
          if (dimension === 'day' && primaryDimensions.includes(dimension)) for (const grain of ['week','month']) {
            const members = [...result.groups.get(grain) ?? []].sort(([a],[b]) => a.localeCompare(b));
            const detail = element('details');
            detail.append(element('summary', labels[grain]));
            table(detail, [labels[grain], 'Vorher', 'Aktuell'], members.map(([label, amount]) =>
              [label, query.before ? number(amount.before) : '—', number(amount.now)]), 'Keine passenden Vorgänge.');
            box.append(detail);
          }
        } else {
          const value = method === 'count' ? result.count : method === 'status' ? result.statusChanges : result.period?.net ?? null;
          const previous = !query.before ? null : method === 'count' ? result.prior : method === 'status' ?
            result.priorStatusChanges : result.previousWeek?.net ?? null;
          table(box, ['Vorher', 'Aktuell', 'Änderung'], [[number(previous), number(value),
            previous !== null && value !== null ? number(value - previous) : 'Nicht verfügbar']], 'Keine Auswertung verfügbar.');
        }
        output.append(box);
      }
      if (overview) {
        const link = element('a', 'Bereich öffnen');
        link.href = '#lw-003';
        output.append(link);
      }
    } catch (error) {
      if (alive()) status.textContent = error instanceof Error ? error.message : 'Die Ergebnisabschnitte konnten nicht geprüft werden.';
    }
  }
  // The host is attached by the parent renderer before the first block arrives.
  void draw();
}

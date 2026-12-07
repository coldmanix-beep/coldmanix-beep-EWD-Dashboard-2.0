import { privacyReason } from './public-contract';
import type { FileReader } from '../contracts';
import { date, number, time } from '../locale';
import { element, options, smartTable as table } from '../ui';
import { groupChart } from '../ka/charts';
import { multiSelect } from '../ka/multi-select';
import { comparisonDay, dimensionValues, group, population, type Query } from './query';
import { compatibleDimensions, type Source } from './model';
import { lwBoards, lwKpis, lwWidgets, overviewBindings } from './registry';
import { sliceKpis } from './sliced-kpis';
import { readSlices, type SlicedSource } from './sliced-history';

const labels: Record<string, string> = {
  sector: 'Sparte', status: 'Prozessstatus', processGroup: 'Prozessgruppe', process: 'Prozess',
  outcome: 'Fachliches Ergebnis', format: 'Prüfident', communication: 'Kommunikation', step: 'Prozessschritt',
  category: 'Kategorie', reason: 'Transaktionsgrund', reply: 'Antwortstatus', sender: 'Absender',
  recipient: 'Empfänger', senderRole: 'Absenderrolle', recipientRole: 'Empfängerrolle', weekday: 'Wochentag',
  day: 'Tag', week: 'Woche', month: 'Monat', workGroup: 'Arbeitsgruppe',
};

const groupLimit = 20_000;
type FilterChoices = { values: Map<string, Set<string>>; unavailableFilters: Set<string> };
const unavailableReasons: Record<string, string> = {
  'LW3-K14': 'Die Berechnung des Bearbeitungsbedarfs ist zurückgestellt.',
  'LW5-K18': 'Die regionale Verteilung ist für eine spätere Entwicklungsstufe vorgesehen.',
  'LW6-K13': 'Die regionale Verteilung ist für eine spätere Entwicklungsstufe vorgesehen.',
  'LW6-K14': 'Ein Lieferende für CRM-Kündigungen war nicht beauftragt.',
  'LW7-K17': 'Die regionale Verteilung ist für eine spätere Entwicklungsstufe vorgesehen.',
};
async function summarize(folder: FileReader, index: SlicedSource, q: Query, detailed: boolean,
    dimensions: string[], primaryDimensions: string[], alive: () => boolean, savedChoices?: FilterChoices) {
  const choices = savedChoices ?? { values: new Map<string, Set<string>>(), unavailableFilters: new Set<string>() };
  const { values, unavailableFilters } = choices;
  const groups = new Map<string, Map<string, { before: number; now: number }>>();
  const unavailableGroups = new Set<string>();
  const dimensionsForGroups = detailed ? [...new Set([...primaryDimensions, 'week', 'month'])] : [];
  const kind = index.source;
  const before = q.before ? { ...q, asOf: q.before, before: undefined } : undefined;
  const currentKpis = sliceKpis(kind,q);
  const formerKpis = before && sliceKpis(kind,before);
  for await (const source of readSlices(folder, index)) {
    if (!alive()) return;
    currentKpis.add(source);
    if(source.publicSummary){const sector=Object.keys(source.publicSummary.sectors);if(sector.length)values.set('sector',new Set(sector));for(const dimension of dimensionsForGroups)unavailableGroups.add(dimension);formerKpis?.add(source);continue;}

    formerKpis?.add(source);
    if (detailed && !savedChoices) for (const { state } of population(source, kind, { asOf: q.asOf })) {
      for (const dimension of dimensions) {
        if (unavailableFilters.has(dimension)) continue;
        let options = values.get(dimension);
        if (!options) { options = new Set(); values.set(dimension, options); }
        for (const option of dimensionValues(state, dimension)) options.add(option);
        if (options.size > groupLimit) { values.delete(dimension); unavailableFilters.add(dimension); }
      }
    }
    for (const dimension of dimensionsForGroups) {
      if (unavailableGroups.has(dimension)) continue;
      let buckets = groups.get(dimension);
      if (!buckets) { buckets = new Map(); groups.set(dimension, buckets); }
      const totals = (filter: Query, column: 'now' | 'before') => {
        for (const item of group(source, kind, filter, dimension)) {
          const key = item.labels[0];
          let amount = buckets.get(key);
          if (!amount) { amount = { now: 0, before: 0 }; buckets.set(key, amount); }
          amount[column] += item.count;
          if (buckets.size > groupLimit) { groups.delete(dimension); unavailableGroups.add(dimension); return; }
        }
      };
      totals(q, 'now');
      if (before && !unavailableGroups.has(dimension)) totals(before, 'before');
    }
    // Yield to navigation even when the file reader resolves immediately.
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
  return { current: currentKpis.finish(), before: formerKpis?.finish(), groups, choices, unavailableGroups };
}

export function renderSlicedLw(folder: FileReader, index: SlicedSource, host: HTMLElement, overview: boolean) {
  const kind = index.source;
  const source = index.metadata;
  const latest = source.observed.at(-1)!;
  const query: Query = { asOf: latest, before: comparisonDay(source as Source, latest), filters: {} };
  const fullDimensions = index.projection?['sector']:compatibleDimensions(kind);
  const primaryDimensions = lwKpis.filter(kpi => kpi.source === kind && kpi.method.startsWith('group:'))
    .map(kpi => kpi.method.slice(6));
  const controls = element('div', '', 'filters');
  const status = element('p');
  status.setAttribute('role', 'status');
  const output = element('div');
  host.replaceChildren(element('h2', lwBoards.find(board => board.source === kind)!.label),
    element('p', 'Letzter belegter Kenntnisstand: ' + time(source.provenance?.knownAt) + ' · Quelle ' +
      date(source.provenance?.nominalDates.at(-1)) + ' · Vollständigkeit des Registers nicht bestätigt.'),
    ...(index.projection?[element('p',privacyReason,'notice')]:[]),controls, status, output);

  let generation = 0;
  let latestChoices: { day: string | undefined; options: FilterChoices } | undefined;
  async function draw() {
    const currentGeneration = ++generation;
    const alive = () => currentGeneration === generation && host.isConnected;
    const expanded = new Set([...controls.querySelectorAll<HTMLDetailsElement>('details[open]')].map(node => node.dataset.dimension));
    const focus = controls.contains(document.activeElement) ? document.activeElement?.id : '';
    status.textContent = 'Geprüfte Ergebnisabschnitte auswerten …';
    output.replaceChildren();
    const request = { ...query, filters: { ...query.filters } };
    try {
      const savedChoices = latestChoices && latestChoices.day === request.asOf ? latestChoices.options : undefined;
      const result = await summarize(folder, index, request, !overview, fullDimensions, primaryDimensions, alive, savedChoices);
      if (!result || !alive()) return;
      latestChoices = {day:request.asOf,options:result.choices};
      status.textContent = index.projection&&((query.from||query.to)||Object.values(query.filters??{}).some(v=>v?.length))?privacyReason:'';
      if (!overview) {
        const quality = element('details');
        quality.append(element('summary', 'Systemstatus und Datenqualität'),
          element('p', 'Systemtechnische Flags sind von der fachlichen Marktentscheidung getrennt.'),
          element('p', 'Referenzrevision: ' + (source.provenance?.referenceRevision ?? 'Keine Referenz vorhanden')));
        const checks = element('div');
        table(checks, ['Prüfung','Menge'], [
          ['Unbekannter Statusbezug', number(result.current.values.referenceMissing)],
          ['Widerspruch zu einer Systemreferenz', number(result.current.values.flagConflicts)],
          ['Fachlich ungeklärte Ergebnisse', number(result.current.values.unclear)],
        ], 'Keine Qualitätsmerkmale verfügbar.');
        quality.append(checks);
        output.append(quality);
        const dates = element('label', 'Quellstand');
        const pick = element('select');
        pick.setAttribute('aria-label', 'Quellstand');
        options(pick, (index.projection?[latest]:source.observed).map(day => [day, date(day)]), query.asOf);
        pick.addEventListener('change', () => {
          query.asOf = pick.value;
          query.before = comparisonDay(source as Source, pick.value);
          void draw();
        });
        dates.append(pick);
        const comparison = element('label', 'Vergleichsstand'), previous = element('select');
        previous.setAttribute('aria-label', 'Vergleichsstand');
        options(previous, [['', 'Kein Vergleich'], ...source.observed.filter(day => day < query.asOf!).map(day => [day, date(day)] as [string,string])], query.before);
        previous.addEventListener('change', () => { query.before = previous.value; void draw(); });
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
        filter.dataset.dimension = 'filters';
        filter.append(element('summary', 'Fachfilter öffnen'));
        for (const dimension of fullDimensions) {
          const label = labels[dimension] ?? dimension;
          if (result.choices.unavailableFilters.has(dimension)) {
            filter.append(element('p', label + ' · Nicht verfügbar: Datenschutz- oder Ressourcenbegrenzung.'));
            continue;
          }
          filter.append(multiSelect('lw-slice-' + dimension, label, [...result.choices.values.get(dimension) ?? []].sort(),
            query.filters?.[dimension] ?? [], selected => { query.filters = { ...query.filters, [dimension]: selected }; void draw(); }));
        }
        const reset = element('button', 'Filter zurücksetzen');
        reset.onclick = () => { query.filters = {}; query.from = undefined; query.to = undefined; void draw(); };
        controls.append(filter, reset);
        controls.querySelectorAll<HTMLDetailsElement>('details').forEach(node => { node.open = expanded.has(node.dataset.dimension); });
        if (focus) document.getElementById(focus)?.focus();
      }

      const definitions = lwKpis.filter(kpi => kpi.source === kind && (!overview || overviewBindings[kind].includes(kpi.id)));
      for (const kpi of definitions) {
        const box = element('section', '', 'card');
        box.dataset.widget = lwWidgets.find(widget => widget.kpi === kpi.id)!.id;
        box.dataset.binding = kpi.id;
        box.dataset.source = kpi.source;
        const contents = element('div');
        box.append(element('h3', kpi.label), element('p', kpi.definition), contents);
        const method = kpi.method, value = result.current.value(kpi), former = result.before?.value(kpi) ?? null;
        if (method === 'unavailable' || method.startsWith('group:') && value === null) {
          contents.append(element('p', 'Nicht verfügbar', 'lw-kpi-value'),
            element('p', unavailableReasons[kpi.id] ?? (index.projection?privacyReason:'Für diese Auswertung fehlt eine bestätigte fachliche Zuordnung.')));
        } else if (method.startsWith('group:')) {
          contents.append(element('p', 'Gefilterte Hauptobjekte: ' + number(value), 'lw-kpi-value'));
          const dimension = method.slice(6);
          if (result.unavailableGroups.has(dimension)) {
            contents.append(element('p', index.projection?privacyReason:'Die vollständige Verteilung überschreitet das Anzeigebudget. Grenzen Sie den Zeitraum oder die Fachfilter ein.'));
            output.append(box);
            continue;
          }
          const data = [...result.groups.get(dimension) ?? []].sort(([a],[b]) => a.localeCompare(b, 'de', { numeric: true }));
          const rows = data.map(([label, amount]) => [label, query.before ? number(amount.before) : '—', number(amount.now)]);
          if (data.length && data.length <= 1_000) {
            contents.append(groupChart(data.map(([label, amount]) => ({ label, values: [query.before ? amount.before : null, amount.now] })),
              [['before','Vorher'],['now','Aktuell']], 'Anzahl'));
          }
          const distribution = element('div');
          table(distribution, [labels[dimension] ?? kpi.label, 'Vorher', 'Aktuell'], rows, 'Keine passenden Vorgänge.');
          contents.append(distribution);
          if (dimension === 'day' && primaryDimensions.includes(dimension)) for (const grain of ['week','month']) {
            const members = [...result.groups.get(grain) ?? []].sort(([a],[b]) => a.localeCompare(b));
            const detail = element('details');
            const breakdown = element('div');
            detail.append(element('summary', labels[grain]), breakdown);
            table(breakdown, [labels[grain], 'Vorher', 'Aktuell'], members.map(([label, amount]) =>
              [label, query.before ? number(amount.before) : '—', number(amount.now)]), 'Keine passenden Vorgänge.');
            contents.append(detail);
          }
        } else {
          table(contents, ['Vorher', 'Aktuell', 'Änderung'], [[number(former), number(value),
            former !== null && value !== null ? number(value - former) : 'Nicht verfügbar']], 'Keine Auswertung verfügbar.');
          const displayed = contents.querySelector('tbody td:nth-child(2)');
          if (displayed) {
            displayed.classList.add('lw-kpi-value');
            if (value === null) displayed.textContent = 'Nicht verfügbar';
          }
          if (kpi.method === 'confirmationRatio') box.append(element('p',
            'Alle gefilterten Aufträge: ' + number(result.current.values.count) + ' · Eindeutig entschieden: ' +
            number(result.current.values.decided) + ' · Quote unter Entschiedenen: ' + number(result.current.values.confirmationDecided) + ' %'));
          const extra: Record<string, [string, number | null]> = {
            max: ['Maximum in Tagen',result.current.values.max],
            olderShare: ['Anteil über 90 Tage in Prozent',result.current.values.olderShare],
            percent: ['Nettobewegung in Prozent',result.current.trends.percent],
            group: ['Beobachtete Gruppenwechsel',result.current.trends.group],
          };
          for (const field of kpi.details ?? []) {
            const detail = extra[field];
            if (detail) box.append(element('p', detail[0] + ' · ' + number(detail[1])));
          }
          const period = method === 'period' && result.current.period;
          if (period) box.append(element('p', date(period.beforeFrom) + ' bis ' + date(period.beforeTo) + ' · ' + number(period.before) +
            ' Hauptobjekte. ' + date(period.from) + ' bis ' + date(period.to) + ' · ' + number(period.current) + ' Hauptobjekte.'));
        }
        output.append(box);
      }
      if (overview) {
        const link = element('a', 'Bereich öffnen');
        link.href = '#lw-' + kind.slice(-3);
        output.append(link);
      }
    } catch (error) {
      if (alive()) status.textContent = error instanceof Error ? error.message : 'Die Ergebnisabschnitte konnten nicht geprüft werden.';
    }
  }
  // The host is attached by the parent renderer before the first block arrives.
  void draw();
}

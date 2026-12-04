import { date, isoWeek, month, number, time } from '../locale';
import { element, options, table } from '../ui';
import { compareFrozenStock, type FrozenForecast } from './freeze';
import type { Report } from './kpi';

export function projections(archived: FrozenForecast[], report: Report, start: string, end: string, grouped: boolean) {
  const panel = element('section', '', 'card stock-projection');
  panel.id = 'stock-projection';
  panel.append(element('h2', 'Bestandsprognose'));
  if (!archived.length) {
    panel.append(element('p', 'Eine eingefrorene Prognose erscheint hier nach ihrer Veröffentlichung.'));
    return panel;
  }
  if (grouped) {
    panel.append(element('p', 'Die gespeicherten Prognosen verwenden den Gesamtbestand. Setzen Sie den Gruppenfilter zurück, um sie zu vergleichen.'));
    return panel;
  }
  const label = element('label', 'Eingefrorene Prognose ');
  const selector = element('select');
  selector.id = 'frozen-projection';
  label.append(selector);
  const statement = element('p', '', 'small');
  const evidence = element('div', '', 'table-scroll');
  const expected = element('div', '', 'table-scroll');
  const observed = element('div', '', 'table-scroll');
  const empiricalTitle = element('h3', 'Beobachtungsbasierter Ein-Wochen-Ausblick');
  observed.tabIndex = 0;
  observed.setAttribute('aria-label', 'Beobachtungsbasierter Ein-Wochen-Ausblick und Ist');
  evidence.tabIndex = 0;
  expected.tabIndex = 0;
  evidence.setAttribute('aria-label', 'Bestandsszenario und Ist');
  expected.setAttribute('aria-label', 'Erwarteter Rechnungsausgang');
  const ordered = [...archived].reverse();
  options(selector, ordered.map(item => [item.id, 'Stand ' + date(item.asOf) + ' · gespeichert ' + time(item.at)]));
  const draw = () => {
    const item = ordered.find(archive => archive.id === selector.value) ?? ordered[0];
    const visible = (day: string) => (!start || day >= start) && (!end || day <= end);
    const comparison = compareFrozenStock(item, report).filter(row => visible(row.day));
    statement.textContent = 'Szenariostand vom ' + date(item.asOf) + '. Eine leere Ist-Zelle bedeutet, dass für diese Kalenderwoche kein späterer Snapshot vorliegt.';
    table(evidence, ['ISO-Woche', 'Bestand im Szenario', 'Ist-Stichtag', 'Erfasster Bestand', 'Ist minus Szenario', 'Absoluter Fehler'],
      comparison.map(row => [isoWeek(row.day), number(row.projected), date(row.recorded), number(row.actual), number(row.difference),
        number(row.difference === null ? null : Math.abs(row.difference))]), 'Kein eingefrorenes Bestandsszenario in dieser Auswahl.');
    const comparisonRows = compareFrozenStock(item, report, true).filter(row => visible(row.day));
    observed.hidden = empiricalTitle.hidden = !comparisonRows.length;
    table(observed, ['ISO-Woche', 'Ausblick', 'Ist-Stichtag', 'Erfasster Bestand', 'Ist minus Ausblick', 'Absoluter Fehler'],
      comparisonRows.map(row => [isoWeek(row.day), number(row.projected), date(row.recorded), number(row.actual), number(row.difference),
        number(row.difference === null ? null : Math.abs(row.difference))]), 'Kein beobachtungsbasierter Ein-Wochen-Ausblick in dieser Auswahl.');
    table(expected, ['Monat', 'Erwarteter Rechnungsausgang', 'Latenz-Stichprobe', 'Plan-Gewicht'],
      item.output.filter(row => visible(row.day)).map(row => [month(row.day.slice(0, 7), true), number(row.expected),
        number(row.sample), number(row.plan)]), 'Kein eingefrorener Rechnungsausgang in dieser Auswahl.');
  };
  selector.addEventListener('change', draw);
  panel.append(label, statement, element('h3', 'Bestand und später erfasste Werte'), evidence, empiricalTitle, observed,
    element('h3', 'Erwarteter Rechnungsausgang'), expected);
  draw();
  return panel;
}

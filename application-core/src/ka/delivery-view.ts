import { date, month, number } from '../locale';
import { deliveryLabels, strategyLabels, sourceStrategy, type Delivery, type PublicCoverage, type DateRange } from '../export-contract';
import { adapters, type Kind } from './schema';
const roleLabels: Record<string, string> = { invoice: 'Rechnungsdatum', created: 'Anlagezeit', serviceStart: 'Leistungsbeginn', serviceEnd: 'Leistungsende', order: 'Auftragsdatum', due: 'Fälligkeitsdatum', planMonth: 'Planmonat', contractStart: 'Vertragsbeginn', contractEnd: 'Vertragsende' };
const rangeText = (r: DateRange) => r.first && r.last ?
  (r.unit === 'month' ? month(r.first, true) + ' bis ' + month(r.last, true) : date(r.first) + ' bis ' + date(r.last)) : 'Keine gültigen Datumswerte';
export function deliveryText(source: Delivery) {
  return [source.adapter === 'REF_001' ? 'Referenz' : deliveryLabels[source.role], sourceStrategy(source.adapter as Kind),
    'Fachlicher Quellstichtag ' + date(source.sourceAsOf),
    'Technische Ausführung nicht getrennt geliefert',
    ...Object.entries(source.dates).map(([role, r]) => adapters[source.adapter as Kind].dateRoles[role] + ': ' + rangeText(r) +
      ' · ' + number(r.values) + ' gültig, ' + number(r.missing + r.invalid) + ' fehlend/ungültig' + (r.future ? ', ' + number(r.future) + ' nach Quellstichtag' : '')),
    'Min/Max sind keine bestätigte lückenlose Historienabdeckung.'].join(' · ');
}
export function publicCoverageText(coverage: PublicCoverage) {
  const bases = [...coverage.baseDates, ...coverage.legacyBaseDates].sort();
  return strategyLabels[coverage.strategy] + ' · ' + (bases.length ? 'BASE-Stichtage ' + bases.map(date).join(', ') : 'Kein bestätigter BASE-Stand; laufende Quellen bleiben nutzbar') +
    ' · ' + [...coverage.regularDates, ...coverage.unknownDates].length + ' weitere Beobachtungen. ' +
    Object.entries(coverage.dates).map(([role, r]) => (roleLabels[role] ?? role) + ': ' + rangeText(r)).join(' · ') +
    '. Min/Max beweisen weder Vollständigkeit noch lückenlose Kenntnis an früheren Tagen.' +
    (coverage.reconstructed ? ' Rechnungsverläufe vor dem bekannten Quellstichtag sind Rückrechnungen des gelieferten Registers.' : ' Bestandsbeobachtungen werden ausschließlich an den gelieferten Stichtagen gezeigt.');
}

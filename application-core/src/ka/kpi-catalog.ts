import { groupFields, groups as errorGroups } from './snapshot-groups';
import { facetField, targets, type Dimension } from './mappings';
import type { OutputPeriod } from './output';
import { ageLabels, errorFields, safeStatus } from './snapshots';

export type Dataset = 'backlog' | 'booking' | 'output' | 'created' | 'invoiceStats' | 'forecast' | 'scenario' | 'joins' | 'orderLinks' | 'bookingLinks' | 'terms' | 'forecastStats' | 'outlook' | 'backlogWeekly' | 'bookingWeekly' | 'bookingLinksWeekly' | OutputPeriod;
export type Kpi = {
  source: Dataset; version: number; unit: string; period: 'stock' | 'flow'; measure: string;
  reducer: 'latest' | 'sum' | 'series'; fields: readonly (readonly [string, string])[];
  note: string;
  bucket?: 'week' | 'month' | 'quarter' | 'year';
  window?: 'week' | 'month';
  group?: { dimension: 'company' | 'version' | 'invoice' | 'sector'; metrics: Kpi['fields']; unknown?: string };
  planStock?: true;
  termCalendar?: true;
  matrix?: { columns: string[]; rows: { label: string; fields: string[] }[] };
};
const dimensions = (prefix: string, labels: readonly string[]) => labels.map((label, index) => [prefix + index, label] as const);
const groupLabels = ['Ohne Fehlergrund', 'Fehlergrund ohne freigegebene Klasse'] as const;
const flow = [['incoming', 'Neu im Vergleich'], ['outgoing', 'Aus Bestand entfallen'], ['retained', 'Fortbestand']] as const;
const groups = dimensions('error', groupLabels).map(([key, label]) => [key + 'after', label] as const);
const ages = [...dimensions('age', ageLabels.map(label => 'Auftragsalter · ' + label)),
  ...dimensions('overdue', ageLabels.map(label => 'Fristüberschreitung · ' + label))];
const stockNote = 'Letzter erfasster Wochenstand mit eindeutigen Aufträgen. Gesperrte Aufträge sind enthalten.';
const movementNote = 'Vergleich der letzten verfügbaren Wochenstände. Abgänge belegen keine Erledigung.';
const errorsNote = 'Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten.';
const backlog = (fields: Kpi['fields'], reducer: Kpi['reducer'], note: string, period: Kpi['period'] = 'stock'): Kpi =>
  ({ source: 'backlog', version: 1, unit: 'Aufträge', period, measure: fields[0][0], fields, reducer, note });
const single = (measure: string, label: string, note: string, reducer: Kpi['reducer'] = 'latest'): Kpi =>
  backlog([[measure, label]], reducer, note);

export const referenceKpis: Record<string, Kpi> = {
  'KA-W020': single('stock', 'Aufträge im Rückstand', stockNote),
  'KA-W021': single('incoming', 'Neu im Vergleich', movementNote),
  'KA-W022': single('outgoing', 'Aus Bestand entfallen', movementNote),
  'KA-W023': single('stock', 'Aufträge im Rückstand', stockNote, 'series'),
  'KA-W024': backlog(flow, 'series', movementNote),
  'KA-W025': backlog(ages, 'latest', 'Die beiden Altersbasen werden getrennt aus dem Stichtag errechnet. Negative Differenzen sind sichtbar.'),
  'KA-W026': backlog(groups, 'latest', errorsNote),
  'KA-W027': backlog(groups, 'series', errorsNote),
  'KA-W028': backlog(dimensions('lock', ['Ohne Sperre', 'Mit Sperre', 'Unbekannter Sperrstatus']), 'series',
    'Sperren werden separat ausgewiesen. Ungesperrt bedeutet nicht automatisch bearbeitbar.'),
  'KA-W032': backlog(dimensions('ageError', ageLabels.flatMap(age => groupLabels.map(group => age + ' · ' + group))),
    'latest', 'Fristüberschreitung nach Fehlerklasse. ' + errorsNote),
  'KA-W034': backlog(groupLabels.flatMap((group, i) => [
    ['error' + i + 'incoming', group + ' · Zugang'], ['error' + i + 'outgoing', group + ' · Abgang'],
    ['error' + i + 'shiftIn', group + ' · Wechsel hinein'], ['error' + i + 'shiftOut', group + ' · Wechsel hinaus']]),
  'series', movementNote + ' ' + errorsNote),
  'KA-W035': backlog(groups, 'series', errorsNote),
  'KA-W036': backlog(dimensions('errorMove', groupLabels.flatMap(a => groupLabels.map(b => a + ' → ' + b))),
    'latest', 'Gezählt werden Aufträge mit verändertem Fehlergrund. ' + errorsNote),
  'KA-W037': backlog(dimensions('errorNet', groupLabels), 'series', errorsNote),
  'KA-W038': backlog([...groupLabels.map((group, i) => ['error' + i + 'outgoing', group] as const),
    ...groupLabels.map((group, i) => ['bookedGroup' + i, group + ' · Buchungsindiz'] as const)],
  'series', movementNote + ' Das Buchungsindiz zählt passende neue Exportbeobachtungen getrennt. ' + errorsNote),
  'KA-W039': single('reentry', 'Wiedergekehrte Aufträge', 'Neu im Wochenvergleich und in einem früheren Wochenstand bereits vorhanden.', 'series'),
  'KA-Q-ALTER': single('ageQuality', 'Abweichende Fristtage', 'Berechnete Fristüberschreitung weicht vom gelieferten Tageswert ab.'),
};
export const statusLabels = ['Unbekannt/sonstige', ...safeStatus];
export const booking = (fields: Kpi['fields'], reducer: Kpi['reducer'], note: string): Kpi =>
  ({ source: 'booking', version: 1, unit: 'Rechnungen', period: 'stock', measure: fields[0][0], fields, reducer, note });
export const makeFields = dimensions;

const bookingNote = 'Letzter vollständiger KA_006-Wochenstand. Status aus dem Export, unbekannte Werte bleiben separat.';
const flowNote = 'Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum.';
const types = ['Unbekannt/sonstige', 'JVA', 'SR', 'Turnusrechnung', 'Schlussrechnung'] as const;
const modelNote = 'Szenario mit der empirischen Latenzverteilung bekannter, gebuchter Rechnungen. Auswahl- und Reifeeffekte sind offen.';
const staffingNote = 'Manuelles, versioniertes Szenario mit eigenen Fallzahlen und produktiven Stunden.';

const measure = (source: Dataset, fields: Kpi['fields'], reducer: Kpi['reducer'], unit: string, note: string,
  config: Partial<Pick<Kpi, 'period' | 'bucket' | 'window'>> = {}): Kpi =>
  ({ source, version: 1, unit, period: 'stock', measure: fields[0][0], fields, reducer, note, ...config });
const output = (fields: Kpi['fields'], reducer: Kpi['reducer'], bucket?: Kpi['bucket'], window?: Kpi['window']) =>
  measure('output', fields, reducer, 'Rechnungen', flowNote, { period: 'flow', bucket, window });
const invoiceStats = (fields: Kpi['fields'], unit: string, note: string) => measure('invoiceStats', fields, 'latest', unit, note);
const forecast = (fields: Kpi['fields'], unit: string, note: string) => measure('forecast', fields, 'series', unit, note);
const scenario = (fields: Kpi['fields']) => measure('scenario', fields, 'series', 'Aufträge', staffingNote +
  ' Zu- und Abgänge je Woche als Szenario. Fehlende Manuelleingaben beenden die Fortschreibung.');
const issueCount = [['issued', 'Gebuchte Rechnungen']] as const;

const mapped = (dimension: Dimension, metric: string): Kpi['fields'] =>
  Object.entries(targets[dimension]).map(([code, label]) => [facetField(dimension, code, metric), label]);
const groupOutput = (dimension: 'company' | 'version', metrics: Kpi['fields'], unit: string, note: string): Kpi => ({
  ...measure('outputYear', metrics.flatMap(([field]) => mapped(dimension, field)), 'latest', unit,
    note + ' Angezeigt werden ausschließlich lokal zugeordnete Gruppen. Gruppen-Vertragszahlen können sich überschneiden.', { period: 'flow' }),
  group: { dimension, metrics },
});
const amountFields = [['receivableCents', 'Forderungen'], ['creditCents', 'Guthaben'], ['volumeCents', 'Rechnungsvolumen']] as const;
const populationFields = [['issued', 'Rechnungen'], ['contracts', 'Verträge']] as const;
function snapshotGroups(source: 'backlog' | 'booking', dimension: NonNullable<Kpi['group']>['dimension']): Kpi {
  const unknown = 'unknown_' + dimension;
  const unit = source === 'backlog' ? 'Aufträge' : 'Rechnungen';
  const metrics = [['stock', unit], ['contracts', 'Verträge']] as const;
  const fields = [...metrics.flatMap(([field]) => mapped(dimension, field)), [unknown, 'Ohne bestätigte Zuordnung']] as Kpi['fields'];
  return {
    ...measure(source, fields, 'latest', unit, 'Erfasster Bestand je freigegebener Gruppe. Vertragszahlen können sich über Gruppen überschneiden.'),
    group: { dimension, metrics, unknown },
  };
}

function statusFlowDefinition(): Kpi {
  const columns = ['Anfang', 'Neu', 'Wechsel hinein', 'Entfallen', 'Wechsel hinaus', 'Ende'];
  const rows = statusLabels.map((label, i) => ({ label, fields: errorFields.map(field => 'statusGroup' + i + field) }));
  return {
    ...measure('booking', rows.flatMap(row => row.fields.map((field, i) => [field, row.label + ' · ' + columns[i]] as const)),
      'latest', 'Rechnungen', 'Bewegungsbilanz je Status. Statuswechsel im fortbestehenden Bestand sind von Neuzugängen getrennt.'),
    matrix: { columns, rows },
  };
}

function errorFlowDefinition(source: 'backlog' | 'booking'): Kpi {
  const columns = ['Anfang', 'Neu', 'Wechsel hinein', 'Entfallen', 'Wechsel hinaus', 'Ende',
    'Verträge', 'Anteil in %', 'Ø Liegetage', 'Gültige Alter'];
  const rows = errorGroups.map(([code, label]) => ({ label, fields: groupFields.map(field => 'errorClass_' + code + '_' + field) }));
  return {
    ...measure(source, rows.flatMap(row => row.fields.map((field, i) => [field, row.label + ' · ' + columns[i]] as const)),
      'latest', source === 'backlog' ? 'Aufträge / Tage' : 'Rechnungen / Tage',
      'Die Listen verwenden lokal bestätigte Fehlerklassen. Liegezeit seit Abrechnungsdatum (KA_003) oder Anlage (KA_006) bis zum erfassten Stand.'),
    matrix: { columns, rows },
  };
}

export const businessKpis: Record<string, Kpi> = {
  'KA-Q-FORECAST-SECTOR': measure('terms', [...mapped('sector', 'scheduled'), ['unknown_sector', 'Ohne bestätigte Sparte']],
    'series', 'Gewicht', 'Gewicht der erzeugten Termine nach bestätigter Sparte.', { period: 'flow', bucket: 'month' }),
  'KA-Q-FORECAST-VERSION': measure('terms', [...mapped('version', 'scheduled'), ['unknown_version', 'Ohne bestätigte Vertragsversion']],
    'series', 'Gewicht', 'Gewicht der erzeugten Termine nach bestätigter Vertragsversion.', { period: 'flow', bucket: 'month' }),
  'KA-Q-FORECAST-METER': measure('terms', [...mapped('meter', 'scheduled'), ['unknown_meter', 'Ohne bestätigte Ableseart']],
    'series', 'Gewicht', 'Gewicht der erzeugten Termine nach bestätigter Ableseart.', { period: 'flow', bucket: 'month' }),
  'KA-Q-FORECAST-RISK': measure('outlook', [['base', 'Ausgangsbestand'], ['incoming', 'Angenommene Zugänge'],
    ['outgoing', 'Beobachtungsbasierte Abgänge'], ['stock', 'Erwarteter Bestand'], ['uncovered', 'Fälle ohne ausreichende Vergleichsgruppe'],
    ['exposures', 'Beobachtete Fälle in passenden Gruppen'], ['observedDepartures', 'Beobachtete Abgänge'],
    ['usableSegments', 'Abgedeckte Gruppen'], ['intervals', 'Vergleichbare Wochenpaare'],
    ['minimumWeeks', 'Mindestwochen je Gruppe'], ['minimumCases', 'Mindestfälle je Gruppe']],
    'latest', 'Aufträge', 'Ein-Wochen-Ausblick auf Basis beobachteter Abgänge je Fristalter, Fehler und Sperre. Nur beobachtete Abstände von sieben Tagen. Zugänge stammen aus einer dokumentierten Szenarioeingabe.',
    { period: 'flow' }),
  'KA-Q-FORECAST-TOTAL': measure('forecastStats', [['appointmentWeight', 'Gewicht aller geplanten Termine'],
    ['contractWeight', 'Gewicht der Gruppen mit Termin'], ['topMonth', 'Stärkster Monat'], ['topMonthWeight', 'Gewicht im stärksten Monat'],
    ['topWeek', 'Stärkste Kalenderwoche'], ['topWeekWeight', 'Gewicht in der stärksten Woche']],
    'latest', 'Gewicht', 'Zwölfmonatiger Horizont ab Beginn des Berichtsmonats, unabhängig vom sichtbaren Kalenderzeitraum. Jede Quellgruppe mit Termin zählt einmal im Vertragsgewicht.'),
  'KA-Q-FORECAST-TERMS': { ...measure('terms', [['scheduled', 'Gesamtgewicht'], ['annualRule', 'Jährliche Frist'],
    ['monthlyRule', 'Monatsende'], ['singleRule', 'Einzeltermin'], ['standardRule', 'Standard'], ['fixedRule', 'FIX'], ['specialRule', 'SA']],
    'series', 'Gewicht', 'Jeder gültige Termin zählt an seinem tatsächlichen Kalendertag. Fristlogik ist keine fachliche Rechnungsart.',
    { period: 'flow' }), termCalendar: true },
  'KA-Q-FORECAST-TREND': measure('terms', [['annualRule', 'Jährliche Frist'], ['monthlyRule', 'Monatsende'], ['singleRule', 'Einzeltermin']],
    'series', 'Gewicht', 'Terminmenge aus dem aktuellen KA_005-Plan. Nicht terminierbare Fristen werden gesondert geführt.',
    { period: 'flow', bucket: 'month' }),
  'KA-Q-BACKLOG-COMPANY': snapshotGroups('backlog', 'company'),
  'KA-Q-BACKLOG-VERSION': snapshotGroups('backlog', 'version'),
  'KA-Q-BACKLOG-INVOICE': snapshotGroups('backlog', 'invoice'),
  'KA-Q-BOOKING-COMPANY': snapshotGroups('booking', 'company'),
  'KA-Q-BOOKING-VERSION': snapshotGroups('booking', 'version'),
  'KA-Q-BOOKING-INVOICE': snapshotGroups('booking', 'invoice'),
  'KA-Q-BACKLOG-ERROR-MOVES': errorFlowDefinition('backlog'),
  'KA-Q-BOOKING-ERROR-MOVES': errorFlowDefinition('booking'),
  'KA-W001': output(issueCount, 'sum'),
  'KA-W002': output(issueCount, 'sum', undefined, 'week'),
  'KA-W003': output(issueCount, 'sum', undefined, 'month'),
  'KA-W004': output(issueCount, 'series', 'week'),
  'KA-W005': output(issueCount, 'series', 'month'),
  'KA-W006': output(issueCount, 'series', 'year'),
  'KA-W007': output(dimensions('type', types), 'series', 'month'),
  'KA-W008': output(mapped('sector', 'issued'), 'series', 'month'),
  'KA-W009': output(mapped('company', 'issued'), 'series', 'month'),
  'KA-W010': output(mapped('version', 'issued'), 'series', 'month'),
  'KA-W011': invoiceStats(dimensions('lag', ['Negativ (Qualitätsfall)', '0–7 Tage', '8–28 Tage', '29–60 Tage', '61–90 Tage', 'Mehr als 90 Tage']),
    'Rechnungen', 'Kalendertage zwischen BIS und Rechnungsdatum. Vordatierte Rechnungen sind ausgeschlossen.'),
  'KA-W014': invoiceStats([['future', 'Vordatierte gebuchte Rechnungen']], 'Rechnungen', 'Rechnungsdatum liegt nach dem Berichtsstichtag.'),
  'KA-W015': invoiceStats(types.flatMap((type, i) => [['sample' + i, type + ' · Stichprobe'],
    ['p50_' + i, type + ' · P50'], ['p75_' + i, type + ' · P75'], ['p90_' + i, type + ' · P90']]),
  'Tage / Rechnungen', 'Empirische Quantile je gelieferter Rechnungsart. Negativwerte sind getrennte Qualitätsfälle.'),
  'KA-W029': backlog(dimensions('sector', ['Strom', 'Gas', 'Sonstige oder unbekannt']), 'latest',
    'Strom und Gas werden als Originalkategorien angezeigt. Die übrigen Werte bleiben zusammengefasst.'),
  'KA-W030': backlog(dimensions('rawType', types), 'latest', 'Freigegebene Originalbezeichnungen. Kein Mapping von JVA, SR, Turnus und Schluss.'),
  'KA-W033': scenario([['stock', 'Rückstand']]),
  'KA-W040': booking([['stock', 'Rechnungen']], 'latest', bookingNote),
  'KA-W041': booking([['statusError', 'Fehlerhafte Rechnungen']], 'latest',
    'Genau die Status Buchungsdaten fehlerhaft und geprüft hat Fehler.'),
  'KA-W042': booking([['status3', 'Status Prognose']], 'latest', 'Prognose bleibt ein eigener Status.'),
  'KA-W043': booking([['status5', 'Für Buchung']], 'latest', 'Ausschließlich Rechnungen mit geliefertem Status „für Buchung“.'),
  'KA-W044': booking(dimensions('status', statusLabels), 'series', bookingNote),
  'KA-W045': booking(groups, 'latest', errorsNote),
  'KA-W046': booking(dimensions('bookingAge', ageLabels), 'latest', 'Kalendertage ab Anlagezeitpunkt bis zum Snapshot.'),
  'KA-W047': booking(mapped('company', 'statusError'), 'latest', 'Fehlerstatus nach lokal freigegebener Gesellschaftsgruppe.'),
  'KA-W048': booking(mapped('sector', 'statusError'), 'latest', 'Fehlerstatus nach lokal freigegebener Sparte.'),
  'KA-W050': booking(flow, 'series', movementNote),
  'KA-W051': booking(dimensions('statusMove', [
    ...statusLabels.slice(0, 8).flatMap(a => statusLabels.slice(0, 8).map(b => a + ' → ' + b)),
    ...statusLabels.slice(0, 8).map(a => a + ' → ' + statusLabels[8]),
    ...statusLabels.map(b => statusLabels[8] + ' → ' + b),
  ]), 'latest', bookingNote),
  'KA-W052': booking([['status4', 'Entwurf'], ['status5', 'Für Buchung'], ['status6', 'Buchungsdaten geprüft'],
    ['status7', 'Geprüft OK'], ['status0', 'Unbekannt/sonstige']], 'series', bookingNote),
  'KA-W060': forecast([['standard', 'Standard'], ['fixed', 'FIX'], ['special', 'SA']], 'Termine',
    'Gewichte der jüngsten Planversion. Reguläre Termine innerhalb der inklusiven Vertragslaufzeit.'),
  'KA-W064': forecast([['terminations', 'Vertragsbeendigungen']], 'Verträge', 'Enddatum im verfügbaren, gewichteten Stand.'),
  'KA-W065': forecast([['plan', 'Plan'], ['actual', 'Ist über BIS'], ['remaining', 'Rechnerischer Rest'], ['excess', 'Mehrmenge'],
    ['ratio', 'Ist/Plan in %'], ['planVersion', 'Planstichtag'], ['retrospective', 'Rückrechnung']], 'Termine / Rechnungen',
  'Plan nach Terminmonat. Ist nach BIS und bis zum Berichtsstichtag datiert. Aggregierte Rechnungssicht ohne individuellen Erfüllungsnachweis.'),
  'KA-W066': forecast([['effort', 'Manueller Aufwand']], 'Stunden', staffingNote),
  'KA-W067': forecast([['fte', 'Benötigte Vollzeitstellen']], 'Vollzeitstellen', staffingNote),
  'KA-W068': forecast([['capacityGap', 'Bedarf minus produktive Kapazität']], 'Stunden', staffingNote),
  'KA-W069': scenario([['stock', 'Rückstand'], ['incoming', 'Angenommene Zugänge'], ['outgoing', 'Begrenzte Abgänge']]),
  'KA-W070': forecast([['effort', 'Arbeitslast im Szenario']], 'Stunden', staffingNote),
  'KA-W071': forecast([['monthly', 'Monatsendtermine']], 'Termine', 'Monatsletzter einschließlich Schaltjahr, bei gültiger Vertragslaufzeit.'),
  'KA-W072': forecast([['plan', 'Plan'], ['actual', 'Ist über BIS'], ['remaining', 'Rechnerischer Rest'], ['excess', 'Mehrmenge']],
    'Termine / Rechnungen', 'Rechnerische Plan-Ist-Sicht. Restmengen und Rückstandsbestände bleiben getrennt.'),
  'KA-W073': forecast([['open', 'Offene Fälle'], ['infinite', 'Unendlich']], 'Vertragsgewicht',
    'Je Monat sichtbare Gewichte aus derselben Planversion. Die Zeilen dürfen nicht über Monate addiert werden.'),
  'KA-W074': forecast([['expected', 'Erwarteter Ausgang'], ['expectedSample', 'Trainingsfälle'],
    ['expectedBefore', 'Gewicht vor oder am Stichtag'], ['backtest', 'Früheres Szenario'], ['backtestActual', 'Beobachteter Output']],
  'Rechnungen', modelNote),
  'KA-W075': { ...backlog(ageLabels.flatMap((age, a) => groupLabels.flatMap((group, g) =>
    ['Ohne Sperre', 'Mit Sperre', 'Unbekannter Sperrstatus'].flatMap((lock, l) => {
      const i = a * 6 + g * 3 + l;
      const label = age + ' · ' + group + ' · ' + lock;
      return [['risk' + i, label + ' · Anfang'], ['observedExit' + i, label + ' · Abgänge']];
    }))), 'latest', 'Beobachtete Abgänge nach Anfangsalter, Fehlerklasse und Sperre im letzten Stichtagspaar.'), source: 'backlog' },
  'KA-W076': forecast([['cases', 'Manuelle Fälle'], ['minutes', 'Minuten je Fall']], 'Fälle / Minuten', staffingNote),
  'KA-Q-JOIN': measure('joins', [['orders', 'KA_003-Aufträge'], ['bookingOrders', 'KA_006-Aufträge'], ['intersection', 'Gemeinsame IDs'],
    ['union', 'Vereinigt ohne Doppelzählung'], ['withoutOrder', 'Rechnungen ohne Auftrags-ID']], 'latest', 'Aufträge / Rechnungen',
  'ID-Abgleich für einen gemeinsamen Stichtag. Vertragskonflikte und zeitliche Evidenz stehen im technischen Abgleich.'),
  'KA-Q-ORDER-LINKS': measure('orderLinks', [['onlyOrders', 'Nur KA_003'], ['qualified', 'Vertrag passt'],
    ['intersection', 'Gemeinsame Auftrags-IDs'], ['onlyBookings', 'Nur KA_006'], ['union', 'Vereinigung'],
    ['multiple', 'Aufträge mit mehreren Rechnungen'], ['missingContract', 'Vertrags-ID fehlt'],
    ['conflicts', 'Vertragskonflikt'], ['withoutOrder', 'Rechnungen ohne Auftrags-ID']], 'latest', 'Aufträge / Rechnungen',
  'Nur identischer Quelltag. Schnittmenge der IDs und passende Vertragsbelege sind getrennt. Vertragswarnungen können sich überschneiden.'),
  'KA-Q-BOOKED': measure('bookingLinks', [['removed', 'Entfallen'], ['confirmed', 'Passende Gebucht-Beobachtung'],
    ['other', 'Andere oder ungeklärte Abgänge'], ['contradictions', 'Widersprüchliche Beobachtung'], ['missingContext', 'Auftrag oder Vertrag fehlt'],
    ['outsideWindow', 'Zeitlich nicht passend']], 'latest', 'Rechnungen',
  'Gleiche Rechnungs-ID. Eine passende Beobachtung erfordert Auftrags- und Vertragskonsistenz und liegt zwischen den beiden KA_006-Wochenständen.'),
  'KA-Q-CREATED': measure('created', [['created', 'Rechnungen nach Anlagezeitpunkt']], 'series', 'Rechnungen',
    'Anlagezeitpunkt von Rechnungen aus dem am Stichtag bekannten KA_001-Bestand. Getrennt von gebuchtem Output nach Rechnungsdatum.',
    { period: 'flow', bucket: 'month' }),
  'KA-Q-BACKLOG-PLAN-PERIODS': { ...measure('backlog', [['stock', 'Offene Aufträge'], ['planUnknown', 'Ohne lesbaren Planmonat']],
    'latest', 'Aufträge', 'Der Planmonat stammt aus dem gelieferten Feld Abrechnungsmonat. Gewichte aus KA_005 sind je Monat separat dargestellt, falls eine passende gespeicherte Planversion zum Bestandsstichtag verfügbar ist.'),
    planStock: true },
  'KA-Q-BACKLOG-CONTRACTS': measure('backlog', [['contracts', 'Eindeutige Verträge']], 'latest', 'Verträge',
    'Gezählt werden eindeutige bekannte Vertrags-IDs in einem beobachteten KA_003-Stand.'),
  'KA-Q-BACKLOG-OVERDUE': measure('backlog', [['overdueMean', 'Durchschnittlich überfällig']], 'latest', 'Tage',
    'Mittlere nicht negative Kalendertage seit Überfällig Am bis zum Snapshot. Fälle ohne gültige Frist stehen getrennt.'),
  'KA-Q-BACKLOG-LOCKED': measure('backlog', [['lock1', 'Mit Abrechnungssperre']], 'latest', 'Aufträge',
    'Berücksichtigt Aufträge mit bestätigtem Sperrkennzeichen Ja. Diese bleiben Teil des Bestands.'),
  'KA-Q-BACKLOG-QUALITY': measure('backlog', [['overdueCases', 'Mit gültiger Fristüberschreitung'], ['overdue0', 'Negative Fristüberschreitung'],
    ['overdue5', 'Fehlendes Fristdatum'], ['missingContract', 'Ohne Vertrags-ID'], ['ageQuality', 'Abweichung vom Export']],
    'latest', 'Aufträge', 'Nenner, Datenlücken und Fristabweichungen im gewählten Snapshot.'),
  'KA-Q-BOOKING-CONTRACTS': measure('booking', [['contracts', 'Eindeutige Verträge']], 'latest', 'Verträge',
    'Gezählt werden eindeutige bekannte Vertrags-IDs aus den im KA_006-Snapshot erfassten Rechnungen.'),
  'KA-Q-BOOKING-STATUS-MOVES': statusFlowDefinition(),
  'KA-Q-OUTPUT-INPUTS': invoiceStats([['baseFiles', 'BASE'], ['deltaFiles', 'DELTA'], ['unknownDelivery', 'Abweichender Exporttyp'],
    ['financeRevision', 'Freigegebener Regelstand']],
    'Exporte / Regelstand', 'Gezählt werden gespeicherte aktive KA_001-Exporte pro Ausführungstag. Der Regelstand gibt die lokal verwendete Betragsrevision an. Die Exportart allein bestätigt keine vollständige Jahresabdeckung.'),
  'KA-Q-OUTPUT-RECEIVABLE': measure('outputYear', [['receivableCents', 'Forderungsvolumen']], 'latest', 'EUR',
    'Negierte Summe RESTBETRAG für Forderung im historischen Rechnungsregister. Unerwartete Vorzeichen bleiben Bestandteil der Summe.', { period: 'flow' }),
  'KA-Q-OUTPUT-CREDIT': measure('outputYear', [['creditCents', 'Guthabenvolumen']], 'latest', 'EUR',
    'Summe RESTBETRAG für Guthaben im historischen Rechnungsregister mit Originalvorzeichen.', { period: 'flow' }),
  'KA-Q-OUTPUT-VOLUME': measure('outputYear', [['volumeCents', 'Rechnungsvolumen']], 'latest', 'EUR',
    'Summe gültiger GESAMTRECHNUNG einschließlich Null und unklassifizierter Rechnungen. Historisches Rechnungsvolumen.', { period: 'flow' }),
  'KA-Q-OUTPUT-AVERAGE': measure('outputYear', [['averageCents', 'Durchschnittlicher Betrag']], 'latest', 'EUR',
    'Rechnungsvolumen je Rechnung mit gültigem eingeschlossenem Betrag. Das Ergebnis wird auf Cent angezeigt.', { period: 'flow' }),
  'KA-Q-OUTPUT-COVERAGE': measure('outputYear', [['financeCount', 'Gültige Gesamtbeträge'], ['excluded', 'Gesamtbetrag fehlt oder ist nicht centgenau'],
    ['receivableValid', 'Gültige Forderungsrestbeträge'], ['creditValid', 'Gültige Guthabenrestbeträge'],
    ['missingRest', 'Klassifizierter Restbetrag fehlt'], ['unexpectedSign', 'Unerwartetes Restbetragsvorzeichen'],
    ['unclassified', 'Unklassifiziert']], 'latest', 'Rechnungen',
    'Gesamtbetrag und klassifizierter Restbetrag verwenden getrennte Nenner. Vorzeichenabweichungen werden gezählt und behalten ihren signierten Beitrag.', { period: 'flow' }),
  'KA-Q-OUTPUT-COMPANY-AMOUNTS': groupOutput('company', amountFields.slice(0, 2), 'EUR',
    'Vergleicht Forderungen und Guthaben pro Gesellschaft.'),
  'KA-Q-OUTPUT-COMPANY-COUNTS': groupOutput('company', [['receivableCount', 'Forderungsrechnungen'],
    ['creditCount', 'Guthabenrechnungen']], 'Rechnungen', 'Zeigt die Anzahl der gültigen Rechnungen mit bestätigter Betragsklassifikation.'),
  'KA-Q-OUTPUT-COMPANY-TABLE': groupOutput('company', [...populationFields, ...amountFields, ['averageCents', 'Ø Betrag']],
    'Rechnungen / EUR', 'Zeigt die je Gesellschaft beobachteten Rechnungen und Vertrags-IDs.'),
  'KA-Q-OUTPUT-VERSION-TABLE': groupOutput('version', [...populationFields, ...amountFields, ['mean', 'Ø Latenz in Tagen']],
    'Rechnungen / EUR / Tage', 'Zeigt die je Vertragsversion beobachteten Rechnungen und Vertrags-IDs.'),
  'KA-Q-OUTPUT-CONTRACTS': measure('outputYear', [['contracts', 'Verträge mit gebuchter Rechnung']], 'latest', 'Verträge',
    'Vertrags-IDs werden je vollständig ausgewähltem Kalenderjahr bis zum Berichtsstichtag genau einmal gezählt. Leere IDs fehlen in der Zahl.', { period: 'flow' }),
  'KA-Q-OUTPUT-LAG-MEDIAN': measure('outputYear', [['median', 'Median der Abrechnungslatenz']], 'latest', 'Tage',
    'Median der nicht negativen Abrechnungslatenzen. Bei gerader Anzahl Mittel der beiden mittleren Werte. Basis ist ein Kalenderjahr bis zum Berichtsstichtag.', { period: 'flow' }),
  'KA-Q-OUTPUT-LAG-MEAN': measure('outputYear', [['mean', 'Durchschnitt der Abrechnungslatenz']], 'latest', 'Tage',
    'Nicht negative Tage zwischen BIS und Rechnungsdatum, dividiert durch die Zahl gültiger Latenzen. Basis ist ein Kalenderjahr bis zum Berichtsstichtag.', { period: 'flow' }),
  'KA-Q-OUTPUT-HISTOGRAM': measure('outputYear', dimensions('lag', ['0–7 Tage', '8–28 Tage', '29–60 Tage', '61–90 Tage',
    'Über 90 Tage']), 'latest', 'Rechnungen', 'Jede gültige Latenz zählt in genau einer Klasse. Negative und unbekannte Werte stehen in der Wochentabelle.',
  { period: 'flow' }),
  'KA-Q-OUTPUT-LAG-TREND': measure('outputWeek', [['median', 'Median'], ['mean', 'Durchschnitt']], 'series', 'Tage',
    'Bezugsdatum ist das Rechnungsdatum. Auf Wochenränder zugeschnittene Wochen bleiben für diese Kennzahl offen.', { period: 'flow' }),
  'KA-Q-OUTPUT-LAG-WEEKS': measure('outputWeek', [['issued', 'Gebuchte Rechnungen'], ['contracts', 'Verträge'],
    ['withoutContract', 'Ohne Vertrags-ID'], ['validLag', 'Gültige Latenzen'], ['median', 'Median in Tagen'],
    ['mean', 'Durchschnitt in Tagen'], ['over30', 'Über 30 Tage'], ['over60', 'Über 60 Tage'], ['over90', 'Über 90 Tage'],
    ['invalidLag', 'Ungültige Latenzen'], ['negativeLag', 'Davon negativ'], ['lagMismatch', 'Abweichung vom Export']],
  'series', 'Rechnungen / Tage', 'Ausreißergrenzen überlappen. Wochenränder müssen vollständig ausgewählt sein.', { period: 'flow' }),
  'KA-Q-LAG': invoiceStats([['samples', 'Trainingsfälle'], ['p50', 'P50'], ['p75', 'P75'], ['p90', 'P90'], ['mean', 'Mittelwert'],
    ['negativeLag', 'Negativer Abstand'], ['lagMismatch', 'Abweichung vom Export'], ['missingBis', 'Ohne BIS'],
    ['missingDate', 'Ohne Rechnungsdatum'], ['backtests', 'Ausgewertete Modellläufe'], ['mae', 'Mittlerer absoluter Fehler']],
  'Tage / Rechnungen', modelNote),
};

// Stable original registry IDs now share the approved financial methods.
businessKpis['KA-W012'] = businessKpis['KA-Q-OUTPUT-VOLUME'];
businessKpis['KA-W013'] = measure('outputYear', [['receivableCents', 'Forderung'], ['creditCents', 'Guthaben']], 'latest', 'EUR', 'Profil v2: signierte RESTBETRAG-Beiträge getrennt nach bestätigter Originalklasse.');

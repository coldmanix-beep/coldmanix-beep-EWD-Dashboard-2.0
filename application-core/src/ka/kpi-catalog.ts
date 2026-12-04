import { ageLabels, safeStatus } from './snapshots';

export type Dataset = 'backlog' | 'booking' | 'output' | 'forecast' | 'joins';
export type Kpi = {
  source: Dataset; version: number; unit: string; period: 'stock' | 'flow'; measure: string;
  reducer: 'latest' | 'sum' | 'series'; fields: readonly (readonly [string, string])[];
  note: string;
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
  'KA-W038': backlog(groupLabels.map((group, i) => ['error' + i + 'outgoing', group]), 'series', movementNote + ' ' + errorsNote),
  'KA-W039': single('reentry', 'Wiedergekehrte Aufträge', 'Neu im Wochenvergleich und in einem früheren Wochenstand bereits vorhanden.', 'series'),
  'KA-Q-ALTER': single('ageQuality', 'Abweichende Fristtage', 'Berechnete Fristüberschreitung weicht vom gelieferten Tageswert ab.'),
};
export const statusLabels = ['Unbekannt/sonstige', ...safeStatus];
export const booking = (fields: Kpi['fields'], reducer: Kpi['reducer'], note: string): Kpi =>
  ({ source: 'booking', version: 1, unit: 'Rechnungen', period: 'stock', measure: fields[0][0], fields, reducer, note });
export const makeFields = dimensions;

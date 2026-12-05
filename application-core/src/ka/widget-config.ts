import seed from '../../../docs/fachboards/kundenabrechnung/widget_registry_KA.json';
import { fail, hasKeys, isRecord } from '../contracts';
import { kpis } from './kpi';

export const sections = {
  overview: 'KA-Übersicht', output: 'Rechnungsoutput', booking: 'Buchungsdaten fehlerhaft', backlog: 'Überfällige Abrechnungsaufträge',
  forecast: 'Abrechnungsforecast',
} as const;
export type Section = keyof typeof sections;
export type Placement = { widgetId: string; x: number; y: number; w: number; h: number };
const outputWidgets = [
  ['KA-Q-OUTPUT-INPUTS', 'Gespeicherte KA_001-Lieferungen', 'table'],
  ['KA-Q-OUTPUT-CONTRACTS', 'Betroffene Verträge', 'kpi'],
  ['KA-Q-OUTPUT-LAG-MEDIAN', 'Median der Abrechnungslatenz', 'kpi'],
  ['KA-Q-OUTPUT-LAG-MEAN', 'Durchschnittliche Abrechnungslatenz', 'kpi'],
  ['KA-Q-OUTPUT-HISTOGRAM', 'Verteilung der Abrechnungslatenz', 'histogram'],
  ['KA-Q-OUTPUT-LAG-TREND', 'Latenz je Rechnungswoche', 'line'],
  ['KA-Q-OUTPUT-LAG-WEEKS', 'Wochenvergleich der Abrechnungslatenz', 'table'],
  ['KA-Q-OUTPUT-RECEIVABLE', 'Forderungsvolumen', 'kpi'],
  ['KA-Q-OUTPUT-CREDIT', 'Guthabenvolumen', 'kpi'],
  ['KA-Q-OUTPUT-VOLUME', 'Rechnungsvolumen', 'kpi'],
  ['KA-Q-OUTPUT-AVERAGE', 'Durchschnittlicher Rechnungsbetrag', 'kpi'],
  ['KA-Q-OUTPUT-COMPANY-AMOUNTS', 'Forderungen und Guthaben je Gesellschaft', 'groupedBar'],
  ['KA-Q-OUTPUT-COMPANY-COUNTS', 'Rechnungsmengen je Gesellschaft', 'groupedBar'],
  ['KA-Q-OUTPUT-COMPANY-TABLE', 'Gesellschaften im Vergleich', 'table'],
  ['KA-Q-OUTPUT-VERSION-TABLE', 'Vertragsversionen im Vergleich', 'table'],
  ['KA-Q-OUTPUT-COVERAGE', 'Abdeckung der Rechnungsbeträge', 'table'],
];
const extension = outputWidgets.map(([id, title, renderer]) => ({ id, title, section: 'output', metricRef: id, renderer,
  sources: ['KA_001'], timeSemantics: 'event', filterPolicy: 'capabilities_required_no_silent_ignore', missingData: 'not_available',
  defaultSize: renderer === 'kpi' ? { w: 3, h: 2 } : { w: 12, h: 4 }, implementationStatus: 'calculated' }));
const snapshotWidgets = [
  ['KA-Q-FORECAST-RISK', 'Beobachtungsbasierter Ein-Wochen-Ausblick', 'backlog', 'table', 'KA_003'],
  ['KA-Q-FORECAST-SECTOR', 'Termine je Sparte', 'forecast', 'stackedBar', 'KA_005'],
  ['KA-Q-FORECAST-VERSION', 'Termine je Vertragsversion', 'forecast', 'stackedBar', 'KA_005'],
  ['KA-Q-FORECAST-METER', 'Termine je Ableseart', 'forecast', 'stackedBar', 'KA_005'],
  ['KA-Q-FORECAST-TOTAL', 'Terminplanung im Überblick', 'forecast', 'table', 'KA_005'],
  ['KA-Q-FORECAST-TERMS', 'Planmonate und Kalenderwochen', 'forecast', 'table', 'KA_005'],
  ['KA-Q-FORECAST-TREND', 'Geplante Termine je Monat', 'forecast', 'stackedBar', 'KA_005'],
  ['KA-Q-BACKLOG-COMPANY', 'Rückstand je Gesellschaft', 'backlog', 'table', 'KA_003'],
  ['KA-Q-BACKLOG-VERSION', 'Rückstand je Vertragsversion', 'backlog', 'table', 'KA_003'],
  ['KA-Q-BACKLOG-INVOICE', 'Rückstand je Rechnungsart', 'backlog', 'table', 'KA_003'],
  ['KA-Q-BOOKING-COMPANY', 'Buchungsbestand je Gesellschaft', 'booking', 'table', 'KA_006'],
  ['KA-Q-BOOKING-VERSION', 'Buchungsbestand je Vertragsversion', 'booking', 'table', 'KA_006'],
  ['KA-Q-BOOKING-INVOICE', 'Buchungsbestand je Rechnungsart', 'booking', 'table', 'KA_006'],
  ['KA-Q-BACKLOG-PLAN-PERIODS', 'Offene Aufträge nach Planmonat', 'backlog', 'planStock', 'KA_003'],
  ['KA-Q-BACKLOG-ERROR-MOVES', 'Fehlerklassen im Rückstand', 'backlog', 'table', 'KA_003'],
  ['KA-Q-BOOKING-ERROR-MOVES', 'Fehlerklassen der Buchungsdaten', 'booking', 'table', 'KA_006'],
  ['KA-Q-BACKLOG-CONTRACTS', 'Betroffene Verträge', 'backlog', 'kpi', 'KA_003'],
  ['KA-Q-BACKLOG-OVERDUE', 'Durchschnittliche Überfälligkeit', 'backlog', 'kpi', 'KA_003'],
  ['KA-Q-BACKLOG-LOCKED', 'Gesperrte Aufträge', 'backlog', 'kpi', 'KA_003'],
  ['KA-Q-BACKLOG-QUALITY', 'Gültigkeit von Vertrags-ID und Frist', 'backlog', 'table', 'KA_003'],
  ['KA-Q-BOOKING-CONTRACTS', 'Betroffene Verträge', 'booking', 'kpi', 'KA_006'],
  ['KA-Q-BOOKING-STATUS-MOVES', 'Bilanz der Statuswechsel', 'booking', 'table', 'KA_006'],
].map(([id, title, section, renderer, source]) => ({ id, title, section, metricRef: id, renderer, sources: [source],
  timeSemantics: 'snapshot', filterPolicy: 'capabilities_required_no_silent_ignore', missingData: 'not_available',
  defaultSize: renderer === 'kpi' ? { w: 3, h: 2 } : { w: 12, h: 4 }, implementationStatus: 'calculated' }));
const definitions = [...seed.registry, ...extension, ...snapshotWidgets];
export const registry = Object.fromEntries(definitions.map(widget => [widget.id, widget]));
if (Object.keys(registry).length !== definitions.length || seed.gridColumns !== 12) {
  fail('Die Widgetdefinitionen müssen eindeutig sein und ein Raster mit zwölf Spalten verwenden.');
}

export const standardLayouts: Record<Section, Placement[]> = seed.layouts;
export const primarySource: Record<Section, string> = { overview: 'KA_001 · KA_003 · KA_005 · KA_006', output: 'KA_001',
  backlog: 'KA_003', forecast: 'KA_005', booking: 'KA_006' };
const picks: Record<Section, string[]> = {
  overview: ['KA-W001', 'KA-W020', 'KA-W041', 'KA-W060', 'KA-W023', 'KA-W065'],
  output: ['KA-W001', 'KA-W002', 'KA-W003', 'KA-W014', 'KA-W005', 'KA-W007', 'KA-W011'],
  backlog: ['KA-W020', 'KA-W021', 'KA-W022', 'KA-W028', 'KA-W023', 'KA-W024', 'KA-W026', 'KA-W032'],
  forecast: ['KA-W060', 'KA-W065', 'KA-W074', 'KA-W069', 'KA-W073'],
  booking: ['KA-W040', 'KA-W041', 'KA-W042', 'KA-W043', 'KA-W044', 'KA-W045', 'KA-W051'],
};
export function defaultWidgets(section: Section) {
  const firstCharts = section === 'forecast' ? 0 : section === 'overview' ? 3 : 4;
  return picks[section].map((widgetId, index) => {
    if (index < firstCharts) return { widgetId, x: index * (12 / firstCharts), y: 0, w: 12 / firstCharts, h: 2 };
    const position = index - firstCharts;
    if (position === 0) return { widgetId, x: 0, y: firstCharts ? 2 : 0, w: 12, h: 4 };
    return { widgetId, x: (position - 1) % 2 * 6, y: (firstCharts ? 6 : 4) + Math.floor((position - 1) / 2) * 4, w: 6, h: 4 };
  });
}
const outputTiles = ['KA-W001', 'KA-Q-OUTPUT-CONTRACTS', 'KA-Q-OUTPUT-LAG-MEAN', 'KA-Q-OUTPUT-LAG-MEDIAN',
  'KA-Q-OUTPUT-RECEIVABLE', 'KA-Q-OUTPUT-CREDIT', 'KA-Q-OUTPUT-VOLUME', 'KA-Q-OUTPUT-AVERAGE'];
export const outputLayout: Placement[] = [
  ...outputTiles.map((widgetId, index) => ({ widgetId, x: (index % 4) * 3, y: Math.floor(index / 4) * 2, w: 3, h: 2 })),
  { widgetId: 'KA-W005', x: 0, y: 4, w: 9, h: 4 },
  { widgetId: 'KA-W014', x: 9, y: 4, w: 3, h: 4 },
  { widgetId: 'KA-Q-OUTPUT-LAG-TREND', x: 0, y: 8, w: 12, h: 4 },
  { widgetId: 'KA-Q-OUTPUT-HISTOGRAM', x: 0, y: 12, w: 6, h: 4 },
  { widgetId: 'KA-W007', x: 6, y: 12, w: 6, h: 4 },
];
export const outputDetails = [
  { title: 'Gesellschaften und Rechnungsbeträge', ids: ['KA-Q-OUTPUT-COMPANY-AMOUNTS', 'KA-Q-OUTPUT-COMPANY-COUNTS',
    'KA-Q-OUTPUT-COMPANY-TABLE', 'KA-Q-OUTPUT-VERSION-TABLE', 'KA-Q-OUTPUT-COVERAGE'] },
  { title: 'Latenzen je Kalenderwoche', ids: ['KA-Q-OUTPUT-LAG-WEEKS'] },
  { title: 'Datenqualität und Anlagezeitpunkt', ids: ['KA-Q-CREATED', 'KA-Q-OUTPUT-INPUTS', 'KA-W014', 'KA-Q-LAG', 'KA-Q-BOOKED'] },
];
export const alphaOverview: Placement[] = [
  { widgetId: 'KA-W020', x: 0, y: 0, w: 4, h: 2 },
  { widgetId: 'KA-W021', x: 4, y: 0, w: 4, h: 2 },
  { widgetId: 'KA-W022', x: 8, y: 0, w: 4, h: 2 },
  { widgetId: 'KA-W023', x: 0, y: 2, w: 7, h: 4 },
  { widgetId: 'KA-W024', x: 7, y: 2, w: 5, h: 4 },
  { widgetId: 'KA-W039', x: 0, y: 6, w: 6, h: 4 },
  { widgetId: 'KA-W028', x: 6, y: 6, w: 6, h: 4 },
];
const qualityTitles: Record<string, string> = { 'KA-Q-JOIN': 'Gemeinsame Auftrags-IDs', 'KA-Q-LAG': 'Latenz und Modellprüfung', 'KA-Q-ALTER': 'Abgleich Fristtage', 'KA-Q-CREATED': 'Rechnungen nach Anlagezeitpunkt',
  'KA-Q-ORDER-LINKS': 'Aufträge und offene Rechnungen', 'KA-Q-BOOKED': 'Abgänge und Gebucht-Beobachtungen' };
export const title = (id: string) => (registry[id]?.title ?? qualityTitles[id] ?? id)
  .replaceAll('Rueckstand', 'Rückstand').replaceAll('ueberfaellig', 'überfällig').replaceAll('Woechentliche', 'Wöchentliche')
  .replaceAll('veraenderung', 'veränderung').replaceAll('uebergaenge', 'übergänge').replaceAll('zukuenftig', 'zukünftig')
  .replaceAll('Kapazitaet', 'Kapazität').replaceAll('luecke', 'lücke').replaceAll('erfuellung', 'erfüllung').replaceAll('Faelle', 'Fälle')
  .replaceAll('Zustaendigkeit', 'Zuständigkeit');

export const unavailable: Readonly<Record<string, { reason: string; type: 'Fachfreigabe' | 'Datenquelle' | 'Technisch offen' }>> = {
  'KA-W026': { reason: 'Dynamische Fehlerkategorien benötigen eine einmalige lokale Prüfung und Freigabe ihrer öffentlichen Bezeichnung.', type: 'Fachfreigabe' },
  'KA-W027': { reason: 'Dynamische Fehlerkategorien benötigen eine einmalige lokale Prüfung und Freigabe ihrer öffentlichen Bezeichnung.', type: 'Fachfreigabe' },
  'KA-W031': { reason: 'KA_003 enthält keine Zuständigkeit.', type: 'Datenquelle' },
  'KA-W045': { reason: 'Original-Fehlertexte bleiben bis zur lokalen Freigabe ihrer öffentlichen Bezeichnung geschützt.', type: 'Fachfreigabe' },
  'KA-W049': { reason: 'Das bestätigte Finanzprofil gilt für gebuchte KA_001-Rechnungen. Eine Betragsdefinition für ungebuchte KA_006-Rechnungen ist gesondert offen.', type: 'Fachfreigabe' },
  'KA-W075': { reason: 'Beobachtete Abgänge sind auswertbar. Eine vergleichbare Latenzzuordnung ist fachlich offen. Bedingte Restlaufzeit und Intervallmodell sind technisch offen.', type: 'Technisch offen' },
};
export const availability = (id: string) => unavailable[id] ?? (kpis[id] ? undefined :
  { type: 'Technisch offen', reason: 'Diese Kennzahl ist in diesem Entwicklungsstand noch nicht angebunden.' } as const);

export const overlaps = (a: Placement, b: Placement) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export function checkedLayout(value: unknown): Placement[] {
  if (!Array.isArray(value) || value.length > definitions.length) return fail('Das Layout enthält zu viele Bausteine.');
  const result: Placement[] = [];
  for (const item of value) {
    if (!isRecord(item) || !hasKeys(item, ['widgetId', 'x', 'y', 'w', 'h']) ||
        typeof item.widgetId !== 'string' || !Object.hasOwn(registry, item.widgetId) ||
        ![item.x, item.y, item.w, item.h].every(Number.isSafeInteger) ||
        Number(item.x) < 0 || Number(item.y) < 0 || Number(item.w) < 2 || Number(item.h) < 2 ||
        Number(item.x) + Number(item.w) > 12 || Number(item.y) + Number(item.h) > 200 ||
        result.some(existing => existing.widgetId === item.widgetId || overlaps(existing, item as Placement))) {
      return fail('Das Layout enthält eine Überschneidung, einen doppelten Baustein oder eine Position außerhalb des Rasters.');
    }
    result.push(item as Placement);
  }
  return result;
}

// Version-2 public group widgets use the shared query engine. Old IDs and layouts
// remain registered; version-1 releases retain their original fixed facets.
export const cubeWidgetGroups: Record<string, { source: 'KA_001' | 'KA_003' | 'KA_005' | 'KA_006'; dimension: string; fields: string[]; history?: boolean }> = {
  'KA-W008': { source: 'KA_001', dimension: 'sector', fields: ['count'] },
  'KA-W009': { source: 'KA_001', dimension: 'company', fields: ['count'] },
  'KA-W010': { source: 'KA_001', dimension: 'version', fields: ['count'] },
  'KA-W026': { source: 'KA_003', dimension: 'error', fields: ['count'] },
  'KA-W027': { source: 'KA_003', dimension: 'error', fields: ['count'], history: true },
  'KA-W045': { source: 'KA_006', dimension: 'error', fields: ['count'] },
  'KA-W047': { source: 'KA_006', dimension: 'company', fields: ['errorStatus'] },
  'KA-W048': { source: 'KA_006', dimension: 'sector', fields: ['errorStatus'] },
  'KA-W061': { source: 'KA_005', dimension: 'sector', fields: ['count'] },
  'KA-W062': { source: 'KA_005', dimension: 'version', fields: ['count'] },
  'KA-W063': { source: 'KA_005', dimension: 'meter', fields: ['count'] },
};
for (const [prefix, source, fields] of [
  ['BACKLOG', 'KA_003', ['count', 'contracts']], ['BOOKING', 'KA_006', ['count', 'contracts']],
  ['FORECAST', 'KA_005', ['count', 'weight']],
] as const) for (const [suffix, dimension] of [['COMPANY', 'company'], ['VERSION', 'version'], ['INVOICE', 'invoice'], ['SECTOR', 'sector'], ['METER', 'meter']]) {
  const id = 'KA-Q-' + prefix + '-' + suffix;
  if (registry[id]) cubeWidgetGroups[id] = { source, dimension, fields: [...fields] };
}
for (const [suffix, dimension, fields] of [
  ['COMPANY-AMOUNTS', 'company', ['receivable', 'credit']], ['COMPANY-COUNTS', 'company', ['receivableCount', 'creditCount']],
  ['COMPANY-TABLE', 'company', ['count', 'contracts', 'volume', 'receivable', 'credit', 'mean']],
  ['VERSION-TABLE', 'version', ['count', 'contracts', 'volume', 'receivable', 'credit', 'mean']],
] as const) cubeWidgetGroups['KA-Q-OUTPUT-' + suffix] = { source: 'KA_001', dimension, fields: [...fields] };

// Versioned scalar query binding. Rendering is generic; the KPI definition owns
// source, measure, unit, grouping and the required public capability version.
export const cubeScalarWidgets: Record<string,{source:'KA_005';measure:string;label:string;unit:string;group:string;minimumCube:4;note:string}> = {
 'KA-W064':{source:'KA_005',measure:'termination',label:'Schlussrechnungspotenzial · geplante Vertragsenden',unit:'Verträge',group:'sector',minimumCube:4,note:'Gültige endliche künftige Vertragsenden, genau einmal gewichtet. 31.12.4999 ist offen / aktiv und niemals enthalten. Keine Addition zu regulären Terminen und keine Ersetzungsregel.'},
};

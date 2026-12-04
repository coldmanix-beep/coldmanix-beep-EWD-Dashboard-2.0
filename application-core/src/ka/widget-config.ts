import seed from '../../../docs/fachboards/kundenabrechnung/widget_registry_KA.json';
import { fail, hasKeys, isRecord } from '../contracts';
import { kpis } from './kpi';

export const sections = {
  overview: 'Übersicht', output: 'Rechnungsoutput', backlog: 'Überfällige Abrechnungsaufträge',
  forecast: 'Forecast', booking: 'Buchungsdaten fehlerhaft',
} as const;
export type Section = keyof typeof sections;
export type Placement = { widgetId: string; x: number; y: number; w: number; h: number };
export const registry = Object.fromEntries(seed.registry.map(widget => [widget.id, widget]));
if (Object.keys(registry).length !== 65 || seed.registry.length !== 65 || seed.gridColumns !== 12) {
  fail('Das Fachkonzept muss 65 eindeutige Widgets und ein Raster mit zwölf Spalten enthalten.');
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
  'KA-W008': { reason: 'Die Auswertung benötigt eine lokal freigegebene Sparte je Vertragsart.', type: 'Fachfreigabe' },
  'KA-W009': { reason: 'Die Auswertung benötigt die lokal freigegebene Zuordnung des gelieferten Felds zur Gesellschaft.', type: 'Fachfreigabe' },
  'KA-W010': { reason: 'Kennzahlen verwenden ausschließlich lokal freigegebene Gruppen für Vertragsversionen.', type: 'Fachfreigabe' },
  'KA-W012': { reason: 'Für Eurobeträge fehlen die bestätigte Währung, Vorzeichenregeln und Behandlung von Korrekturen.', type: 'Fachfreigabe' },
  'KA-W013': { reason: 'Die fachliche Zuordnung von Forderungen, Gutschriften und Stornos fehlt.', type: 'Fachfreigabe' },
  'KA-W026': { reason: 'Die zwei geschützten Basisklassen sind berechnet. Der fachliche Fehlerklassen-Katalog fehlt.', type: 'Fachfreigabe' },
  'KA-W027': { reason: 'Die zwei geschützten Basisklassen sind berechnet. Der fachliche Fehlerklassen-Katalog fehlt.', type: 'Fachfreigabe' },
  'KA-W031': { reason: 'KA_003 enthält keine Zuständigkeit.', type: 'Datenquelle' },
  'KA-W045': { reason: 'Die zwei geschützten Basisklassen sind berechnet. Das Fachmapping der KA_006-Fehlertexte fehlt.', type: 'Fachfreigabe' },
  'KA-W047': { reason: 'KA_006 enthält keine Gesellschaft. Die Auswertung benötigt eine lokal freigegebene Zuordnung.', type: 'Fachfreigabe' },
  'KA-W048': { reason: 'KA_006 enthält keine Sparte. Die Auswertung benötigt eine lokal freigegebene Zuordnung.', type: 'Fachfreigabe' },
  'KA-W049': { reason: 'Die fachliche Währungs-, Vorzeichen- und Summenfreigabe fehlt.', type: 'Fachfreigabe' },
  'KA-W061': { reason: 'In KA_005 fehlt die fachlich bestätigte Zuordnung von Vertragsart zur Sparte.', type: 'Fachfreigabe' },
  'KA-W062': { reason: 'Kennzahlen verwenden ausschließlich lokal freigegebene Gruppen für Vertragsversionen.', type: 'Fachfreigabe' },
  'KA-W063': { reason: 'Für die Veröffentlichung der gelieferten Ablesearten fehlt ein freigegebener öffentlicher Katalog.', type: 'Fachfreigabe' },
  'KA-W075': { reason: 'Beobachtete Abgänge sind auswertbar. Eine vergleichbare Latenzzuordnung ist fachlich offen. Bedingte Restlaufzeit und Intervallmodell sind technisch offen.', type: 'Technisch offen' },
};
export const availability = (id: string) => unavailable[id] ?? (kpis[id] ? undefined :
  { type: 'Technisch offen', reason: 'Diese Kennzahl ist in diesem Entwicklungsstand noch nicht angebunden.' } as const);

export const overlaps = (a: Placement, b: Placement) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export function checkedLayout(value: unknown): Placement[] {
  if (!Array.isArray(value) || value.length > 65) return fail('Das Layout enthält zu viele Bausteine.');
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

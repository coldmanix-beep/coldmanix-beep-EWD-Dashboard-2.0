import seed from '../../../docs/fachboards/kundenabrechnung/widget_registry_KA.json';
import { fail, hasKeys, isRecord } from '../contracts';
import { kpis } from './kpi';

export const sections = {
  overview: 'KA-Übersicht', output: 'Rechnungsoutput', backlog: 'Rückstandsmanagement',
  booking: 'Buchungsmonitor', forecast: 'Forecast und Einsatzplanung',
} as const;
export type Section = keyof typeof sections;
export type Placement = { widgetId: string; x: number; y: number; w: number; h: number };
export const registry = Object.fromEntries(seed.registry.map(widget => [widget.id, widget]));
if (Object.keys(registry).length !== 65 || seed.registry.length !== 65 || seed.gridColumns !== 12) {
  fail('Das Fachkonzept muss 65 eindeutige Widgets und ein Raster mit zwölf Spalten enthalten.');
}

export const standardLayouts: Record<Section, Placement[]> = seed.layouts;
export const alphaOverview: Placement[] = [
  { widgetId: 'KA-W020', x: 0, y: 0, w: 4, h: 2 },
  { widgetId: 'KA-W021', x: 4, y: 0, w: 4, h: 2 },
  { widgetId: 'KA-W022', x: 8, y: 0, w: 4, h: 2 },
  { widgetId: 'KA-W023', x: 0, y: 2, w: 7, h: 4 },
  { widgetId: 'KA-W024', x: 7, y: 2, w: 5, h: 4 },
  { widgetId: 'KA-W039', x: 0, y: 6, w: 6, h: 4 },
  { widgetId: 'KA-W028', x: 6, y: 6, w: 6, h: 4 },
];
const qualityTitles: Record<string, string> = { 'KA-Q-JOIN': 'Gemeinsame Auftrags-IDs', 'KA-Q-LAG': 'Latenz und Modellprüfung', 'KA-Q-ALTER': 'Abgleich Fristtage' };
export const title = (id: string) => (registry[id]?.title ?? qualityTitles[id] ?? id)
  .replaceAll('Rueckstand', 'Rückstand').replaceAll('ueberfaellig', 'überfällig').replaceAll('Woechentliche', 'Wöchentliche')
  .replaceAll('veraenderung', 'veränderung').replaceAll('uebergaenge', 'übergänge').replaceAll('zukuenftig', 'zukünftig')
  .replaceAll('Kapazitaet', 'Kapazität').replaceAll('luecke', 'lücke').replaceAll('erfuellung', 'erfüllung').replaceAll('Faelle', 'Fälle')
  .replaceAll('Zustaendigkeit', 'Zuständigkeit');

export const unavailable: Readonly<Record<string, { reason: string; type: 'Fachfreigabe' | 'Datenquelle' | 'Technisch offen' }>> = {
  'KA-W008': { reason: 'In KA_001 fehlt eine bestätigte Zuordnung von Vertragsart zur Sparte.', type: 'Fachfreigabe' },
  'KA-W009': { reason: 'Zur Gesellschaft fehlt ein freigegebenes Mapping aus KA_001.', type: 'Fachfreigabe' },
  'KA-W010': { reason: 'Die fachliche Freigabe zur Veröffentlichung der gelieferten Vertragsversionen fehlt.', type: 'Fachfreigabe' },
  'KA-W012': { reason: 'Für Eurobeträge fehlen die bestätigte Währung, Vorzeichenregeln und Behandlung von Korrekturen.', type: 'Fachfreigabe' },
  'KA-W013': { reason: 'Die fachliche Zuordnung von Forderungen, Gutschriften und Stornos fehlt.', type: 'Fachfreigabe' },
  'KA-W026': { reason: 'Die zwei geschützten Basisklassen sind berechnet. Der fachliche Fehlerklassen-Katalog fehlt.', type: 'Fachfreigabe' },
  'KA-W027': { reason: 'Die zwei geschützten Basisklassen sind berechnet. Der fachliche Fehlerklassen-Katalog fehlt.', type: 'Fachfreigabe' },
  'KA-W031': { reason: 'KA_003 enthält keine Zuständigkeit.', type: 'Datenquelle' },
  'KA-W045': { reason: 'Die zwei geschützten Basisklassen sind berechnet. Das Fachmapping der KA_006-Fehlertexte fehlt.', type: 'Fachfreigabe' },
  'KA-W047': { reason: 'KA_006 enthält keine Gesellschaft. Ein geprüftes Mapping fehlt.', type: 'Fachfreigabe' },
  'KA-W048': { reason: 'KA_006 enthält keine Sparte. Ein geprüftes Mapping fehlt.', type: 'Fachfreigabe' },
  'KA-W049': { reason: 'Die fachliche Währungs-, Vorzeichen- und Summenfreigabe fehlt.', type: 'Fachfreigabe' },
  'KA-W061': { reason: 'In KA_005 fehlt die fachlich bestätigte Zuordnung von Vertragsart zur Sparte.', type: 'Fachfreigabe' },
  'KA-W062': { reason: 'Die fachliche Freigabe zur Veröffentlichung der gelieferten Vertragsversionen fehlt.', type: 'Fachfreigabe' },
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

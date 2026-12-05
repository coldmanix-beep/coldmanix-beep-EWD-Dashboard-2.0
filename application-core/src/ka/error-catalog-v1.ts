// Internal EWD families, NOT FirstSale error numbers. Only static approved
// headings are published. Original messages and dynamic details stay private.
export const errorCatalogVersion = 'ka-errors-2026-12-05.1';
export type ErrorRule = { code: string; kind: 'KA_003' | 'KA_006'; label: string; cluster: string; aliases: string[]; mode: 'exact' | 'heading'; revision: string; priority: number };
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase('de').replace(/<>/g, '≠').replace(/\s*\/\s*/g, '/').replace(/[\s\u00a0]+/g, ' ').trim();
const groups003: [string, string, string[]][] = [
  ['Messwerte fehlen', 'Messung', ['fehlende Messwerte', 'Messwerte fehlen']],
  ['Vorherige Rechnung nicht gestellt', 'Rechnung', ['vorherige Rechnung nicht gestellt']],
  ['Buchungsdaten fehlerhaft', 'Buchung', ['Buchungsdaten fehlerhaft']],
  ['Zähler fehlen / Zählerüberläufe', 'Messung', ['fehlende Zähler', 'Zählerüberläufe', 'fehlende Zähler/Zählerüberläufe']],
  ['Eigener Tarif ≠ Zähler', 'Tarif', ['eigener Tarif <> Zähler', 'eigener Tarif ungleich Zähler', 'eigener Tarif ≠ Zähler']],
  ['Lastprofilzeitreihen fehlen', 'Messung', ['fehlende Lastprofilzeitreihen', 'Lastprofilzeitreihen fehlen']],
  ['Speicherplatz', 'Technik', ['Speicherplatz']], ['Zählpunktzuordnung', 'Messung', ['Zählpunktzuordnung']],
  ['Gemeinsame Messung', 'Messung', ['gemeinsame Messung']], ['Brennwert / Zustandszahl', 'Messung', ['Brennwert/Zustandszahl', 'Brennwert', 'Zustandszahl']],
  ['Wandlerfaktor', 'Messung', ['Wandlerfaktor']], ['Tarifzeitzuordnung', 'Tarif', ['Tarifzeitzuordnung']],
  ['Prognoseberechnung', 'Planung', ['Prognoseberechnung']], ['Preisblätter / Abschläge fehlen', 'Tarif', ['fehlende Preisblätter/Abschläge', 'fehlende Preisblätter', 'fehlende Abschläge']],
  ['Makrofehler', 'Technik', ['Makrofehler']], ['Sonstige', 'Sonstige', ['Sonstige']],
];
const groups006: [string, string, string[]][] = [
  ['MSB-Artikel und Rechnungsteile', 'Artikel', ['MSB-Artikel', 'MSB Artikel']],
  ['Mengenabweichung NSH / NN', 'Mengen', ['Mengenabweichung NSH', 'Mengenabweichung NN', 'Mengenabweichung NSH/NN']],
  ['Netzentgelte fehlen', 'Netzentgelte', ['fehlende Netzentgelte', 'Netzentgelte fehlen']],
  ['Vertriebsprognose unplausibel / negativ', 'Prognose', ['unplausible Vertriebsprognose', 'negative Vertriebsprognose']],
  ['Abschlagsauflösung negativ / Abschlag unplausibel', 'Abschläge', ['negative Abschlagsauflösung', 'unplausibler Abschlag']],
  ['Doppelte Netzentgelte', 'Netzentgelte', ['doppelte Netzentgelte']],
  ['Mengenabweichung Zählerstand / Zeitreihe', 'Mengen', ['Mengenabweichung Zählerstandsdifferenz', 'Mengenabweichung Zeitreihe']],
  ['Artikel Netznutzung AP / GP', 'Artikel', ['Artikel Netznutzung AP', 'Artikel Netznutzung GP']],
  ['Messstellenbetrieb', 'Artikel', ['Messstellenbetrieb']], ['Konzessionsabgabe', 'Artikel', ['Konzessionsabgabe']],
  ['KWKG / Offshore / StromNEV', 'Artikel', ['KWKG', 'Offshore', 'StromNEV']],
  ['Vorgängerrechnung fehlt', 'Rechnung', ['keine Vorgängerrechnung', 'Vorgängerrechnung fehlt']],
  ['Stromsteuer fehlt', 'Steuern', ['Stromsteuer fehlt', 'fehlende Stromsteuer']],
  ['Wirkarbeit fehlt', 'Mengen', ['keine Wirkarbeit', 'Wirkarbeit fehlt']],
];
export const errorCatalog: ErrorRule[] = (['KA_003', 'KA_006'] as const).flatMap(kind => (kind === 'KA_003' ? groups003 : groups006).map(([label, cluster, aliases], index) => ({
  code: 'EWD-' + kind + '-' + String(index + 1).padStart(2, '0'), kind, label, cluster, aliases,
  mode: kind === 'KA_003' ? 'exact' as const : 'heading' as const, revision: errorCatalogVersion, priority: index + 1,
})));
export const unknownError = 'Unbekannter Fehler · lokal prüfen';
export const blockedError = 'Nicht freigegebener Fehlergrund';
export const emptyError = 'Ohne Fehlergrund';
export function classifyErrors(kind: 'KA_003' | 'KA_006', original: string) {
  const text = normalize(original);
  if (!text) return { labels: [emptyError], clusters: [emptyError], codes: [] as string[], state: 'empty' as const };
  // Anchored at a message heading (line/# boundary), never interpret an article
  // list or an arbitrary detail containing a family word as a new error.
  const headings = original.split(/[#\r\n]+/).map(normalize).filter(Boolean);
  const articleContext = kind === 'KA_006' && headings.some(line => /^(msb-artikel|msb artikel|artikel netznutzung)/.test(line));
  const ambiguous = articleContext && headings.some(line => ['messstellenbetrieb','konzessionsabgabe','kwkg','offshore','stromnev'].includes(line));
  const rules = errorCatalog.filter(rule => rule.kind === kind && rule.aliases.some(alias => {
    const needle = normalize(alias);
    return rule.mode === 'exact' ? text === needle : headings.some(line => !(ambiguous && ['messstellenbetrieb','konzessionsabgabe','kwkg','offshore','stromnev'].includes(line)) && (line === needle || line.startsWith(needle + ':') || line.startsWith(needle + ' ') || line.startsWith(needle + ' –') || line.startsWith(needle + ' -') || line.startsWith(needle + '/')));
  }));
  const blocked = !rules.length && /@|https?:|[<>]|\b\d{8,}\b/i.test(original);
  if (blocked) return { labels: [blockedError], clusters: [blockedError], codes: [] as string[], state: 'blocked' as const };
  return { labels: rules.length ? [...new Set([...rules.map(r => r.label), ...(ambiguous ? [unknownError] : [])])].sort() : [unknownError],
    clusters: rules.length ? [...new Set([...rules.map(r => r.cluster), ...(ambiguous ? [unknownError] : [])])].sort() : [unknownError],
    codes: rules.map(r => r.code).sort(), state: ambiguous ? 'partial' as const : rules.length ? 'known' as const : 'unknown' as const };
}
export const publicErrorLabels = new Set([emptyError, unknownError, blockedError, ...errorCatalog.map(r => r.label)]);
export const publicErrorClusters = new Set([emptyError, unknownError, blockedError, 'Lokal freigegebene Fehlergruppe', ...errorCatalog.map(r => r.cluster)]);

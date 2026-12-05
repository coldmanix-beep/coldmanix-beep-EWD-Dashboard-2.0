// Internal EWD families, NOT FirstSale error numbers. Only static approved
// headings are published. Original messages and dynamic details stay private.
export const errorCatalogVersion = 'ka-errors-2026-12-05.2';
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
// Explicit approved wording variants, anchored; no arbitrary substring matching.
const variants: Record<string,string[]> = {
 'KA_003-01':['Messwerte sind nicht vorhanden','Es fehlen Messwerte'],
 'KA_003-02':['Vorgängerrechnung fehlt','Vorgängerrechnung wurde nicht gestellt','Die vorherige Rechnung wurde nicht gestellt'],
 'KA_003-04':['Zähler fehlt','Zählerüberlauf','Zähler fehlen','Zähler fehlen/Zählerüberläufe'],
 'KA_003-05':['Tarif und Zähler passen nicht zusammen'],
 'KA_003-06':['Lastprofilzeitreihen sind nicht vorhanden','Lastprofile fehlen'],
 'KA_003-08':['Zählpunktzuordnung fehlt'], 'KA_003-10':['Brennwert fehlt','Zustandszahl fehlt'],
 'KA_003-11':['Wandlerfaktor fehlt','Wandlerfaktor falsch'], 'KA_003-12':['Tarifzeitzuordnung fehlt'],
 'KA_003-13':['Prognose kann nicht berechnet werden'],
 'KA_006-01':['MSB-Artikel passen nicht zu Rechnungsteilen','MSB-Artikel passen nicht zu den Rechnungsteilen','Rechnungsteile passen nicht zu MSB-Artikeln'],
 'KA_006-02':['Mengenabweichung zwischen NSH und NN'],
 'KA_006-03':['Es fehlen Netzentgelte','Netzentgelte sind nicht vorhanden'],
 'KA_006-04':['Vertriebsprognose ist unplausibel','Vertriebsprognose ist negativ'],
 'KA_006-05':['Abschlagsauflösung ist negativ','Abschlag ist unplausibel'],
 'KA_006-06':['Netzentgelte sind doppelt','Netzentgelte doppelt vorhanden'],
 'KA_006-07':['Mengenabweichung zwischen Zählerstand und Zeitreihe'],
 'KA_006-12':['Vorgängerrechnung ist nicht vorhanden'],
 'KA_006-13':['Stromsteuer ist nicht vorhanden'], 'KA_006-14':['Wirkarbeit ist nicht vorhanden'],
};
for(const rule of errorCatalog){rule.aliases.push(...(variants[rule.code.slice(4)]??[]));if(!rule.aliases.includes(rule.label))rule.aliases.push(rule.label);}
export function classifyErrors(kind: 'KA_003'|'KA_006', original: string) {
 const clean=(line:string)=>normalize(line.replace(/[.!?]+$/,'')).replace(/^(?:tk|fehler|fehlermeldung)(?:\s*[:–-]\s*|\s+)/,'');
 const fragments=original.split(/[;#\r\n]+|(?<=[.!?])\s+(?=[A-ZÄÖÜ])/).map(clean).filter(Boolean);
 if(!fragments.length)return {labels:[emptyError],clusters:[emptyError],codes:[] as string[],state:'empty' as const,messages:[] as {code:string|null;state:string}[]};
 const rules=errorCatalog.filter(r=>r.kind===kind),found=new Map<string,ErrorRule>(),messages:{code:string|null;state:string}[]=[];
 let articleContext=false;
 for(const fragment of fragments){
  const articleDetail=articleContext&&/^(?:artikel(?:nummer)?|ap|gp|menge|betrag|zeitraum|details?|nr\.)\b|^\d+[\s:=-]/i.test(fragment);
  if(articleDetail)continue;
  const ambiguous:boolean=articleContext&&['messstellenbetrieb','konzessionsabgabe','kwkg','offshore','stromnev'].includes(fragment);
  const matches:ErrorRule[]=ambiguous?[]:rules.filter(rule=>rule.aliases.some(alias=>{const n=normalize(alias);return fragment===n||fragment.startsWith(n+':')||fragment.startsWith(n+' –')||fragment.startsWith(n+' -')||kind==='KA_006'&&(fragment.startsWith(n+' ')||fragment.startsWith(n+'/'));}));
  if(matches.length){for(const rule of matches){found.set(rule.code,rule);messages.push({code:rule.code,state:'known'});}articleContext=matches.some(r=>['EWD-KA_006-01','EWD-KA_006-08'].includes(r.code));}
  else {messages.push({code:null,state:/@|https?:|[<>]|\b\d{8,}\b/i.test(fragment)?'blocked':'unknown'});articleContext=false;}
 }
 const unknown=messages.some(m=>m.state==='unknown'),blocked=messages.some(m=>m.state==='blocked');
 const labels=[...found.values()].map(r=>r.label),clusters=[...found.values()].map(r=>r.cluster);
 if(unknown){labels.push(unknownError);clusters.push(unknownError);}if(blocked){labels.push(blockedError);clusters.push(blockedError);}
 return {labels:[...new Set(labels)].sort(),clusters:[...new Set(clusters)].sort(),codes:[...found.keys()].sort(),state:found.size?(unknown||blocked?'partial' as const:'known' as const):blocked?'blocked' as const:'unknown' as const,messages};
}
export const publicErrorLabels = new Set([emptyError, unknownError, blockedError, ...errorCatalog.map(r => r.label)]);
export const publicErrorClusters = new Set([emptyError, unknownError, blockedError, 'Lokal freigegebene Fehlergruppe', ...errorCatalog.map(r => r.cluster)]);

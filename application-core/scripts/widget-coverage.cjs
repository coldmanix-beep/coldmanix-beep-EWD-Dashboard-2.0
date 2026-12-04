'use strict';

const { registry, title, availability, sections, primarySource } = require('../dist/ka/test/widget-config.cjs');
const { kpis } = require('../dist/ka/test/kpi.cjs');

const escape = text => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');
const detailed = process.argv.includes('--sideboards');
const head = ['ID', 'Baustein', ...(detailed ? ['Fachliche Heimat', 'Primärquelle', 'Darstellung'] : []),
  'Quellen', 'Status', 'Berechnung oder offene Voraussetzung'];
console.log('# KA-Fachboard · Abdeckung der 65 Widget-Definitionen\n');
console.log('Die Statusangaben stammen aus derselben Registry wie die Anwendung. „Berechnet“ setzt passende importierte Daten voraus. Szenarien und Teilfunktionen sind ausdrücklich gekennzeichnet.\n');
console.log('| ' + head.join(' | ') + ' |');
console.log('| ' + head.map(() => '---').join(' | ') + ' |');
const counts = { complete: 0, partial: 0, external: 0, technical: 0 };
for (const [id, widget] of Object.entries(registry)) {
  const definition = kpis[id];
  const missing = availability(id);
  const status = definition ? missing ? 'Teilfunktion, ' + missing.type : 'Berechnet' : missing.type;
  counts[definition ? missing ? 'partial' : 'complete' : missing.type === 'Technisch offen' ? 'technical' : 'external']++;
  const notes = [definition?.note, missing?.reason].filter(Boolean).join(' ');
  console.log('| ' + [id, title(id), ...(detailed ? [sections[widget.section], primarySource[widget.section], widget.renderer] : []),
    widget.sources.join(', '), status, notes].map(escape).join(' | ') + ' |');
}
console.log('\nErgebnis der Registry-Auswertung: ' + counts.complete + ' berechnet, ' + counts.partial + ' Teilfunktionen, ' +
  counts.external + ' ohne Ergebnis wegen fachlicher Freigabe oder fehlender Quelle, ' +
  counts.technical + ' ohne Anbindung aus technischen Gründen.');

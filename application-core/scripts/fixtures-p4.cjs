'use strict';

const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { csv, name, values } = require('./fixtures-ka.cjs');
const forecastReference = require('../../docs/fachboards/kundenabrechnung/forecast_reference.synthetic.json');
const { order, invoice, forecast } = values;

const oversight = ['2028-01-03', '2028-01-10', '2028-01-31'];
const first = Array.from({ length: 10 }, (_, index) => order('SYN-KA' + (index + 1), 'SYN-V' + (index + 1),
  { Sparte: index % 2 ? 'Strom' : 'Gas', Rechnungsart: index % 2 ? 'JVA' : 'Turnusrechnung',
    Abrechnungsdatum: '31.12.2027', 'Überfällig Am': '01.01.2028', Gesellschaft: index % 2 ? 'SYN-Nord' : 'SYN-Süd' }));
const after = [{ ...first[0], Fehlergrund: 'Synthetische Prüfung nötig', Abrechnungssperre: 'Ja' }, ...first.slice(1, 7),
  { ...first[8], AbrechnungID: 'SYN-KA11' }, { ...first[9], AbrechnungID: 'SYN-KA12' }];
const report = '2028-01-31';
const issued = (index, date = '20.01.2028', type = 'BASE', extra = {}) => invoice('SYN-R' + index, 'SYN-KA' + index, 'SYN-V' + index, date, {
  BIS: '31.12.2027', VON: '01.12.2027', RECHNUNGSSTATUS: 'Gebucht', EXPORT_TYP: type, RECHNUNGSART: index % 2 ? 'JVA' : 'Turnusrechnung', ...extra,
});
const base = Array.from({ length: 10 }, (_, index) => issued(index + 1, '08.01.2028'));
const delta = [issued(1, '20.01.2028', 'DELTA'), issued(2, '21.01.2028', 'DELTA'),
  issued(11, '10.02.2028', 'DELTA'), issued(12, '11.02.2028', 'DELTA')];
const bookingStatuses = ['Buchungsdaten fehlerhaft', 'geprüft hat Fehler', 'geprüft hat Fehler', 'Prognose', 'Entwurf', 'für Buchung'];
const booking = bookingStatuses.map((status, i) => issued(i + 100, '31.01.2028', 'BASE', {
  RECHNUNGSSTATUS: status, ABRAUFTRAGID: ['SYN-KA1', 'SYN-KA1', 'SYN-KA2', 'SYN-KA50', 'SYN-KA51', ''][i],
  VERTRAGSID: ['SYN-V1', 'SYN-V1', 'SYN-V2', 'SYN-V50', 'SYN-V51', ''][i],
  FEHLERGRUND: i < 3 ? 'Synthetischer Originaltext' : '',
}));
const german = iso => iso.split('-').reverse().join('.');
const terms = forecastReference.rows.map(item => forecast(item.ANZAHL_VERTRAEGE, item.FRIST, {
  VERTRAGSBEGINN: german(item.VERTRAGSBEGINN), VERTRAGSENDE: german(item.VERTRAGSENDE),
}));
const p4 = [
  ['KA_003', oversight[0], first],
  ['KA_003', oversight[1], after],
  ['KA_003', report, [...after.slice(0, -1), first[7]]],
  ['KA_001', '2028-01-15', base],
  ['KA_001', report, delta],
  ['KA_005', forecastReference.snapshot, terms],
  ['KA_006', report, booking],
];
if (require.main === module) {
  const target = join(__dirname, '../fixtures/ka/Fachboard');
  mkdirSync(target, { recursive: true });
  for (const [kind, date, rows] of p4) writeFileSync(join(target, name(kind, date)), csv(kind, rows));
}
module.exports = { p4, issued, forecastReference };

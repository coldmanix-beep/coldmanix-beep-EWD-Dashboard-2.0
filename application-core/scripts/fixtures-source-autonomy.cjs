'use strict';

const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { csv, name, values } = require('./fixtures-ka.cjs');

const invoice = (id, day, extra = {}) => values.invoice(id, 'SYN-A1', 'SYN-V1', day, {
  EXPORT_TYP: 'DELTA', RECHNUNGSSTATUS: 'Gebucht', BIS: '31.12.2027', LATENZ_RECHNUNG_TAGE: '3', ...extra,
});
const initial = {
  KA_001: ['2028-01-03', [
    invoice('SYN-R1', '03.01.2028', { EXPORT_TYP: 'BASE', RECHNUNGSART: 'Turnusrechnung', GESAMTRECHNUNG: '15,00' }),
    invoice('SYN-R2', '03.01.2028', { EXPORT_TYP: 'BASE', RECHNUNGSART: 'Schlussrechnung',
      'Gutschrift/Forderung': 'Guthaben', GESAMTRECHNUNG: '2,50' }),
    invoice('SYN-R3', '03.01.2028', { EXPORT_TYP: 'BASE', 'Gutschrift/Forderung': '', GESAMTRECHNUNG: '0,00' }),
  ]],
  KA_003: ['2028-01-11', [
    values.order('SYN-A1', 'SYN-V1', { Abrechnungsmonat: '2028.01', 'Überfällig in Monaten': '< 3 Monate', Rechnungsart: 'JVA',
      'Überfällig Am': '01.01.2028', 'Überfälligkeit IN Tagen': '9' }),
    values.order('SYN-A2', 'SYN-V2', { Abrechnungsmonat: '2027-12', 'Überfällig in Monaten': '3 - 6 Monate', Rechnungsart: 'SR',
      'Überfällig Am': '01.10.2027', 'Überfälligkeit IN Tagen': '102', Fehlergrund: 'SYN Prüfung' }),
  ]],
  KA_005: ['2028-01-17', [
    values.forecast(7, 'zum Monatsende', { VERTRAGSENDE: '31.12.4999', ABLESEART: '', VERTRAGSART: 'SYN Wärme' }),
    values.forecast(3, 'FIX zum 01.02.', { VERTRAGSENDE: '01.01.2030' }),
    values.forecast(2, 'SA zum 15.03.', { VERTRAGSENDE: '01.01.2030' }),
    values.forecast(4, 'zum Monatszweiten'), values.forecast(5, 'SLP_Endrechnung_IntervallTerm'),
    values.forecast(6, 'jährlich 1. Aug Stellfrist'), values.forecast(8, 'unendlich'),
  ]],
  KA_006: ['2028-01-25', [
    invoice('SYN-B1', '10.01.2028', { EXPORT_TYP: 'SNAPSHOT', ANGELEGTAM: '10.01.2028 09:00',
      RECHNUNGSSTATUS: 'Buchungsdaten vorbereitet', RECHNUNGSART: 'Schlussrechnung', FEHLERGRUND: '', RESTBETRAG: '' }),
    invoice('SYN-B2', '10.01.2028', { EXPORT_TYP: 'SNAPSHOT', ANGELEGTAM: '10.01.2028 09:00:21',
      RECHNUNGSSTATUS: 'Buchungsdaten fehlerhaft', FEHLERGRUND: 'SYN Prüfung', 'Gutschrift/Forderung': '' }),
  ]],
};
const variants = [
  ['KA_001', '2028-01-10', [
    invoice('SYN-R1', '05.01.2028', { 'Gutschrift/Forderung': 'Forderung', GESAMTRECHNUNG: '16,00' }),
    invoice('SYN-R4', '01.02.2028', { 'Gutschrift/Forderung': 'Guthaben', GESAMTRECHNUNG: '12,00' }),
  ], '(1)'],
  ['KA_003', '2028-01-12', initial.KA_003[1], ' (2)'],
  ['KA_005', '2028-01-09', initial.KA_005[1], ' (3)'],
  ['KA_006', '2028-01-26', initial.KA_006[1].map(row => row.RECHNUNGSID === 'SYN-B1' ?
    { ...row, ANGELEGTAM: '10.01.2028 09:00:00', RECHNUNGSSTATUS: ' Buchungsdaten vorbereitet ' } : row), ''],
];
const make = (kind, day, rows, suffix = '', legacy = false) => {
  const text = csv(kind, rows);
  const buffer = legacy ? Buffer.from(text, 'latin1') :
    Buffer.from(kind === 'KA_003' ? '\ufeff' + text : text);
  return [name(kind, day).replace(/\.csv$/, suffix + '.csv'), buffer];
};
const singles = Object.entries(initial).map(([kind, [day, rows]]) => make(kind, day, rows, '', kind === 'KA_005'));
const mixed = variants.map(args => make(...args, args[0] === 'KA_005'));
const malformed = [name('KA_006', '2028-02-01'), Buffer.from('Synthetische defekte CSV;Feld\r\n')];

if (require.main === module) {
  const base = join(__dirname, '../fixtures/ka/Quellenautonomie');
  for (const [directory, files] of [['Einzelquellen', singles], ['Gemischt', [...mixed, malformed]]]) {
    const target = join(base, directory);
    mkdirSync(target, { recursive: true });
    for (const [file, bytes] of files) writeFileSync(join(target, file), bytes);
  }
}
module.exports = { singles, mixed, malformed };

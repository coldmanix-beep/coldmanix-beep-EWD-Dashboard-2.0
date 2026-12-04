'use strict';

const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { csv, name, values } = require('./fixtures-ka.cjs');
const { date, isoWeek } = require('../dist/ka/test/locale.cjs');
const groups = [];
for (let week = 0; week < 14; week++) {
  if (week === 4) continue;
  const day = new Date(Date.UTC(2028, 0, 3 + 7 * week)).toISOString().slice(0, 10);
  const local = date(day);
  const [, kw, year] = /^KW (\d+) \/ (\d+)$/.exec(isoWeek(day));
  const invoice = (i, extra = {}) => values.invoice('SYN-R' + week + '-' + i, 'SYN-A' + (i + week), 'SYN-V' + (i + week), local, {
    JAHR: year, KALENDERWOCHE: kw, ANGELEGT_JAHR: year, ANGELEGT_KW: kw, RECHNUNGSSTATUS: 'Gebucht', EXPORT_TYP: week ? 'DELTA' : 'BASE', ANGELEGTAM: local + ' 09:00:00',
    BIS: date(new Date(Date.parse(day) - 7 * 86400000).toISOString().slice(0, 10)), LATENZ_RECHNUNG_TAGE: '7',
    RECHNUNGSART: ['JVA', 'Turnusrechnung', 'SR'][i % 3], VERTRAGSART: ['SYN-STROM', 'SYN-GAS'][i % 2],
    VERTRAGSVERSION: i % 2 === 0 ? '02' : '03', ...extra,
  });
  const result = [
    ['KA_001', Array.from({ length: 31 + ((week * 11) % 35) }, (_, i) => invoice(i))],
    ['KA_003', Array.from({ length: 18 + ((week * 9) % 25) }, (_, i) => values.order('SYN-A' + (i + week), 'SYN-V' + (i + week), {
      Abrechnungsdatum: local, 'Überfällig Am': local, 'Überfälligkeit IN Tagen': '0', Sparte: i % 2 ? 'Gas' : 'Strom',
      Rechnungsart: i % 2 ? 'JVA' : 'Turnusrechnung', Fehlergrund: i % (2 + week % 4) ? 'SYNTHETISCH · Regel ' + i % 7 : '',
      Abrechnungssperre: i % 7 ? 'Nein' : 'Ja',
    }))],
    ['KA_005', [
      values.forecast(55 + week * 4, 'zum Monatsende', { VERTRAGSENDE: '30.06.2030' }),
      values.forecast(12 + week * 2, 'FIX zum 01.02.', { VERTRAGSENDE: '30.06.2030' }),
      values.forecast(19 + week * 3, 'SA zum 15.03.', { VERTRAGSENDE: '30.06.2030' }),
      values.forecast(7 + week, 'unendlich', { VERTRAGSENDE: '30.06.2030' }),
    ]],
    ['KA_006', Array.from({ length: 9 + ((week * 5) % 12) }, (_, i) => invoice(i, {
      RECHNUNGSID: 'SYN-OFFEN-' + (i + week), RECHNUNGSSTATUS: ['Buchungsdaten fehlerhaft', 'geprüft hat Fehler', 'Prognose', 'Entwurf', 'für Buchung'][i % 5],
      FEHLERGRUND: i % 2 ? 'SYNTHETISCH · Problem ' + i % 5 : '',
    }))],
  ];
  groups.push(result.map(([kind, rows]) => [name(kind, day), csv(kind, rows)]));
}
if (require.main === module) {
  function put(directory, files) {
    const target = join(__dirname, '../fixtures/ka/Wochenlauf', directory);
    mkdirSync(target, { recursive: true });
    for (const [file, text] of files) writeFileSync(join(target, file), text);
  }
  put('Erstimport', groups.slice(0, -1).flat());
  put('Folgewoche', groups.at(-1));
}
module.exports = { groups };

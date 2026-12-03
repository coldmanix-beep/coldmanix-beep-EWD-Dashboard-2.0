'use strict';

const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { adapters } = require('../dist/ka/test/schema.cjs');
const root = join(__dirname, '../fixtures/ka');
const values = {
  invoice: (invoice, order, contract, date, detail = {}) => ({
    ANGELEGTAM: date + ' 09:00:00', JAHR: '2026', KALENDERWOCHE: '46', ANGELEGT_JAHR: '2026', ANGELEGT_KW: '46',
    RECHNUNGSID: invoice, ABRAUFTRAGID: order, RECHNUNG: 'SYN-RN', RECHNUNGSDATUM: date,
    RECHNUNGSSTATUS: 'Test erstellt', VON: '01.10.2026', BIS: '31.10.2026', GESAMTSUMME: '1.234,56',
    GESAMTSTEUERN: '0,19', GESAMTRECHNUNG: '1.234,75', RESTBETRAG: '0,00', VERTRAGSID: contract,
    VERTRAG: 'SYN-VERTRAG', VERTRAGSVERSION: '0001', VERTRAGSART: 'Testvertrag', VERTRAGSBEGINN: '01.01.2026',
    VERTRAGSENDE: '31.12.4999', LIEFERANT: 'SYN-LIEFERANT', 'Gutschrift/Forderung': 'Forderung',
    RECHNUNGSART: 'Test', EXPORT_GRUND: 'Synthetischer Export; Grund "Prüfung"',
    LATENZ_RECHNUNG_TAGE: '2', LATENZ_NACH_ANLAGE_TAGE: '1', EXPORT_TYP: 'SYN-EXPORT', ...detail,
  }),
  order: (order, contract, detail = {}) => ({
    VertragFS: 'SYN-FS', VertragID: contract, VertragBeginn: '01.01.2026', VertragEnde: '31.12.4999',
    VertragVersion: '0001', Gesellschaft: 'SYN-Süd', Sparte: 'Wärme', AbrechnungID: order,
    Rechnungsart: 'Test', Abrechnungsmonat: '2026-10', Abrechnungsdatum: '31.10.2026',
    'Überfällig Am': '01.11.2026', 'Überfällig IN Wochen': '1,5', Abrechnungssperre: 'Nein', Fehlergrund: '',
    'Überfälligkeit IN Tagen': '1', 'Überfällig in Monaten': '0,1', ...detail,
  }),
  forecast: (count, rule, detail = {}) => ({
    ANZAHL_VERTRAEGE: String(count), VERTRAGSBEGINN: '01.01.2026', VERTRAGSENDE: '31.12.2027',
    VERTRAGSART: 'Testvertrag', VERTRAGSVERSION: '001', FRIST: rule, ABLESEART: 'SYN-Ablesung', ...detail,
  }),
};
const { invoice, order, forecast } = values;
function csv(kind, rows) {
  const csvCell = value => /[";\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
  const columns = adapters[kind].columns;
  return columns.join(';') + '\n' + rows.map(row => columns.map(column => csvCell(row[column] ?? '')).join(';')).join('\n') + '\n';
}
const name = (kind, date) => kind + '_' + adapters[kind].prefix + '_' + date + '.csv';
function put(dir, kind, date, rows, suffix = '') {
  mkdirSync(join(root, dir), { recursive: true });
  const body = csv(kind, rows);
  writeFileSync(join(root, dir, name(kind, date).replace(/\.csv$/, suffix + '.csv')), body);
  return body;
}

if (require.main === module) {
  const a = '000000000000000000001', b = 'SYN-A02', c = 'SYN-A03', d = 'SYN-A04';
  const date2 = '2026-11-02', date16 = '2026-11-16', date23 = '2026-11-23';
  const firstInvoice = invoice('000000000000000000101', a, 'SYN-V01', '02.11.2026');
  const firstOrders = [order(a, 'SYN-V01'), order(b, 'SYN-FALSCH'), order('SYN-A99', '')];
  put('Basis', 'KA_001', date2, [
    firstInvoice, invoice('SYN-R02', a, 'SYN-V01', '02.11.2026'), invoice('SYN-R03', b, 'SYN-V02', '02.11.2026'),
  ]);
  put('Basis', 'KA_001', date16, [
    { ...firstInvoice, RECHNUNGSSTATUS: 'Test geprüft', GESAMTRECHNUNG: '1.234,76' },
    invoice('SYN-R04', c, 'SYN-V03', '16.11.2026'),
  ]);
  put('Basis', 'KA_001', date23, [
    invoice('SYN-R05', d, 'SYN-V04', '23.11.2026', { GESAMTRECHNUNG: '-0,05' }),
    invoice('SYN-R06', 'SYN-A06', 'SYN-V06', '30.11.2026', { RESTBETRAG: '' }),
  ]);
  put('Basis', 'KA_003', date2, firstOrders);
  put('Basis', 'KA_003', date16, [order(a, 'SYN-V01', { Fehlergrund: 'Prüfung nötig', Abrechnungssperre: 'Ja' }),
    order(c, 'SYN-V03', { Sparte: 'Wasser', Gesellschaft: 'SYN-Nord' }), order('SYN-A77', 'SYN-V77')]);
  put('Basis', 'KA_003', date23, [order(c, 'SYN-V03'), order(d, 'SYN-V04'), order('SYN-A06', 'SYN-V06')]);
  put('Sonderfaelle/Dublette', 'KA_003', date2, firstOrders, ' (1)');
  put('Sonderfaelle/Fehler', 'KA_003', date2, [order('', 'SYN-V01')]);
  put('Sonderfaelle/Verspaetet', 'KA_003', '2026-11-09', [order(a, 'SYN-V01'), order('SYN-A09', 'SYN-V09')]);
  put('Sonderfaelle/Korrektur', 'KA_003', date16, [order(a, 'SYN-V01', { Fehlergrund: 'Korrektur', Abrechnungssperre: 'Ja' }),
    order(c, 'SYN-V03', { Sparte: 'Wasser', Gesellschaft: 'SYN-Nord' }), order('SYN-A78', 'SYN-V78')]);
  put('Basis', 'KA_006', date2, [{ ...firstInvoice, RECHNUNGSSTATUS: 'Nicht gebucht', FEHLERGRUND: 'Testfehler' }]);
  put('Basis', 'KA_006', date16, [invoice('SYN-R04', c, 'SYN-V03', '16.11.2026', { FEHLERGRUND: 'Prüfung' })]);
  put('Basis', 'KA_006', date23, [
    invoice('SYN-R04', c, 'SYN-V03', '16.11.2026', { RECHNUNGSSTATUS: 'Test abgewiesen', FEHLERGRUND: 'Prüfung' }),
    invoice('SYN-R99', 'SYN-A99', 'SYN-V99', '23.11.2026'),
  ]);
  for (const [index, execution] of [date2, date16, date23].entries()) {
    put('Basis', 'KA_005', execution, [
      forecast(10 + index, '30.11.2026'), forecast(20, 'FIX zum 30.11.2026'), forecast(30, 'SA zum 30.11.2026'),
      forecast(7, 'zum Monatsende'), forecast(9, 'unendlich'), forecast(4, 'zum 29.02.'),
      forecast(3, 'Sondertermin'), forecast(2, 'zum Monatsende', { VERTRAGSBEGINN: '15.11.2026' }),
      forecast(5, '31.12.4999', { VERTRAGSENDE: '31.12.4999' }),
      forecast(1, 'zum Monatsende', { VERTRAGSENDE: '30.11.2026' }),
    ]);
  }
}
module.exports = { csv, name, values };

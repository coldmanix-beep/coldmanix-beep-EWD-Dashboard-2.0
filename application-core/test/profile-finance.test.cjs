'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const out = name => require('../dist/ka/test/' + name + '.cjs');
const { kaFinanceV2 } = out('finance');
const { invoiceRegister, outputPeriods } = out('output');
const { parseCSV } = out('schema');
const { csv, name, values } = require('../scripts/fixtures-ka.cjs');

test('Bestätigtes Profil trennt Gesamtvolumen von Restbeträgen und zählt Null sowie unklassifizierte Rechnungen', async () => {
  const cases = [
    ['Forderung', '100,00', '-40,00'],
    ['Guthaben', '20,00', '5,00'],
    ['', '30,00', ''],
    ['Forderung', '0,00', '0,00'],
    ['Forderung', '-10,00', '2,00'],
    ['Guthaben', '', '-1,00'],
  ];
  const rows = cases.map(([category, total, rest], i) => values.invoice('SYN-R' + i, 'SYN-A', 'SYN-V', '03.01.2028', {
    RECHNUNGSSTATUS: 'Gebucht', EXPORT_TYP: 'BASE', 'Gutschrift/Forderung': category,
    GESAMTRECHNUNG: total, RESTBETRAG: rest,
  }));
  const parsed = await parseCSV(name('KA_001', '2028-01-10'), new TextEncoder().encode(csv('KA_001', rows)).buffer);
  const registry = invoiceRegister([], kaFinanceV2);
  registry.add(parsed.partition);
  const year = outputPeriods(registry.rows(), '2028-01-10', true).outputYear[0].values;
  assert.equal(year.volumeCents, 14000);
  assert.equal(year.financeCount, 5);
  assert.equal(year.averageCents, 2800);
  assert.equal(year.receivableCents, 3800);
  assert.equal(year.creditCents, 400);
  assert.equal(year.receivableCount, 3);
  assert.equal(year.creditCount, 2);
  assert.equal(year.unclassified, 1);
  assert.equal(year.unexpectedSign, 2);
  assert.equal(year.excluded, 1);
});

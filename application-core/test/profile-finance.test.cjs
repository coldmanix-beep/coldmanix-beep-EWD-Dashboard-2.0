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

test('Normale KPI-Auswertung übernimmt Finance v2 ohne manuelle Eingaben und publiziert lesbare Aggregate', async () => {
  const { kpiSession } = out('kpi');
  const { calculate } = out('analysis');
  const { makeDraft, checkedDraft } = out('publication');
  const rows = [
    values.invoice('SYN-R1', 'SYN-A1', 'SYN-V1', '03.01.2028', {
      RECHNUNGSSTATUS: 'Gebucht', EXPORT_TYP: 'BASE', GESAMTRECHNUNG: '100,00', RESTBETRAG: '-40,00', 'Gutschrift/Forderung': 'Forderung',
    }),
    values.invoice('SYN-R2', 'SYN-A2', 'SYN-V2', '03.01.2028', {
      RECHNUNGSSTATUS: 'Gebucht', EXPORT_TYP: 'BASE', GESAMTRECHNUNG: '50,00', RESTBETRAG: '10,00', 'Gutschrift/Forderung': 'Guthaben',
    }),
  ];
  const parsed = await parseCSV(name('KA_001', '2028-01-10'), new TextEncoder().encode(csv('KA_001', rows)).buffer);
  const session = kpiSession();
  session.add([parsed.partition]);
  const { report } = session.finish();
  assert.equal(report.series.outputYear[0].values.volumeCents, 15000);
  assert.equal(report.series.outputYear[0].values.receivableCents, 4000);
  assert.equal(report.series.outputYear[0].values.creditCents, 1000);
  assert.equal(report.series.invoiceStats[0].values.financeRevision, 2);
  assert.doesNotThrow(() => checkedDraft(makeDraft(calculate([parsed.partition], '2028-01'), 'wide', report)));
  assert.doesNotMatch(JSON.stringify(report), /SYN-R1|SYN-V1/);
});

test('Nicht freigegebene v2-Regeln erzeugen keine Beträge; Übernahmebeleg erhält bewusst entzogene Altregeln',async()=>{
 const {financeSettings,saveFinance,ensureKaProfile}=out('finance');
 const files=new Map();const folder={names:async()=>[...files.keys()],read:async name=>files.get(name),create:async(name,text)=>{if(files.has(name))throw Error('exists');files.set(name,text);}};
 const old={...kaFinanceV2,version:1,status:'withdrawn'};
 await saveFinance(folder,old,[]);const before=[...files];
 assert.equal(await ensureKaProfile(folder),true);assert.equal(await ensureKaProfile(folder),false);
 for(const[n,text]of before)assert.equal(files.get(n),text);
 assert.equal((await financeSettings(folder)).latest.status,'withdrawn');
 const parsed=await parseCSV(name('KA_001','2028-01-10'),new TextEncoder().encode(csv('KA_001',[values.invoice('PRIVATE-R','PRIVATE-A','PRIVATE-V','03.01.2028',{RECHNUNGSSTATUS:'Gebucht',EXPORT_TYP:'BASE'})])).buffer);
 for(const status of ['draft','withdrawn']){
  const registry=invoiceRegister([],{...kaFinanceV2,status});registry.add(parsed.partition);
  assert.equal([...registry.rows()][0].financialV2,undefined);
  const session=out('kpi').kpiSession({},{finance:{...kaFinanceV2,status}});session.add([parsed.partition]);const report=session.finish().report;
  assert.equal(report.version,1);assert.equal(report.cube,undefined);assert.equal(report.series.outputYear[0].values.volumeCents,undefined);
 }
});

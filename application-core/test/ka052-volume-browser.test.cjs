'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { values, csv, name } = require('../scripts/fixtures-ka.cjs');
const { files: qualified } = require('../scripts/fixtures-profile.cjs');
const { environment, prepare, choose, click, panel, seedFromFiles } = require('./browser-harness.cjs');

const count = 20_000;
const de = value => new Intl.NumberFormat('de-DE').format(value);

test('Größere KA-Rechnungs-, Auftrags- und Buchungsbestände bleiben aus dem Testpaket sichtbar', {timeout:420_000}, async () => {
  const tmp = await fs.mkdtemp(join(tmpdir(),'ewd052-ka-synthetic-'));
  const env = await environment();
  try {
    const inbox = [];
    const pathFor = async (kind, day, records) => {
      const path = join(tmp,name(kind,day));
      await fs.writeFile(path,csv(kind,records),{flag:'wx'});
      inbox.push(path);
    };
    const orderId = i => 'SYN-KA-PRIVATE-A' + i;
    const contractId = i => 'SYN-KA-PRIVATE-V' + Math.floor(i / 2);
    const profile = i => ({LIEFERANT:'Beispielgesellschaft ' + (1 + i % 36),VERTRAGSART:i % 2 ? 'Belief_G' : 'Belief_S',
      VERTRAGSVERSION:'Synthetischer Stand ' + (1 + i % 31),RECHNUNGSART:i % 2 ? 'SR' : 'JVA',
      JAHR:'2028',KALENDERWOCHE:'2',ANGELEGT_JAHR:'2028',ANGELEGT_KW:'2',BIS:'01.01.2028',
      GESAMTRECHNUNG:'100,00',RESTBETRAG:'40,00',EXPORT_TYP:'BASE'});
    const base = (i,status) => values.invoice('SYN-KA-PRIVATE-R' + i,orderId(i),contractId(i),'10.01.2028',
      {...profile(i),RECHNUNGSSTATUS:status});
    await pathFor('KA_001','2028-01-10',Array.from({length:count},(_,i)=>base(i,'Gebucht')));
    await pathFor('KA_006','2028-01-10',Array.from({length:count},(_,i)=>({ ...base(i,'geprüft hat Fehler'),
      FEHLERGRUND:i % 3 ? 'Synthetische Messwerte fehlen' : '' })));
    for (const [day, offset] of [['2028-01-03',0],['2028-01-10',count/2]]) {
      const records = Array.from({length:count},(_,index)=> {
        const i = index + offset;
        return values.order(orderId(i),contractId(i),{ Gesellschaft:profile(i).LIEFERANT,Sparte:i % 2 ? 'Gas' : 'Strom',
          VertragVersion:profile(i).VERTRAGSVERSION,Rechnungsart:i % 2 ? 'SR' : 'JVA',Fehlergrund:i % 3 ? 'Synthetische Messwerte fehlen' : '',
          Abrechnungsdatum:'01.01.2028','Überfällig Am':'02.01.2028',Abrechnungsmonat:'2028-01',Abrechnungssperre:i % 4 ? 'Nein' : 'Ja' });
      });
      await pathFor('KA_003',day,records);
    }
    const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-KA052-VOLUME';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin,root,qualified.filter(([name])=>name.startsWith('KA_005')));
    const inputBytes=await seedFromFiles(admin,root,inbox);
    await choose(admin,root);
    await click(admin,'dashboard-root','Stammordner verbunden');
    await panel(admin,'wochenlauf');
    const started=performance.now();
    await admin.locator('#week-run').click();
    await admin.getByText('Version 1 automatisch veröffentlicht.', {exact:false}).first().waitFor({timeout:240_000});
    const publishedMs=Math.round(performance.now()-started);
    const viewer=await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#ka'));
    await choose(viewer,root);
    await click(viewer,'dashboard-root-read','Freigaben geprüft');
    for (const route of ['output','backlog','booking']) {
      await viewer.locator(`#ka-nav a[href="#${route}"]`).click();
      await viewer.waitForFunction(value=>document.querySelector('[data-measure="count"] strong')?.textContent===value,de(count));
    }
    await viewer.locator('#ka-nav a[href="#backlog"]').click();
    await viewer.locator('#ka-filter-panel').evaluate(panel=>{panel.open=true;});
    await viewer.locator('#ka-filter-panel summary').filter({hasText:/^Sparte ·/}).click();
    await viewer.getByLabel('Gas',{exact:true}).check();
    await viewer.waitForFunction(value=>document.querySelector('[data-measure="count"] strong')?.textContent===value,de(count/2));
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
    console.log(JSON.stringify({inputBytes,kaRows:count*4,visiblePerSource:count,gas:count/2,publishedMs}));
  } finally { await env.close(); await fs.rm(tmp,{recursive:true,force:true}); }
});

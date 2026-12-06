'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { environment, prepare, choose, click, panel, saved } = require('./browser-harness.cjs');
const { csv, name, row } = require('../scripts/fixtures-lw051.cjs');

const revision = (stamp, label) => ['Prozess-Status_20261207_' + stamp + '.csv', csv('REF_001',[{
  ProzessStatus_ID:'SYN-FX',
  'Prozess-Status_FS':label,
  Prozess_ID:'11000473',
  Prozess:'Synthetische Prozessdefinition',
  ProzessGruppen_ID:'SYN-GRUPPE',
  'Prozess-Gruppe':'Synthetische Prozessgruppe',
  beendet_positiv:'1',
}])];
const hash = text => createHash('sha256').update(text).digest('hex');
const validReleases = snapshot => snapshot.results.filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name))
  .map(([,text])=>JSON.parse(text)).sort((a,b)=>a.generation-b.generation);

test('FirstSale-Revision auf bestehendem Fachstand ausdrücklich wählen und unabhängig veröffentlichen', {timeout:200_000}, async () => {
  const env = await environment();
  try {
    const context = await env.launch('de-DE'), admin = context.pages()[0], root = 'SYN-052-REF';
    const old = revision('110000','Synthetischer Altstatus'), current = revision('120000','Synthetischer Neuestatus');
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin,root,[[name('LW_003','2026-12-07',true),csv('LW_003',[{
      ...row('LW_003',0),FXPROZESSID:'11000473',FXPROZESSSTATUSID:'SYN-FX',FXPROZESSGRUPPENID:'SYN-GRUPPE',
    }])]]);
    await choose(admin,root);
    await click(admin,'dashboard-root','Stammordner verbunden');
    await panel(admin,'wochenlauf');
    await admin.locator('#archive-exclusive').check();
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    await prepare(admin,root,[current,old]);
    await click(admin,'week-run','Systemreferenz gespeichert');
    assert.equal(validReleases(await saved(admin,root)).length,1);

    await click(admin,'lw-reference-open','Statusbibliothek geöffnet');
    assert.match(await admin.locator('#reference-details').textContent(),/Aktiv: 2026-12-07T12:00:00/);
    const previous = await admin.locator('#lw-reference-version option').filter({ hasText: 'T11:00:00' }).getAttribute('value');
    await admin.locator('#lw-reference-version').selectOption(previous);
    await click(admin,'lw-reference-activate','Referenzrevision aktiviert.');
    await click(admin,'week-resume','Version 2 automatisch veröffentlicht');
    let latest = validReleases(await saved(admin,root)).at(-1);
    let source = latest.kpi.lw.sources.LW_003;
    assert.equal(source.provenance.referenceRevision,hash(old[1]));
    assert.equal(source.states[0].dims.outcome[0],'ungeklärt');
    assert.equal(source.states[0].dims.processGroup[0],'Synthetische Prozessgruppe');

    await click(admin,'lw-reference-auto','Die neueste geprüfte Referenzrevision wird automatisch verwendet.');
    await click(admin,'week-resume','Version 3 automatisch veröffentlicht');
    latest = validReleases(await saved(admin,root)).at(-1);
    source = latest.kpi.lw.sources.LW_003;
    assert.equal(source.provenance.referenceRevision,hash(current[1]));
    assert.equal(source.states[0].dims.status[0],'Synthetischer Neuestatus');
    await click(admin,'week-resume','Die aktuelle Freigabe ist bereits vorhanden.');
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
  } finally { await env.close(); }
});

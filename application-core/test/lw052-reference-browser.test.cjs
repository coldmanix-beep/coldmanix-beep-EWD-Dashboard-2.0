'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { environment, prepare, choose, click, panel, saved, seedFromFiles } = require('./browser-harness.cjs');
const { csv, name, row } = require('../scripts/fixtures-lw051.cjs');
const { generateMixed } = require('../scripts/fixtures-lw052-mixed.cjs');
const { companionSources } = require('../scripts/fixtures-lw052-volume.cjs');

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

function publishedSource(snapshot, release, kind) {
  const descriptor = release.slicedLw.find(index => index.source === kind);
  assert.equal(descriptor.projection, 'lw-fixed-kpi-1');
  assert.equal(descriptor.slices.length, 1);
  const piece = descriptor.slices[0];
  const text = new Map(snapshot.results).get('ka-lw-slice-' + piece.hash + '.json');
  assert.equal(hash(text), piece.hash);
  return JSON.parse(text);
}

// Detailed join assertions belong to verified PRIVATE data. The public file must not carry these labels.
async function privateReferenceSource(snapshot,referenceHash){
 const files=new Map(snapshot.data),reader={names:async()=>[...files.keys()],read:async name=>files.get(name)};
 const {KaLedger}=require('../dist/ka/test/ledger.cjs'),{lwSession}=require('../dist/ka/test/lw-model.cjs'),ledger=await new KaLedger(reader).open(),session=lwSession();
 const ref=ledger.entries.find(e=>e.kind==='REF_001'&&e.hash===referenceHash);assert.ok(ref,'Private geprüfte Referenz fehlt');
 session.add([await ledger.load(ref)]);for(const entry of ledger.active().filter(e=>e.kind==='LW_003'))session.add([await ledger.load(entry)]);
 return session.finish().sources.LW_003;
}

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
    let source = publishedSource(await saved(admin,root),latest,'LW_003');
    assert.equal(source.provenance.referenceRevision,hash(old[1]));
    assert.deepEqual(source.states,[]);assert.deepEqual(source.cohorts,[]);
    const privateOld=await privateReferenceSource(await saved(admin,root),hash(old[1]));
    assert.equal(privateOld.states[0].dims.outcome[0],'ungeklärt');
    assert.equal(privateOld.states[0].dims.processGroup[0],'Synthetische Prozessgruppe');

    await click(admin,'lw-reference-auto','Die neueste geprüfte Referenzrevision wird automatisch verwendet.');
    await click(admin,'week-resume','Version 3 automatisch veröffentlicht');
    latest = validReleases(await saved(admin,root)).at(-1);
    source = publishedSource(await saved(admin,root),latest,'LW_003');
    assert.equal(source.provenance.referenceRevision,hash(current[1]));
    assert.deepEqual(source.states,[]);
    assert.equal((await privateReferenceSource(await saved(admin,root),hash(current[1]))).states[0].dims.status[0],'Synthetischer Neuestatus');
    await click(admin,'week-resume','Die aktuelle Freigabe ist bereits vorhanden.');
    await prepare(admin,root,[current,['Prozess-Status_20261207_130000.csv','Kein gültiger Referenzheader\r\n']]);
    await click(admin,'week-run','Systemreferenz gespeichert');
    assert.match(await admin.locator('#week-notes').innerText(),/REF_001.*Kopfzeile/);
    await click(admin,'lw-reference-open','Statusbibliothek geöffnet');
    assert.match(await admin.locator('#reference-details').textContent(),/Aktiv: 2026-12-07T12:00:00/);
    assert.equal(await admin.locator('#lw-reference-version option').count(),2);
    assert.equal(validReleases(await saved(admin,root)).length,3);
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
  } finally { await env.close(); }
});

test('REF und EBD ergeben in einer frischen Freigabe sichtbare Marktwerte ohne vorbereitete Mappings', {timeout:180_000}, async () => {
  const temp=await fs.mkdtemp(join(tmpdir(),'ewd-linked-reference-browser-'));
  const env=await environment();
  try {
    const root='SYN-052-LINKED-REF', context=await env.launch('de-DE'), admin=context.pages()[0];
    const {files}=await generateMixed(temp,18,{matchedReference:true});
    const companions=companionSources().filter(([name])=>name.startsWith('KA_') || name.startsWith('Prozess-Status_'));
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin,root,companions);
    await seedFromFiles(admin,root,files.map(file=>join(temp,file)));
    await choose(admin,root);
    await click(admin,'dashboard-root','Stammordner verbunden');
    await panel(admin,'wochenlauf');
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    const release=validReleases(await saved(admin,root)).at(-1);
    const ref=companions.find(([name])=>name.startsWith('Prozess-Status_'));
    assert.ok(release.weekly.sources.KA_001);
    for (const kind of ['LW_002','LW_005','LW_006','LW_007']) {
      assert.equal(publishedSource(await saved(admin,root),release,kind).provenance.referenceRevision,hash(ref[1]));
    }
    const viewer=await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#lw-006'));
    await choose(viewer,root);
    await click(viewer,'dashboard-root-read','Freigaben geprüft');
    for (const [route,widgets] of [['lw-006',['LW6-W03','LW6-W04','LW6-W06']],['lw-007',['LW7-W06','LW7-W07','LW7-W10']]]) {
      if (route!=='lw-006') await viewer.locator(`#board nav a[href="#${route}"]`).click();
      for (const id of widgets) {
        const value=viewer.locator(`[data-widget="${id}"] .lw-kpi-value`);
        await value.waitFor();
        assert.equal(await value.innerText(),'6',id);
      }
    }
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
  } finally { await env.close(); await fs.rm(temp,{recursive:true,force:true}); }
});

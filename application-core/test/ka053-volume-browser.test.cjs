'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {environment,prepare,choose,click,panel,seedFromFiles} = require('./browser-harness.cjs');

const input = process.env.EWD_KA053_FIXTURE;
test('KA_001 BASE ab 150 MB bis zur tatsächlichen Freigabe und Viewerzahl', {skip:!input,timeout:3_600_000}, async()=>{
  const fixture = JSON.parse(await fs.readFile(input,'utf8'));
  assert.ok(fixture.bytes>=150_000_000);
  const env = await environment();
  try {
    const context = await env.launch('de-DE'), admin = context.pages()[0], root='SYN-KA053-BASE';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin,root,[]);
    assert.equal(await seedFromFiles(admin,root,[fixture.path]),fixture.bytes);
    await choose(admin,root);
    await click(admin,'dashboard-root','Stammordner verbunden');
    await panel(admin,'wochenlauf');
    const start=performance.now();
    await admin.locator('#week-run').click();
    await admin.waitForFunction(()=>document.querySelector('#week-cancel').disabled,undefined,{timeout:3_300_000});
    await admin.waitForFunction(()=>/Version 1 automatisch veröffentlicht|Import angehalten|Analysebudget|überschreitet|Keine gültige Fachquelle/.test(document.querySelector('#status').textContent),undefined,{timeout:3_300_000});
    const status=await admin.locator('#status').innerText(),notes=await admin.locator('#week-notes').innerText();
    console.log(JSON.stringify({phase:'Wochenlauf beendet',fixture:fixture.sha256,bytes:fixture.bytes,rows:fixture.rows,ms:performance.now()-start,status,notes}));
    assert.match(status,/Version 1 automatisch veröffentlicht/);
    const viewer=await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
    await choose(viewer,root);
    await click(viewer,'dashboard-root-read','Freigaben geprüft');
    await viewer.waitForFunction(rows=>document.querySelector('[data-measure="count"] strong')?.textContent===new Intl.NumberFormat('de-DE').format(rows),fixture.rows);
    assert.deepEqual(env.errors,[]);
  } finally {await env.close();}
});
